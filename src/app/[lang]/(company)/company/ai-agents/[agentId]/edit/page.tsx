import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { EditAgentFlow } from './edit-agent-flow';
import { redirect } from 'next/navigation';

export default async function EditAgentPage({ params }: { params: Promise<{ lang: string; agentId: string }> }) {
    const { lang, agentId } = await params;
    const session = await auth();
    if (!session?.user?.companyId) return null;

    const companyId = session.user.companyId;
    const [agent, channels, totalConversations, openConversations] = await Promise.all([
        prisma.aiAgent.findUnique({
            where: { id: agentId, companyId: session.user.companyId },
            include: { channels: { select: { id: true } } },
        }),
        prisma.channel.findMany({
            where: { companyId: session.user.companyId, type: 'WHATSAPP' },
            select: { id: true, type: true, configJson: true },
        }),
        prisma.conversation.count({ where: { companyId, handledByAiAgentId: agentId, isTest: false } }),
        prisma.conversation.count({ where: { companyId, handledByAiAgentId: agentId, isTest: false, status: 'OPEN' } }),
    ]);

    if (!agent) redirect(`/${lang}/company/ai-agents`);

    return (
        <EditAgentFlow
            lang={lang}
            agent={{
                id: agent.id,
                name: agent.name,
                active: agent.active,
                agentType: agent.agentType,
                systemPrompt: agent.systemPrompt,
                contextInfo: agent.contextInfo || '',
                model: agent.model,
                temperature: agent.temperature,
                bufferSeconds: agent.bufferSeconds,
                transferKeywords: agent.transferKeywords.join(', '),
                handlesAdLeads: agent.handlesAdLeads,
                channelIds: agent.channels.map(c => c.id),
            }}
            channels={channels
                .filter(c => !(c.configJson as { isPlayground?: boolean } | null)?.isPlayground)
                .map(c => {
                    const cfg = c.configJson as { label?: string; phoneDisplay?: string; phoneNumberId?: string } | null;
                    return { id: c.id, type: c.type, label: cfg?.label?.trim() || cfg?.phoneDisplay || cfg?.phoneNumberId || undefined };
                })}
            stats={{ total: totalConversations, open: openConversations }}
        />
    );
}
