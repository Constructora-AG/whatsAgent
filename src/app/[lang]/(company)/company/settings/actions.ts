'use server';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { ChannelType, ChannelStatus, AutomationPriority, AssignmentStrategy } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { encrypt } from '@/lib/encryption';
import { writeChannelSecret, readChannelSecret } from '@/lib/channel-config';
import OpenAI from 'openai';

/** Maximum WhatsApp numbers a single company can connect at once. */
const WHATSAPP_NUMBER_LIMIT = 10;

/**
 * Resolve a WhatsApp channel for the company. When `channelId` is provided it is
 * scoped to the company (so a user can only touch their own numbers); otherwise
 * the first/only WhatsApp channel is returned (single-number backwards compat).
 */
async function findWhatsAppChannel(companyId: string, channelId?: string | null) {
    if (channelId) {
        return prisma.channel.findFirst({
            where: { id: channelId, companyId, type: ChannelType.WHATSAPP },
        });
    }
    return prisma.channel.findFirst({
        where: { companyId, type: ChannelType.WHATSAPP },
    });
}

export async function saveWhatsAppCredentials(prevState: string | undefined, formData: FormData) {
    const session = await auth();

    if (!session?.user?.companyId) {
        return 'Error: No authorized session found.';
    }

    const companyId = session.user.companyId;
    const channelId = (formData.get('channelId') as string) || '';
    const phoneNumberId = formData.get('phoneNumberId') as string;
    const accessToken = formData.get('accessToken') as string;
    const verifyToken = formData.get('verifyToken') as string;
    const appSecret = formData.get('appSecret') as string;
    const wabaId = formData.get('wabaId') as string;
    const label = ((formData.get('label') as string) || '').trim();

    if (!phoneNumberId || !accessToken || !verifyToken || !appSecret) {
        return 'Error: All fields are required.';
    }

    try {
        // A company can connect multiple WhatsApp numbers (one Channel each).
        // When channelId is provided we edit that number; otherwise we create a
        // new one (subject to the per-company limit and phoneNumberId uniqueness).
        let existingChannel = channelId
            ? await prisma.channel.findFirst({
                where: { id: channelId, companyId, type: ChannelType.WHATSAPP },
            })
            : null;

        // Reject a phoneNumberId already used by a *different* channel in this company.
        const duplicate = await prisma.channel.findFirst({
            where: {
                companyId,
                type: ChannelType.WHATSAPP,
                configJson: { path: ['phoneNumberId'], equals: phoneNumberId },
                ...(existingChannel ? { NOT: { id: existingChannel.id } } : {}),
            },
        });
        if (duplicate && duplicate.status !== ChannelStatus.DISCONNECTED) {
            return 'Error: Ese número (phoneNumberId) ya está conectado en otro canal.';
        }
        // A disconnected channel still holding this number is a reconnection:
        // adopt it so its conversation history reappears with the number.
        if (duplicate && !existingChannel) {
            existingChannel = duplicate;
        }

        // Fetch the human-readable phone number from Meta so the UI shows the real
        // number (e.g. +57 310 ...) instead of the internal phoneNumberId.
        let phoneDisplay = '';
        try {
            const metaRes = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}?fields=display_phone_number,verified_name&access_token=${accessToken}`);
            const metaData = await metaRes.json().catch(() => ({}));
            if (metaRes.ok) phoneDisplay = metaData.display_phone_number || '';
        } catch { /* best-effort — fall back to phoneNumberId */ }

        const configJson = {
            phoneNumberId,
            accessToken: writeChannelSecret(accessToken),
            verifyToken,
            appSecret: writeChannelSecret(appSecret),
            connectionMode: 'manual' as const,
            ...(phoneDisplay ? { phoneDisplay } : {}),
            ...(label ? { label } : {}),
            ...(wabaId ? { wabaId } : {}),
        };

        if (existingChannel) {
            await prisma.channel.update({
                where: { id: existingChannel.id, companyId },
                data: {
                    configJson,
                    status: ChannelStatus.CONNECTED,
                    tokenExpiresAt: null,
                    tokenStatus: null,
                },
            });
        } else {
            // Enforce the per-company limit before creating a new number
            // (only connected numbers occupy a slot).
            const count = await prisma.channel.count({
                where: { companyId, type: ChannelType.WHATSAPP, status: ChannelStatus.CONNECTED },
            });
            if (count >= WHATSAPP_NUMBER_LIMIT) {
                return `Error: Límite de ${WHATSAPP_NUMBER_LIMIT} números de WhatsApp alcanzado.`;
            }
            await prisma.channel.create({
                data: {
                    companyId,
                    type: ChannelType.WHATSAPP,
                    status: ChannelStatus.CONNECTED,
                    configJson,
                },
            });
        }

        // Re-subscribe WABA to webhooks whenever credentials are saved
        if (wabaId && accessToken) {
            await fetch(`https://graph.facebook.com/v21.0/${wabaId}/subscribed_apps`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ access_token: accessToken }),
            }).catch(() => {});
        }

        revalidatePath('/[lang]/company/settings', 'page');
        return 'Success: Credentials saved successfully.';
    } catch (error) {
        console.error('Failed to save WhatsApp credentials:', error);
        return 'Error: Failed to save credentials.';
    }
}

