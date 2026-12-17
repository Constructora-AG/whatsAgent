import { prisma } from '@/lib/prisma';
import { ChannelType, MessageDirection } from '@prisma/client';
import { readChannelSecret } from '@/lib/channel-config';
import { CONTACT_NAME_TOKEN } from '@/lib/template-params';


/** Primer nombre del contacto, o «cliente» si no lo tenemos (Meta no acepta parámetros vacíos). */
export function contactFirstName(name: string | null | undefined, phone?: string | null) {
    const clean = (name || '').trim();
    if (!clean || clean === phone || /^\+?\d[\d\s-]*$/.test(clean)) return 'cliente';
    return clean.split(/\s+/)[0];
}

function personalize<T>(value: T, firstName: string): T {
    const safe = JSON.stringify(firstName).slice(1, -1); // escapa comillas para el JSON
    return JSON.parse(JSON.stringify(value).split(CONTACT_NAME_TOKEN).join(safe)) as T;
}

async function getWhatsAppConfig(companyId: string) {
    const channel = await prisma.channel.findFirst({
        where: { companyId, type: ChannelType.WHATSAPP, status: 'CONNECTED' },
        orderBy: { createdAt: 'asc' },
    });
    if (!channel?.configJson) return null;
    const raw = channel.configJson as {
        phoneNumberId?: string;
        accessToken?: unknown;
        wabaId?: string;
    };
    const config = {
        phoneNumberId: raw.phoneNumberId,
        accessToken: readChannelSecret(raw.accessToken),
        wabaId: raw.wabaId,
    };
    if (!config.phoneNumberId || !config.accessToken) return null;
    return { channel, config };
}

export async function sendTemplateToPhone(params: {
    phoneNumberId: string;
    accessToken: string;
    recipientPhone: string;
    templateName: string;
    templateLanguage: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    templateComponents: any[];
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const templatePayload: any = {
            name: params.templateName,
            language: { code: params.templateLanguage },
        };
        if (params.templateComponents.length > 0) {
            templatePayload.components = params.templateComponents;
        }

        const res = await fetch(
            `https://graph.facebook.com/v21.0/${params.phoneNumberId}/messages`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${params.accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    to: params.recipientPhone,
                    type: 'template',
                    template: templatePayload,
                }),
            }
        );

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const errorMsg = (data as any)?.error?.message || `HTTP ${res.status}`;
            return { success: false, error: errorMsg };
        }

        return { success: true, messageId: data?.messages?.[0]?.id };
    } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : 'Error de red' };
    }
}

/** Envíos en paralelo por tanda: rápido sin acercarse al límite de Meta (80/s). */
const PARALLEL = 5;

/**
 * Envía la siguiente tanda de una difusión hasta `deadline` (ms epoch) y
 * devuelve cuántos quedan. Se puede llamar varias veces y desde varios lugares
 * a la vez (la página y el cron): cada destinatario se reclama de forma
 * atómica, así que nadie recibe el mensaje dos veces.
 */
