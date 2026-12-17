import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { DeleteAiAgentDialog } from './delete-ai-agent-dialog';
import { AiAgentStatusToggle } from './ai-agent-status-toggle';
import { AGENT_TYPE_CONFIGS } from '@/lib/ai-agent-types';
import type { AiAgentType } from '@/lib/ai-agent-types';
import { Plus, Pencil, ChevronRight, Play } from 'lucide-react';
import { AgentTypeIcon, AGENT_TONE_CLASS } from '@/lib/ai-agent-icons';
import Link from 'next/link';
import { getDictionary } from '@/lib/dictionary';
import type { Locale } from '@/lib/dictionary';
import { CARD, CARD_HOVER } from '@/lib/ui-surface';

export default async function AiAgentsPage({ params }: { params: Promise<{ lang: string }> }) {
    const { lang } = await params;
    const session = await auth();
    if (!session?.user?.companyId) return null;
    const companyId = session.user.companyId;

    const [aiAgents, openByAgent] = await Promise.all([
        prisma.aiAgent.findMany({
            where: { companyId },
            include: {
                channels: { select: { id: true, type: true, configJson: true } },
                _count: { select: { conversations: { where: { isTest: false } } } },
            },
            orderBy: { createdAt: 'asc' },
        }),
        prisma.conversation.groupBy({
            by: ['handledByAiAgentId'],
            where: { companyId, isTest: false, status: 'OPEN', handledByAiAgentId: { not: null } },
            _count: { _all: true },
        }),
    ]);

    const dict = await getDictionary(lang as Locale);
    const t = dict.aiAgents || ({} as Record<string, any>);
    const openMap = new Map(openByAgent.map((r) => [r.handledByAiAgentId, r._count._all]));
    const locale = dict.dashboard?.common?.locale || 'es-CO';

    return (
        <div className="space-y-8 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">{t.title}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t.listSubtitle}</p>
                </div>
                <Link
                    href={`/${lang}/company/ai-agents/new`}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5C6106]"
                >
                    <Plus className="h-4 w-4" />
                    {t.newAgent}
                </Link>
            </div>

            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
                {aiAgents.map((agent) => {
                    const type = AGENT_TYPE_CONFIGS[agent.agentType as AiAgentType] || AGENT_TYPE_CONFIGS.CUSTOM;
                    const numbers = agent.channels
                        .filter((c) => c.type === 'WHATSAPP')
                        .map((c) => {
                            const cfg = (c.configJson || {}) as { label?: string; phoneDisplay?: string };
                            return cfg.label?.trim() || cfg.phoneDisplay || 'WhatsApp';
                        });
                    const editHref = `/${lang}/company/ai-agents/${agent.id}/edit`;
                    const live = agent.active && numbers.length > 0;

                    return (
                        <article key={agent.id} className={`${CARD} flex flex-col p-7`}>
                            <div className="flex items-start gap-4">
                                <span className={`flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[22px] ${AGENT_TONE_CLASS[type.tone]}`}>
                                    <AgentTypeIcon type={agent.agentType} className="h-6 w-6" />
                                </span>
                                <div className="min-w-0 flex-1 pt-1">
                                    <Link href={editHref} className="block truncate text-lg font-semibold tracking-[-0.01em] text-foreground hover:text-primary">
                                        {agent.name}
                                    </Link>
                                    <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                                        <span
                                            className={`h-2 w-2 rounded-full ${live ? 'bg-[#16A34A]' : 'bg-[#C8CAC2]'}`}
                                            aria-hidden="true"
                                        />
                                        {live ? t.profileLive : agent.active ? t.profileNoNumber : t.profilePaused}
                                    </p>
                                </div>
                                <AiAgentStatusToggle id={agent.id} initialStatus={agent.active} />
                            </div>

                            <p className="mt-5 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                                {agent.systemPrompt || t.defaultResponse}
                            </p>

                            <dl className="mt-6 grid grid-cols-3 gap-2 rounded-[20px] bg-[#F6F6F3] p-4">
                                <div>
                                    <dt className="text-xs text-muted-foreground">{t.statConversations}</dt>
                                    <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                                        {agent._count.conversations.toLocaleString(locale)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">{t.statOpen}</dt>
                                    <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                                        {(openMap.get(agent.id) ?? 0).toLocaleString(locale)}
                                    </dd>
                                </div>
                                <div className="min-w-0">
                                    <dt className="text-xs text-muted-foreground">{t.statNumber}</dt>
                                    <dd className="mt-1 truncate text-sm font-medium text-foreground" title={numbers.join(', ')}>
                                        {numbers.length ? numbers.join(', ') : t.noNumber}
                                    </dd>
                                </div>
                            </dl>

                            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span className="rounded-full bg-[#F7F8E6] px-3 py-1 font-medium text-[#5C6106]">{type.label}</span>
                                <span className="rounded-full bg-[#F2F2EF] px-3 py-1">{agent.model}</span>
                            </div>

                            <div className="mt-6 flex items-center gap-2">
                                <Link
                                    href={editHref}
                                    className="inline-flex items-center gap-2 rounded-full border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white"
                                >
                                    <Pencil className="h-4 w-4" strokeWidth={1.8} />
                                    {t.editBtn}
                                </Link>
                                <Link
                                    href={`${editHref}#probar`}
                                    className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-primary hover:bg-[#F7F8E6]"
                                >
                                    <Play className="h-4 w-4" strokeWidth={1.8} fill="currentColor" fillOpacity={0.14} />
                                    {t.testBtn}
                                </Link>
                                <div className="ml-auto">
                                    <DeleteAiAgentDialog agentId={agent.id} agentName={agent.name} />
                                </div>
                            </div>
                        </article>
                    );
                })}

                <Link
                    href={`/${lang}/company/ai-agents/new`}
                    className={`${CARD} ${CARD_HOVER} group flex min-h-[280px] flex-col items-center justify-center gap-4 p-7 text-center`}
                >
                    <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[22px] bg-[#EFEFEF] text-[#6A6969]">
                        <Plus className="h-6 w-6" strokeWidth={1.8} />
                    </span>
                    <span>
                        <span className="block text-[15px] font-medium text-foreground">
                            {aiAgents.length ? t.newCardTitle : t.newAgent}
                        </span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{t.newCardDesc}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
                        {t.newAgent}
                        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                </Link>
            </div>
        </div>
    );
}