export async function testWhatsAppConnection(channelId?: string) {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    try {
        const channel = await findWhatsAppChannel(session.user.companyId, channelId);

        if (!channel || !channel.configJson) {
            return { success: false, message: 'No WhatsApp configuration found.' };
        }

        const config = channel.configJson as { phoneNumberId?: string; accessToken?: unknown };
        const phoneNumberId = config.phoneNumberId;
        const accessToken = readChannelSecret(config.accessToken);

        if (!phoneNumberId || !accessToken) {
            return { success: false, message: 'Incomplete configuration.' };
        }

        // Make a lightweight request to Meta API to verify token validity
        // Fetching the phone number details is a good test
        // Request specific fields to show the user
        const response = await fetch(`https://graph.facebook.com/v18.0/${phoneNumberId}?fields=verified_name,display_phone_number,quality_rating`, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
            },
        });

        if (!response.ok) {
            const data = await response.json();
            console.error('Meta API error:', data.error);
            return { success: false, message: 'Error al comunicarse con Meta. Verifica tu configuración.' };
        }

        const data = await response.json();
        const displayInfo = data.verified_name || data.display_phone_number || 'WhatsApp Account';

        return { success: true, message: `Connectado: ${displayInfo} (${data.quality_rating})` };

    } catch (error) {
        console.error('Test connection failed:', error);
        return { success: false, message: 'Internal server error during test.' };
    }
}

/**
 * TEMPORAL: re-verificar el número de WhatsApp con Meta Cloud API.
 * Útil cuando code_verification_status === 'EXPIRED'.
 * Solicita SMS o llamada con un código de 6 dígitos.
 */
export async function requestWhatsAppVerification(channelId?: string, method: 'SMS' | 'VOICE' = 'SMS') {
    const session = await auth();
    if (!session?.user?.companyId) return { success: false, message: 'No authorized session.' };

    const channel = await findWhatsAppChannel(session.user.companyId, channelId);
    if (!channel?.configJson) return { success: false, message: 'No WhatsApp configuration found.' };

    const config = channel.configJson as { phoneNumberId?: string; accessToken?: string };
    const { readChannelSecret } = await import('@/lib/channel-config');
    const phoneNumberId = config.phoneNumberId;
    const accessToken = readChannelSecret(config.accessToken);
    if (!phoneNumberId || !accessToken) return { success: false, message: 'Configuración incompleta.' };

    try {
        const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/request_code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                code_method: method,
                language: 'es',
                access_token: accessToken,
            }),
        });
        const data = await res.json();
        console.log(`[WhatsApp] request_code(${method}) phoneNumberId=${phoneNumberId} status=${res.status} body=${JSON.stringify(data)}`);
        if (!res.ok) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            return { success: false, message: msg };
        }
        return { success: true, message: `Código enviado por ${method === 'SMS' ? 'SMS' : 'llamada'}.` };
    } catch (err) {
        console.error('[WhatsApp] request_code error:', err);
        return { success: false, message: err instanceof Error ? err.message : 'Error desconocido' };
    }
}