export async function runBroadcastBatch(broadcastId: string, deadline: number) {
    const broadcast = await prisma.broadcast.findUnique({ where: { id: broadcastId } });
    if (!broadcast) throw new Error('Difusión no encontrada.');
    if (broadcast.status === 'COMPLETED' || broadcast.status === 'FAILED' || broadcast.status === 'CANCELLED') {
        return { status: broadcast.status, remaining: 0 };
    }

    const wa = await getWhatsAppConfig(broadcast.companyId);
    if (!wa) {
        await prisma.broadcast.update({
            where: { id: broadcastId },
            data: { status: 'FAILED', completedAt: new Date() },
        });
        throw new Error('No hay un número de WhatsApp conectado.');
    }
    const { channel, config } = wa;

    if (broadcast.status === 'PENDING') {
        await prisma.broadcast.updateMany({
            where: { id: broadcastId, status: 'PENDING' },
            data: { status: 'IN_PROGRESS', startedAt: new Date() },
        });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const components = (broadcast.templateComponents as any[]) || [];

    const sendOne = async (log: { id: string; contact: { id: string; name: string | null; phone: string } }) => {
        // Reclamo atómico: si otro proceso ya lo tomó, no se envía.
        const claimed = await prisma.broadcastLog.updateMany({
            where: { id: log.id, status: 'PENDING' },
            data: { status: 'SENDING' },
        });
        if (claimed.count === 0) return;

        const phone = log.contact.phone?.replace(/\D/g, '');
        if (!phone) {
            await prisma.broadcastLog.update({ where: { id: log.id }, data: { status: 'FAILED', errorMessage: 'Sin número de teléfono' } });
            await prisma.broadcast.update({ where: { id: broadcastId }, data: { failedCount: { increment: 1 } } });
            return;
        }

        const firstName = contactFirstName(log.contact.name, log.contact.phone);
        const result = await sendTemplateToPhone({
            phoneNumberId: config.phoneNumberId!,
            accessToken: config.accessToken!,
            recipientPhone: phone,
            templateName: broadcast.templateName,
            templateLanguage: broadcast.templateLang,
            templateComponents: personalize(components, firstName),
        });

        if (!result.success) {
            await prisma.broadcastLog.update({ where: { id: log.id }, data: { status: 'FAILED', errorMessage: result.error?.slice(0, 500) } });
            await prisma.broadcast.update({ where: { id: broadcastId }, data: { failedCount: { increment: 1 } } });
            return;
        }

        const sentAt = new Date();
        await prisma.broadcastLog.update({ where: { id: log.id }, data: { status: 'SENT', sentAt } });
        await prisma.broadcast.update({ where: { id: broadcastId }, data: { sentCount: { increment: 1 } } });

        // Si ya hay una conversación abierta con ese cliente, el mensaje queda en
        // el hilo. Si no, aparece cuando el cliente responda (ver webhook).
        const open = await prisma.conversation.findFirst({
            where: { companyId: broadcast.companyId, contactId: log.contact.id, channelId: channel.id, status: 'OPEN' },
            select: { id: true },
        });
        if (open) {
            await prisma.message.create({
                data: {
                    companyId: broadcast.companyId,
                    conversationId: open.id,
                    direction: MessageDirection.OUTBOUND,
                    from: config.phoneNumberId!,
                    to: phone,
                    content: personalize(broadcast.templateBody || `[Plantilla: ${broadcast.templateName}]`, firstName),
                    providerMessageId: result.messageId,
                    senderId: broadcast.createdById,
                    createdAt: sentAt,
                },
            }).catch(() => { /* el aviso en el hilo es opcional */ });
            await prisma.conversation.update({
                where: { id: open.id },
                data: { lastMessageAt: sentAt },
            }).catch(() => {});
        }
    };

    while (Date.now() < deadline) {
        const batch = await prisma.broadcastLog.findMany({
            where: { broadcastId, status: 'PENDING' },
            select: { id: true, contact: { select: { id: true, name: true, phone: true } } },
            orderBy: { createdAt: 'asc' },
            take: PARALLEL,
        });
        if (batch.length === 0) break;
        await Promise.all(batch.map(sendOne));
    }

    const [pending, initialSending, latest] = await Promise.all([
        prisma.broadcastLog.count({ where: { broadcastId, status: 'PENDING' } }),
        prisma.broadcastLog.count({ where: { broadcastId, status: 'SENDING' } }),
        prisma.broadcast.findUnique({ where: { id: broadcastId }, select: { updatedAt: true } }),
    ]);
    let sending = initialSending;

    // Un proceso que murió a mitad de un envío deja destinatarios «enviando».
    // Si no hay avance en 10 minutos se cierran como fallidos para no colgar la difusión.
    if (pending === 0 && sending > 0 && latest && Date.now() - latest.updatedAt.getTime() > 10 * 60 * 1000) {
        const stale = await prisma.broadcastLog.updateMany({
            where: { broadcastId, status: 'SENDING' },
            data: { status: 'FAILED', errorMessage: 'Envío interrumpido: no se confirmó con WhatsApp.' },
        });
        await prisma.broadcast.update({ where: { id: broadcastId }, data: { failedCount: { increment: stale.count } } });
        sending = 0;
    }

    if (pending === 0 && sending === 0) {
        const final = await prisma.broadcast.findUnique({ where: { id: broadcastId }, select: { sentCount: true } });
        await prisma.broadcast.updateMany({
            where: { id: broadcastId, status: 'IN_PROGRESS' },
            data: { status: (final?.sentCount ?? 0) > 0 ? 'COMPLETED' : 'FAILED', completedAt: new Date() },
        });
        return { status: 'COMPLETED' as const, remaining: 0 };
    }

    return { status: 'IN_PROGRESS' as const, remaining: pending + sending };
}

/**
 * Cuando un cliente responde a una difusión y se abre una conversación nueva,
 * se pone primero el mensaje que recibió, para que la IA y el asesor sepan a
 * qué está respondiendo. Solo difusiones de los últimos 7 días.
 */
export async function attachRecentBroadcast(params: {
    companyId: string;
    conversationId: string;
    contact: { id: string; name: string | null; phone: string };
    to: string;
    from: string;
}) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const log = await prisma.broadcastLog.findFirst({
        where: {
            contactId: params.contact.id,
            status: 'SENT',
            sentAt: { gte: since },
            broadcast: { companyId: params.companyId },
        },
        orderBy: { sentAt: 'desc' },
        select: { sentAt: true, broadcast: { select: { templateBody: true, templateName: true, createdById: true } } },
    });
    if (!log?.sentAt) return;

    const firstName = contactFirstName(params.contact.name, params.contact.phone);
    await prisma.message.create({
        data: {
            companyId: params.companyId,
            conversationId: params.conversationId,
            direction: MessageDirection.OUTBOUND,
            from: params.from,
            to: params.to,
            content: personalize(log.broadcast.templateBody || `[Plantilla: ${log.broadcast.templateName}]`, firstName),
            senderId: log.broadcast.createdById,
            createdAt: log.sentAt,
        },
    });
}
