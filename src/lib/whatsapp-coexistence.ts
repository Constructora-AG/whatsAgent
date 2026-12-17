/**
 * Coexistencia de WhatsApp: el número de AG Constructora sigue funcionando en la app
 * WhatsApp Business del celular y, a la vez, en la Cloud API. Meta espeja lo que
 * se escribe desde el celular (`smb_message_echoes`), manda la agenda
 * (`smb_app_state_sync`) y, una sola vez al conectar, hasta 180 días de
 * historial (`history`).
 *
 * Portado de AT OS (src/lib/meta-messaging.ts y whatsapp-coexistence-sync.ts).
 */
import { prisma } from '@/lib/prisma';
import { ChannelType, ConversationStatus, MessageDirection, Prisma, type Channel } from '@prisma/client';
import { readChannelSecret } from '@/lib/channel-config';
import { extractMediaFromMessage, getWhatsAppMediaUrl } from '@/lib/whatsapp-media';
import { uploadToStorage, buildMediaPath } from '@/lib/storage';

// v26.0 como AT OS: /smb_app_data y los campos de coexistencia no existen en versiones viejas.
export const WA_GRAPH = 'https://graph.facebook.com/v26.0';

/**
 * Cuánto se calla el agente de IA en un chat después de que alguien contestó
 * desde el celular. Pasado ese tiempo, si el cliente vuelve a escribir, la IA
 * retoma la conversación.
 */
export const PHONE_REPLY_PAUSE_MS = 12 * 60 * 60 * 1000;

export function aiPausedByPhone(phoneReplyAt: Date | null | undefined): boolean {
    return !!phoneReplyAt && Date.now() - phoneReplyAt.getTime() < PHONE_REPLY_PAUSE_MS;
}