/**
 * TEMPORAL: confirmar el código de verificación de 6 dígitos.
 */
export async function verifyWhatsAppCode(channelId: string | undefined, code: string) {
    const session = await auth();
    if (!session?.user?.companyId) return { success: false, message: 'No authorized session.' };

    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) return { success: false, message: 'El código debe tener 6 dígitos.' };

    const channel = await findWhatsAppChannel(session.user.companyId, channelId);
    if (!channel?.configJson) return { success: false, message: 'No WhatsApp configuration found.' };

    const config = channel.configJson as { phoneNumberId?: string; accessToken?: string };
    const { readChannelSecret } = await import('@/lib/channel-config');
    const phoneNumberId = config.phoneNumberId;
    const accessToken = readChannelSecret(config.accessToken);
    if (!phoneNumberId || !accessToken) return { success: false, message: 'Configuración incompleta.' };

    try {
        const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/verify_code`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                code: cleaned,
                access_token: accessToken,
            }),
        });
        const data = await res.json();
        console.log(`[WhatsApp] verify_code phoneNumberId=${phoneNumberId} status=${res.status} body=${JSON.stringify(data)}`);
        if (!res.ok) {
            const msg = data?.error?.message || `HTTP ${res.status}`;
            return { success: false, message: msg };
        }
        // Re-register after verification (idempotent)
        await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messaging_product: 'whatsapp',
                pin: '123456',
                access_token: accessToken,
            }),
        }).catch(() => {});
        return { success: true, message: 'Número verificado. Ya puedes enviar mensajes.' };
    } catch (err) {
        return { success: false, message: err instanceof Error ? err.message : 'Error desconocido' };
    }
}

export async function disconnectWhatsApp(channelId?: string) {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    try {
        const channel = await findWhatsAppChannel(session.user.companyId, channelId);

        if (channel) {
            // Free the slot by removing the channel. If it still has conversation
            // history (FK would block the delete), keep the row but mark it
            // DISCONNECTED and clear credentials so it no longer counts/shows.
            const convCount = await prisma.conversation.count({ where: { channelId: channel.id } });
            if (convCount === 0) {
                await prisma.channel.delete({ where: { id: channel.id } });
            } else {
                // Strip only the secrets. The number's identity (phoneNumberId,
                // phoneDisplay, wabaId, label…) must survive so a future
                // reconnection re-adopts THIS channel and its conversations
                // reappear, instead of creating a new empty channel.
                const identity = { ...((channel.configJson as Record<string, unknown> | null) ?? {}) };
                delete identity.accessToken;
                delete identity.appSecret;
                await prisma.channel.update({
                    where: { id: channel.id },
                    data: {
                        status: ChannelStatus.DISCONNECTED,
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        configJson: identity as any,
                        tokenStatus: null,
                        tokenExpiresAt: null,
                    },
                });
            }
        }

        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'WhatsApp disconnected successfully.' };
    } catch (error) {
        console.error('Disconnect failed:', error);
        return { success: false, message: 'Failed to disconnect.' };
    }
}

/** Update only the display label of a WhatsApp number (used to divide inboxes). */
export async function updateWhatsAppLabel(channelId: string, label: string) {
    const session = await auth();
    if (!session?.user?.companyId) return { success: false, message: 'No authorized session.' };

    const channel = await findWhatsAppChannel(session.user.companyId, channelId);
    if (!channel) return { success: false, message: 'No WhatsApp configuration found.' };

    const config = (channel.configJson as Record<string, unknown>) || {};
    const next: Record<string, unknown> = { ...config };
    const clean = label.trim();
    if (clean) next.label = clean;
    else delete next.label;

    await prisma.channel.update({
        where: { id: channel.id },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        data: { configJson: next as any },
    });

    revalidatePath('/[lang]/company/settings', 'page');
    revalidatePath('/[lang]/company/conversations', 'page');
    return { success: true };
}

// INSTAGRAM ACTIONS

// MESSENGER ACTIONS

// OPENAI API KEY ACTIONS

export async function saveOpenAIKey(prevState: string | undefined, formData: FormData) {
    const session = await auth();

    if (!session?.user?.companyId) {
        return 'Error: No authorized session found.';
    }

    const apiKey = formData.get('openaiApiKey') as string;

    if (!apiKey || !apiKey.startsWith('sk-')) {
        return 'Error: La API Key debe comenzar con "sk-".';
    }

    try {
        // Validate the key by calling models.list()
        const testClient = new OpenAI({ apiKey });
        await testClient.models.list();
    } catch {
        return 'Error: La API Key no es válida. Verifica que sea correcta.';
    }

    try {
        const encryptedKey = encrypt(apiKey);

        await prisma.company.update({
            where: { id: session.user.companyId },
            data: {
                openaiApiKey: encryptedKey,
                openaiApiKeyUpdatedAt: new Date(),
            },
        });

        revalidatePath('/[lang]/company/settings', 'page');
        return 'Success: API Key guardada correctamente.';
    } catch (error) {
        console.error('Failed to save OpenAI key:', error);
        return 'Error: No se pudo guardar la API Key.';
    }
}

export async function removeOpenAIKey() {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    try {
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: {
                openaiApiKey: null,
                openaiApiKeyUpdatedAt: null,
            },
        });

        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'API Key eliminada.' };
    } catch (error) {
        console.error('Failed to remove OpenAI key:', error);
        return { success: false, message: 'Failed to remove key.' };
    }
}

// ANTHROPIC API KEY ACTIONS

export async function saveAnthropicKey(prevState: string | undefined, formData: FormData) {
    const session = await auth();
    if (!session?.user?.companyId) return 'Error: No authorized session found.';

    const apiKey = formData.get('anthropicApiKey') as string;
    if (!apiKey || !apiKey.startsWith('sk-ant-')) {
        return 'Error: La API Key de Anthropic debe comenzar con "sk-ant-".';
    }

    try {
        // Validate key by calling the Anthropic API
        const { default: Anthropic } = await import('@anthropic-ai/sdk');
        const testClient = new Anthropic({ apiKey });
        await testClient.models.list();
    } catch {
        return 'Error: La API Key no es válida. Verifica que sea correcta.';
    }

    try {
        const { encrypt } = await import('@/lib/encryption');
        const encryptedKey = encrypt(apiKey);
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: { anthropicApiKey: encryptedKey, anthropicApiKeyUpdatedAt: new Date() },
        });
        revalidatePath('/[lang]/company/settings', 'page');
        return 'Success: API Key de Anthropic guardada correctamente.';
    } catch (error) {
        console.error('Failed to save Anthropic key:', error);
        return 'Error: No se pudo guardar la API Key.';
    }
}

export async function removeAnthropicKey() {
    const session = await auth();
    if (!session?.user?.companyId) return { success: false, message: 'No authorized session.' };

    try {
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: { anthropicApiKey: null, anthropicApiKeyUpdatedAt: null },
        });
        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'API Key eliminada.' };
    } catch (error) {
        console.error('Failed to remove Anthropic key:', error);
        return { success: false, message: 'Failed to remove key.' };
    }
}

// GEMINI API KEY ACTIONS

export async function saveGeminiKey(prevState: string | undefined, formData: FormData) {
    const session = await auth();
    if (!session?.user?.companyId) return 'Error: No authorized session found.';

    const apiKey = formData.get('geminiApiKey') as string;
    if (!apiKey || apiKey.length < 20) {
        return 'Error: La API Key de Gemini no es válida.';
    }

    try {
        // Validate key by calling the Gemini API (header auth keeps the key out of access logs)
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models`,
            { headers: { 'x-goog-api-key': apiKey } },
        );
        if (!res.ok) return 'Error: La API Key de Gemini no es válida. Verifica que sea correcta.';
    } catch {
        return 'Error: No se pudo verificar la API Key de Gemini.';
    }

    try {
        const { encrypt } = await import('@/lib/encryption');
        const encryptedKey = encrypt(apiKey);
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: { geminiApiKey: encryptedKey, geminiApiKeyUpdatedAt: new Date() },
        });
        revalidatePath('/[lang]/company/settings', 'page');
        return 'Success: API Key de Gemini guardada correctamente.';
    } catch (error) {
        console.error('Failed to save Gemini key:', error);
        return 'Error: No se pudo guardar la API Key.';
    }
}

