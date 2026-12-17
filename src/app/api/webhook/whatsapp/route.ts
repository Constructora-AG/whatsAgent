import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ChannelType, MessageDirection, Prisma } from '@prisma/client';
import { runAutomationPipeline } from '@/jobs/pipeline';
import { createHmac, timingSafeEqual } from 'crypto';
import { findLeastBusyAgent } from '@/lib/assign-agent';
import { markWhatsAppMessageAsRead } from '@/lib/channel-sender';
import { rateLimitResponse } from '@/lib/rate-limit';
import { extractMediaFromMessage } from '@/lib/whatsapp-media';
import {
    processWhatsAppEcho,
    processWhatsAppHistory,
    processWhatsAppStateSync,
    storeWhatsAppMedia,
    type WaHistoryValue,
    type WaMessage,
    type WaStateSyncEntry,
} from '@/lib/whatsapp-coexistence';
import { readChannelSecret } from '@/lib/channel-config';
import { attachRecentBroadcast } from '@/lib/broadcast';

// The AI pipeline (OCR + tool loop) runs via after() and is killed when the
// function hits its limit — give document-heavy replies room to finish.
export const maxDuration = 300;

const MAX_MESSAGE_LENGTH = 4096;

/** Verify Meta X-Hub-Signature-256 header using per-channel or global secret */
function verifySignatureWithSecret(rawBody: Buffer, signature: string, secret: string): boolean {
    const expectedSignature = createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');
    const expected = Buffer.from(`sha256=${expectedSignature}`, 'utf8');
    const actual = Buffer.from(signature, 'utf8');
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
}

async function verifyWebhookSignature(rawBody: Buffer, signature: string | null): Promise<boolean> {
    if (!signature || !signature.startsWith('sha256=')) return false;

    // Try all WhatsApp channel secrets from the database
    const channels = await prisma.channel.findMany({
        where: { type: ChannelType.WHATSAPP },
        select: { configJson: true },
    });

    for (const ch of channels) {
        const config = ch.configJson as { appSecret?: string } | null;
        const channelAppSecret = readChannelSecret(config?.appSecret);
        if (channelAppSecret && verifySignatureWithSecret(rawBody, signature, channelAppSecret)) {
            return true;
        }
    }

    // Fallback to the global secrets: the coexistence (Embedded Signup) app and META_APP_SECRET
    for (const globalSecret of [process.env.WHATSAPP_APP_SECRET, process.env.META_APP_SECRET]) {
        if (globalSecret && verifySignatureWithSecret(rawBody, signature, globalSecret)) {
            return true;
        }
    }

    return false;
}

