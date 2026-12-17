import { prisma } from '@/lib/prisma';

export type ConversationCounts = {
    mine: number;
    unanswered: number;
    unassigned: number;
    ai: number;
    docs: number;
    all: number;
    resolved: number;
};

/**
 * Contadores de las vistas de la bandeja. Los usan la lista de conversaciones y
 * el panel de navegación, así que la lógica vive en un solo sitio.
 * Un asesor (isAgent) solo cuenta sus propias conversaciones.
 */
export async function getConversationCounts({
    companyId,
    userId,
    isAgent,
    channelId,
}: {
    companyId: string;
    userId: string;
    isAgent: boolean;
    channelId?: string;
}): Promise<ConversationCounts> {
    const base = { companyId, isTest: false, ...(channelId ? { channelId } : {}) };
    const mineScope = { assignedAgents: { some: { id: userId } } };

    const [mine, unassigned, all, resolved, ai, docs, openForUnanswered] = await Promise.all([
        prisma.conversation.count({ where: { ...base, ...mineScope, status: 'OPEN' } }),
        isAgent
            ? Promise.resolve(0)
            : prisma.conversation.count({
                where: { ...base, assignedAgents: { none: {} }, handledByAiAgentId: null, status: 'OPEN' },
            }),
        isAgent ? Promise.resolve(0) : prisma.conversation.count({ where: { ...base, status: 'OPEN' } }),
        prisma.conversation.count({ where: { ...base, ...(isAgent ? mineScope : {}), status: 'RESOLVED' } }),
        isAgent
            ? Promise.resolve(0)
            : prisma.conversation.count({ where: { ...base, handledByAiAgentId: { not: null }, status: 'OPEN' } }),
        isAgent
            ? Promise.resolve(0)
            : prisma.conversation.count({ where: { ...base, documentPendingAt: { not: null }, status: 'OPEN' } }),
        // «Sin responder»: el último mensaje es del cliente.
        prisma.conversation.findMany({
            where: { ...base, ...(isAgent ? mineScope : {}), status: 'OPEN' },
            select: { messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { direction: true } } },
        }),
    ]);

    const unanswered = openForUnanswered.filter((c) => c.messages[0]?.direction === 'INBOUND').length;
    return { mine, unanswered, unassigned, ai, docs, all, resolved };
}