export async function removeGeminiKey() {
    const session = await auth();
    if (!session?.user?.companyId) return { success: false, message: 'No authorized session.' };

    try {
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: { geminiApiKey: null, geminiApiKeyUpdatedAt: null },
        });
        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'API Key eliminada.' };
    } catch (error) {
        console.error('Failed to remove Gemini key:', error);
        return { success: false, message: 'Failed to remove key.' };
    }
}

// ASSIGNMENT STRATEGY

export async function updateAssignmentStrategy(
    strategy: AssignmentStrategy,
    specificAgentId?: string,
    excludedAgentIds: string[] = [],
) {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    const companyId = session.user.companyId;

    // Validate specificAgentId belongs to this company if SPECIFIC_AGENT
    if (strategy === 'SPECIFIC_AGENT') {
        if (!specificAgentId) {
            return { success: false, message: 'Elige el asesor que recibe las conversaciones.' };
        }
        const agent = await prisma.user.findFirst({
            where: { id: specificAgentId, companyId, active: true },
        });
        if (!agent) {
            return { success: false, message: 'Ese asesor ya no existe o está desactivado.' };
        }
    }

    let safeExcluded: string[] = [];
    if (excludedAgentIds.length > 0) {
        const valid = await prisma.user.findMany({
            where: { companyId, id: { in: excludedAgentIds } },
            select: { id: true },
        });
        safeExcluded = valid.map((u) => u.id);
    }

    try {
        await prisma.company.update({
            where: { id: companyId },
            data: {
                assignmentStrategy: strategy,
                specificAgentId: strategy === 'SPECIFIC_AGENT' ? specificAgentId : null,
                excludedAgentIds: safeExcluded,
            },
        });

        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'Estrategia de asignación actualizada.' };
    } catch (error) {
        console.error('Failed to update assignment strategy:', error);
        return { success: false, message: 'Error al actualizar la estrategia.' };
    }
}