export async function GET(req: NextRequest) {
    const searchParams = req.nextUrl.searchParams;
    const mode = searchParams.get('hub.mode');
    const token = searchParams.get('hub.verify_token');
    const challenge = searchParams.get('hub.challenge');

    if (mode !== 'subscribe' || !token || !challenge) {
        return new NextResponse('Forbidden', { status: 403 });
    }

    // Check environment variable (required, no fallback)
    const envVerifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
    if (envVerifyToken && token === envVerifyToken) {
        return new NextResponse(challenge, { status: 200 });
    }

    // Check against database channels
    try {
        const matchingChannel = await prisma.channel.findFirst({
            where: {
                type: ChannelType.WHATSAPP,
                configJson: {
                    path: ['verifyToken'],
                    equals: token
                }
            }
        });

        if (matchingChannel) {
            return new NextResponse(challenge, { status: 200 });
        }
    } catch {
        // Don't log internal details
    }

    return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(req: NextRequest) {
    // Rate limit: 200 requests per minute per IP (Meta sends bursts)
    const rateLimited = rateLimitResponse(req, { prefix: 'wh-whatsapp', limit: 200, windowSeconds: 60 });
    if (rateLimited) return rateLimited;

    try {
        const rawBuffer = Buffer.from(await req.arrayBuffer());

        // Verify webhook signature from Meta
        const signature = req.headers.get('x-hub-signature-256');
        const sigValid = await verifyWebhookSignature(rawBuffer, signature);
        if (!sigValid) {
            // Diagnostic: identify which WABA/phone is sending webhooks we can't verify
            // (parse-only, no DB writes). A bad/rotated per-channel appSecret shows up here.
            let phoneNumberId: string | undefined;
            let entryId: string | undefined;
            try {
                const parsed = JSON.parse(rawBuffer.toString('utf-8'));
                const v = parsed?.entry?.[0]?.changes?.[0]?.value;
                phoneNumberId = v?.metadata?.phone_number_id;
                entryId = parsed?.entry?.[0]?.id;
            } catch { /* non-JSON body — almost certainly a scanner */ }
            console.warn('[WhatsApp Webhook] 403 signature mismatch', {
                hasSignatureHeader: !!signature,
                phoneNumberId: phoneNumberId || 'n/a',
                wabaOrEntryId: entryId || 'n/a',
                ua: req.headers.get('user-agent') || 'n/a',
                ip: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'n/a',
            });
            return new NextResponse('Forbidden', { status: 403 });
        }

        const body = JSON.parse(rawBuffer.toString('utf-8'));

        for (const entry of body.entry ?? []) {
            for (const change of entry.changes ?? []) {
                const field: string | undefined = change.field;
                const value = change.value;
                const phoneNumberId: string | undefined = value?.metadata?.phone_number_id;
                if (!value || !phoneNumberId) continue;

                // Coexistencia: lo que el equipo escribe desde la app del celular.
                if (field === 'smb_message_echoes') {
                    for (const echo of (value.message_echoes ?? []) as WaMessage[]) {
                        await processWhatsAppEcho(phoneNumberId, echo);
                    }
                    continue;
                }

                // Coexistencia: el volcado único de historial y la agenda del celular.
                // Pueden ser pesados: se procesan después de responderle a Meta.
                if (field === 'history') {
                    after(() => processWhatsAppHistory(phoneNumberId, value as WaHistoryValue)
                        .catch((e) => console.error('[WhatsApp Webhook] historial:', e instanceof Error ? e.message : e)));
                    continue;
                }
                if (field === 'smb_app_state_sync') {
                    after(() => processWhatsAppStateSync(phoneNumberId, (value.state_sync ?? []) as WaStateSyncEntry[])
                        .catch((e) => console.error('[WhatsApp Webhook] agenda:', e instanceof Error ? e.message : e)));
                    continue;
                }

                if (field && field !== 'messages') continue;

                for (const status of value.statuses ?? []) {
                    await handleStatus(status, phoneNumberId);
                }
                for (const message of value.messages ?? []) {
                    await handleInboundMessage(message, value, phoneNumberId);
                }
            }
        }

        return NextResponse.json({ status: 'success' });
    } catch (error) {
        console.error('[WhatsApp Webhook] Processing error:', error instanceof Error ? error.message : 'Unknown');
        return NextResponse.json({ status: 'error' }, { status: 500 });
    }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function handleStatus(status: any, phoneNumberId: string) {
    if (!status) return;
    const channel = await prisma.channel.findFirst({
        where: {
            type: ChannelType.WHATSAPP,
            configJson: { path: ['phoneNumberId'], equals: phoneNumberId },
        },
        select: { companyId: true },
    });

    if (channel) {
        const error = status.errors?.[0] || null;

        // Persist the delivery status so a 'failed' template/message stops
        // showing as "sent" and the Meta error reason is no longer discarded.
        if (status.id) {
            try {
                await prisma.message.updateMany({
                    where: { providerMessageId: status.id, companyId: channel.companyId },
                    data: {
                        status: status.status, // sent, delivered, read, failed
                        errorCode: error?.code ?? null,
                        errorMessage: error?.title || error?.message || null,
                    },
                });
            } catch (e) {
                console.error('[WhatsApp status] Failed to persist status:', e);
            }
        }

        if (status.status === 'failed') {
            console.error(
                `[WhatsApp status] FAILED message ${status.id} to ${status.recipient_id}:`,
                JSON.stringify(status.errors || null)
            );
        }

    }
}

async function handleInboundMessage(message: any, value: any, phoneNumberId: string) {
    const from: string = message.from; // Phone number
    const messageId: string = message.id;

    // Extract text and/or media from the message
    const text = message.text?.body || '';
    const mediaInfo = extractMediaFromMessage(message);

    // Must have either text or media
    if (!text.trim() && !mediaInfo) return;

    // Validate message length
    if (text.length > MAX_MESSAGE_LENGTH) return;

    // Find the channel by phoneNumberId using JSON filtering
    const channel = await prisma.channel.findFirst({
        where: {
            type: ChannelType.WHATSAPP,
            configJson: {
                path: ['phoneNumberId'],
                equals: phoneNumberId,
            },
        },
    });

    if (!channel) return;

    const companyId = channel.companyId;
    const config = channel.configJson as { phoneNumberId?: string; accessToken?: string } | null;
    const waToken = readChannelSecret(config?.accessToken);

    // Mark message as read immediately (blue checkmarks)
    if (waToken && config?.phoneNumberId && messageId) {
        markWhatsAppMessageAsRead(config.phoneNumberId, waToken, messageId);
    }

    // Download media from Meta and upload to Supabase Storage
    let mediaUrl: string | undefined;
    let mediaType: string | undefined;
    let mimeType: string | undefined;
    let fileName: string | undefined;

    if (mediaInfo && waToken) {
        const stored = await storeWhatsAppMedia(companyId, mediaInfo, waToken).catch(() => null);
        mediaType = mediaInfo.mediaType;
        mimeType = stored?.mimeType || mediaInfo.mimeType;
        fileName = mediaInfo.fileName;
        mediaUrl = stored?.mediaUrl;
    }

    // Use caption as content for media messages, or a placeholder
    const content = text.trim()
        || mediaInfo?.caption
        || (mediaType ? `[${mediaType}]` : '');

    // Find or create Contact
    let contact = await prisma.contact.findFirst({
        where: { companyId, phone: from }
    });

    if (!contact) {
        contact = await prisma.contact.create({
            data: {
                companyId,
                phone: from,
                name: value.contacts?.[0]?.profile?.name || from,
                originChannel: ChannelType.WHATSAPP,
            }
        });
    } else if (!contact.originChannel) {
        await prisma.contact.update({
            where: { id: contact.id },
            data: { originChannel: ChannelType.WHATSAPP },
        });
    }

    // Find or create Conversation. Scope by channelId so the same
    // contact writing to two different company WhatsApp numbers gets
    // a separate thread per number (number-divided inboxes).
    let conversation = await prisma.conversation.findFirst({
        where: {
            companyId,
            contactId: contact.id,
            channelId: channel.id,
            status: 'OPEN'
        }
    });

    if (!conversation) {
        // Detect a Click-to-WhatsApp ad referral. Meta attaches `referral`
        // to the first message when the lead came from an ad.
        const referral = (message as { referral?: { source_type?: string; source_id?: string; source_url?: string; headline?: string; body?: string; ctwa_clid?: string } }).referral;
        const fromAd = !!referral && (referral.source_type === 'ad' || !!referral.source_id);

        // For ad leads, prefer the agent reserved for ads; otherwise the
        // channel's general agent (explicitly NOT an ads-only agent, so an
        // ads agent never grabs normal inbound traffic).
        let chosenAgent = fromAd
            ? await prisma.aiAgent.findFirst({ where: { companyId, active: true, handlesAdLeads: true, channels: { some: { id: channel.id } } } })
            : null;
        if (!chosenAgent) {
            chosenAgent = await prisma.aiAgent.findFirst({ where: { companyId, active: true, handlesAdLeads: false, channels: { some: { id: channel.id } } } });
        }

        const leadContextJson = fromAd
            ? ({ source: 'pauta_directa', ad: { sourceType: referral!.source_type, sourceId: referral!.source_id, headline: referral!.headline, body: referral!.body, sourceUrl: referral!.source_url, ctwaClid: referral!.ctwa_clid } } as Prisma.InputJsonValue)
            : undefined;

        if (chosenAgent) {
            conversation = await prisma.conversation.create({
                data: {
                    companyId,
                    channelId: channel.id,
                    contactId: contact.id,
                    status: 'OPEN',
                    handledByAiAgentId: chosenAgent.id,
                    ...(leadContextJson ? { leadContextJson } : {}),
                },
            });
        } else {
            const selectedAgentId = await findLeastBusyAgent(companyId);

            conversation = await prisma.conversation.create({
                data: {
                    companyId,
                    channelId: channel.id,
                    contactId: contact.id,
                    status: 'OPEN',
                    assignedAgents: selectedAgentId ? {
                        connect: { id: selectedAgentId },
                    } : undefined,
                    ...(leadContextJson ? { leadContextJson } : {}),
                },
            });
        }

        // Si el cliente responde a una difusión reciente, el mensaje que recibió
        // abre el hilo: así la IA y el asesor saben a qué está respondiendo.
        try {
            await attachRecentBroadcast({ companyId, conversationId: conversation.id, contact, to: from, from: phoneNumberId });
        } catch (err) {
            console.error('[webhook] attachRecentBroadcast', err);
        }

        // Tag ad-originated contacts so they're easy to segment.
        if (fromAd) {
            try {
                let tag = await prisma.tag.findFirst({ where: { companyId, name: 'pauta-directa' } });
                if (!tag) tag = await prisma.tag.create({ data: { companyId, name: 'pauta-directa' } });
                await prisma.contact.update({ where: { id: contact.id }, data: { tags: { connect: { id: tag.id } } } });
            } catch { /* tagging is best-effort */ }
        }
    }

    // Deduplicate at DB level using unique constraint on (providerMessageId, companyId)
    if (messageId) {
        const existing = await prisma.message.findFirst({
            where: { providerMessageId: messageId, companyId },
            select: { id: true },
        });
        if (existing) {
            return;
        }
    }

    // Save Message with media fields
    try {
        await prisma.message.create({
            data: {
                companyId,
                conversationId: conversation.id,
                direction: MessageDirection.INBOUND,
                from: from,
                to: phoneNumberId,
                content,
                providerMessageId: messageId,
                mediaUrl,
                mediaType,
                mimeType,
                fileName,
            }
        });
    } catch (err: any) {
        // Unique constraint violation = duplicate message (race condition)
        if (err?.code === 'P2002') {
            return;
        }
        throw err;
    }

    // Document review alert: when the AI agent handling this chat has
    // the alert enabled and the customer sends a document (or an image,
    // since ID cards and receipts usually arrive as photos), flag the
    // conversation as pending review. A new document after a review
    // re-sets the flag, so the alert is raised again.
    let documentPending = false;
    if ((mediaType === 'document' || mediaType === 'image') && conversation.handledByAiAgentId) {
        const agentCfg = await prisma.aiAgent.findUnique({
            where: { id: conversation.handledByAiAgentId },
            select: { documentAlertEnabled: true },
        });
        documentPending = !!agentCfg?.documentAlertEnabled;
    }

    // Update conversation timestamps
    await prisma.conversation.update({
        where: { id: conversation.id },
        data: {
            lastMessageAt: new Date(),
            lastInboundAt: new Date(),
            ...(documentPending ? { documentPendingAt: new Date() } : {}),
        }
    });

    // Automation pipeline — run after response so Vercel keeps function alive
    if (content) {
        after(runAutomationPipeline(conversation.id, content));
    }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