// ── Tipos del webhook ────────────────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
export type WaMessage = {
    id: string;
    from: string;
    /** Solo en los ecos: a quién le escribió el celular. */
    to?: string;
    timestamp?: string;
    type?: string;
    text?: { body?: string };
    interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
    button?: { text?: string };
    location?: { name?: string; address?: string };
    [key: string]: any;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

export type WaHistoryValue = {
    metadata?: { phone_number_id?: string };
    history?: Array<{
        metadata?: { progress?: number };
        threads?: Array<{ id?: string; messages?: WaMessage[] }>;
        errors?: Array<{ code?: number }>;
    }>;
    errors?: Array<{ code?: number }>;
};

export type WaStateSyncEntry = {
    type?: string;
    action?: string;
    contact?: { full_name?: string; first_name?: string; phone_number?: string };
};

// ── Utilidades ───────────────────────────────────────────────────────────────

/** Los teléfonos se guardan como wa_id: solo dígitos, con indicativo. */
export function waDigits(phone: string | null | undefined): string {
    return (phone || '').replace(/\D/g, '');
}

function waDate(ts: string | undefined): Date {
    const n = Number(ts);
    return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : new Date();
}

const MEDIA_LABEL: Record<string, string> = {
    image: 'Foto',
    video: 'Video',
    audio: 'Audio',
    document: 'Documento',
    sticker: 'Sticker',
};

/** Tipos que no son un mensaje para la bandeja (reacciones, ediciones, avisos). */
const SKIP_TYPES = new Set(['reaction', 'edit', 'revoke', 'system', 'unsupported', 'ephemeral']);

/** Texto legible de un mensaje; null si no es un mensaje para la bandeja. */
export function waMessageText(m: WaMessage): string | null {
    if (m.type && SKIP_TYPES.has(m.type)) return null;
    if (m.text?.body) return m.text.body;
    const media = extractMediaFromMessage(m);
    if (media) return media.caption || `(${MEDIA_LABEL[media.mediaType] || 'Archivo'})`;
    if (m.interactive?.button_reply?.title) return m.interactive.button_reply.title;
    if (m.interactive?.list_reply?.title) return m.interactive.list_reply.title;
    if (m.button?.text) return m.button.text;
    if (m.location) return `(Ubicación${m.location.name ? `: ${m.location.name}` : ''})`;
    if (m.type === 'contacts') return '(Contacto compartido)';
    if (m.type === 'media_placeholder') return '(Archivo que WhatsApp ya no conserva)';
    return null;
}

export function readWaToken(channel: Pick<Channel, 'configJson'>): string | undefined {
    const cfg = channel.configJson as { accessToken?: string } | null;
    return readChannelSecret(cfg?.accessToken);
}

export async function findWhatsAppChannel(phoneNumberId: string) {
    return prisma.channel.findFirst({
        where: { type: ChannelType.WHATSAPP, configJson: { path: ['phoneNumberId'], equals: phoneNumberId } },
    });
}

/**
 * Baja un adjunto de Meta y lo sube a Storage. Devuelve los campos del mensaje,
 * o null si no se pudo (el mensaje se guarda igual, con el texto de respaldo).
 */
export async function storeWhatsAppMedia(
    companyId: string,
    media: { mediaId: string; mediaType: string; mimeType?: string; fileName?: string },
    token: string,
): Promise<{ mediaUrl: string; mediaType: string; mimeType: string; fileName?: string } | null> {
    const metaMedia = await getWhatsAppMediaUrl(media.mediaId, token);
    if (!metaMedia) return null;
    const mime = metaMedia.mimeType || media.mimeType || 'application/octet-stream';
    const ext = mime.split('/')[1]?.split(';')[0] || 'bin';
    const name = media.fileName || `${media.mediaType}.${ext}`;
    const res = await fetch(metaMedia.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const url = await uploadToStorage(Buffer.from(await res.arrayBuffer()), buildMediaPath(companyId, name), mime);
    return url ? { mediaUrl: url, mediaType: media.mediaType, mimeType: mime, fileName: media.fileName } : null;
}

async function findOrCreateContact(companyId: string, phone: string, name?: string | null) {
    const existing = await prisma.contact.findFirst({ where: { companyId, phone } });
    if (existing) return existing;
    return prisma.contact.create({
        data: { companyId, phone, name: name || phone, originChannel: ChannelType.WHATSAPP },
    });
}

/** Un nombre que solo repite el teléfono no es un nombre: se puede reemplazar. */
function isPlaceholderName(name: string | null, phone: string): boolean {
    return !name || waDigits(name) === phone;
}

// ── Conexión ─────────────────────────────────────────────────────────────────

/**
 * Pide a Meta la agenda y el historial del número. Meta no los manda solo: hay
 * que pedirlos dentro de las 24 h siguientes a la conexión y cada uno se puede
 * pedir UNA sola vez. Primero la agenda y luego el historial, como indica Meta.
 */
export async function requestCoexistenceSync(phoneNumberId: string, token: string): Promise<string[]> {
    const errors: string[] = [];
    for (const syncType of ['smb_app_state_sync', 'history'] as const) {
        try {
            const res = await fetch(`${WA_GRAPH}/${phoneNumberId}/smb_app_data`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: syncType }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || json?.success === false) {
                errors.push(`${syncType}: ${json?.error?.message ?? `Meta respondió ${res.status}`}`);
            }
        } catch (err) {
            errors.push(`${syncType}: ${err instanceof Error ? err.message : 'error de red'}`);
        }
    }
    if (errors.length) console.error('[WhatsApp coexistencia] Meta rechazó la sincronización', { phoneNumberId, errors });
    return errors;
}

// ── Webhook ──────────────────────────────────────────────────────────────────

/**
 * Lo que el equipo escribe desde la app del celular. Se guarda como saliente y
 * calla a la IA en ese chat: ya contestó una persona.
 */
export async function processWhatsAppEcho(phoneNumberId: string, echo: WaMessage): Promise<void> {
    const recipient = waDigits(echo.to);
    if (!echo.id || !recipient) return;
    const content = waMessageText(echo);
    if (content === null) return;

    const channel = await findWhatsAppChannel(phoneNumberId);
    if (!channel) {
        console.warn('[WhatsApp coexistencia] Eco sin canal', { phoneNumberId });
        return;
    }
    const { companyId } = channel;

    const dup = await prisma.message.findFirst({ where: { providerMessageId: echo.id, companyId }, select: { id: true } });
    if (dup) return;

    const contact = await findOrCreateContact(companyId, recipient);
    // Meta da la hora en segundos: un eco en vivo se fecha con la hora de llegada
    // para que no quede antes del mensaje del cliente que llegó en ese mismo segundo.
    const waAt = waDate(echo.timestamp);
    const sentAt = Math.abs(Date.now() - waAt.getTime()) < 120_000 ? new Date() : waAt;

    let conversation = await prisma.conversation.findFirst({
        where: { companyId, contactId: contact.id, channelId: channel.id, status: ConversationStatus.OPEN },
        select: { id: true },
    });
    if (!conversation) {
        // Chat que empezó el equipo desde el celular: nace sin agente de IA.
        conversation = await prisma.conversation.create({
            data: { companyId, channelId: channel.id, contactId: contact.id, status: ConversationStatus.OPEN, phoneReplyAt: sentAt },
            select: { id: true },
        });
    }

    const token = readWaToken(channel);
    const mediaInfo = extractMediaFromMessage(echo);
    const media = mediaInfo && token ? await storeWhatsAppMedia(companyId, mediaInfo, token).catch(() => null) : null;

    try {
        await prisma.message.create({
            data: {
                companyId,
                conversationId: conversation.id,
                direction: MessageDirection.OUTBOUND,
                from: phoneNumberId,
                to: recipient,
                content: media && mediaInfo && !mediaInfo.caption ? '' : content,
                providerMessageId: echo.id,
                status: 'sent',
                origin: 'phone',
                timestamp: sentAt,
                createdAt: sentAt,
                ...(media ?? {}),
            },
        });
    } catch (err) {
        if ((err as { code?: string })?.code === 'P2002') return; // llegó dos veces
        throw err;
    }

    await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: sentAt, phoneReplyAt: sentAt },
    });
}