// UNATTENDED (DESATENDIDO) THRESHOLD

export async function updateUnattendedThreshold(minutes: number) {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    const value = Math.round(Number(minutes));
    if (!Number.isFinite(value) || value < 1 || value > 1440) {
        return { success: false, message: 'El tiempo debe estar entre 1 y 1440 minutos.' };
    }

    try {
        await prisma.company.update({
            where: { id: session.user.companyId },
            data: { unattendedThresholdMinutes: value },
        });
        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'Tiempo de desatención actualizado.' };
    } catch (error) {
        console.error('Failed to update unattended threshold:', error);
        return { success: false, message: 'Error al actualizar el tiempo.' };
    }
}

export async function updateChannelPriority(channelId: string, priority: AutomationPriority) {
    const session = await auth();
    if (!session?.user?.companyId) {
        return { success: false, message: 'No authorized session.' };
    }

    try {
        // Verify the channel belongs to this company
        const channel = await prisma.channel.findFirst({
            where: { id: channelId, companyId: session.user.companyId },
        });

        if (!channel) {
            return { success: false, message: 'Channel not found.' };
        }

        await prisma.channel.update({
            where: { id: channelId, companyId: session.user.companyId },
            data: { automationPriority: priority },
        });

        revalidatePath('/[lang]/company/settings', 'page');
        return { success: true, message: 'Prioridad actualizada.' };
    } catch (error) {
        console.error('Failed to update channel priority:', error);
        return { success: false, message: 'Failed to update priority.' };
    }
}