/**
 * El volcado de historial que Meta manda una sola vez al conectar, en trozos
 * desordenados. Cada hilo va a la última conversación del contacto en ese
 * número; si no hay ninguna, se crea una ya resuelta para no llenar la bandeja
 * de chats viejos abiertos.
 */
export async function processWhatsAppHistory(phoneNumberId: string, value: WaHistoryValue): Promise<void> {
    const channel = await findWhatsAppChannel(phoneNumberId);
    if (!channel) {
        console.warn('[WhatsApp coexistencia] Historial sin canal', { phoneNumberId });
        return;
    }
    const { companyId } = channel;

    // 2593109: el negocio no compartió el historial; no llegará nada más.
    const declined = [...(value.errors ?? []), ...(value.history ?? []).flatMap((c) => c.errors ?? [])].some(
        (e) => e.code === 2593109,
    );
    let progress: number | null = declined ? 100 : null;

    for (const chunk of value.history ?? []) {
        if (typeof chunk.metadata?.progress === 'number') {
            progress = Math.max(progress ?? 0, Math.round(chunk.metadata.progress));
        }

        for (const thread of chunk.threads ?? []) {
            const phone = waDigits(thread.id);
            if (!phone) continue;

            const rows = (thread.messages ?? [])
                .map((m) => ({ m, content: m?.id ? waMessageText(m) : null }))
                .filter((r): r is { m: WaMessage; content: string } => r.content !== null);
            if (!rows.length) continue;

            const dates = rows.map((r) => waDate(r.m.timestamp)).sort((a, b) => a.getTime() - b.getTime());
            const oldest = dates[0];
            const newest = dates[dates.length - 1];

            const contact = await findOrCreateContact(companyId, phone);
            let conversation = await prisma.conversation.findFirst({
                where: { companyId, contactId: contact.id, channelId: channel.id },
                orderBy: { createdAt: 'desc' },
                select: { id: true },
            });
            if (!conversation) {
                conversation = await prisma.conversation.create({
                    data: {
                        companyId,
                        channelId: channel.id,
                        contactId: contact.id,
                        status: ConversationStatus.RESOLVED,
                        createdAt: oldest,
                        lastMessageAt: newest,
                    },
                    select: { id: true },
                });
            } else {
                await prisma.conversation.updateMany({
                    where: { id: conversation.id, lastMessageAt: { lt: newest } },
                    data: { lastMessageAt: newest },
                });
            }

            await prisma.message.createMany({
                skipDuplicates: true,
                data: rows.map(({ m, content }) => {
                    // El hilo es el contacto: si `from` no es él, lo mandó el negocio.
                    const outbound = waDigits(m.from) !== phone;
                    const at = waDate(m.timestamp);
                    return {
                        companyId,
                        conversationId: conversation.id,
                        direction: outbound ? MessageDirection.OUTBOUND : MessageDirection.INBOUND,
                        from: outbound ? phoneNumberId : phone,
                        to: outbound ? phone : phoneNumberId,
                        content,
                        providerMessageId: m.id,
                        origin: 'history',
                        timestamp: at,
                        createdAt: at,
                    };
                }),
            });
        }
    }

    if (progress === null) return;

    // Los trozos llegan desordenados: uno viejo no puede hacer retroceder la barra.
    const fresh = await prisma.channel.findUnique({ where: { id: channel.id }, select: { configJson: true } });
    const cfg = (fresh?.configJson ?? {}) as Record<string, unknown>;
    if (typeof cfg.historyProgress === 'number' && cfg.historyProgress >= progress) return;
    await prisma.channel.update({
        where: { id: channel.id },
        data: {
            configJson: {
                ...cfg,
                historyProgress: progress,
                ...(progress >= 100 ? { historyCompletedAt: new Date().toISOString() } : {}),
            } as Prisma.InputJsonValue,
        },
    });
}

/**
 * La agenda del celular: los nombres que el equipo tiene guardados. Crea el
 * contacto si no existe y solo reemplaza nombres que eran el puro número; un
 * borrado en el celular no borra el contacto de la plataforma.
 */
export async function processWhatsAppStateSync(phoneNumberId: string, entries: WaStateSyncEntry[]): Promise<void> {
    const channel = await findWhatsAppChannel(phoneNumberId);
    if (!channel) return;
    const { companyId } = channel;

    for (const entry of entries) {
        if (entry.type !== 'contact' || entry.action === 'remove' || entry.action === 'delete') continue;
        const phone = waDigits(entry.contact?.phone_number);
        const name = (entry.contact?.full_name || entry.contact?.first_name || '').trim();
        if (phone.length < 7) continue;

        const existing = await prisma.contact.findFirst({ where: { companyId, phone }, select: { id: true, name: true } });
        if (!existing) {
            await prisma.contact.create({
                data: { companyId, phone, name: name || phone, originChannel: ChannelType.WHATSAPP },
            });
        } else if (name && isPlaceholderName(existing.name, phone)) {
            await prisma.contact.update({ where: { id: existing.id }, data: { name } });
        }
    }
}
