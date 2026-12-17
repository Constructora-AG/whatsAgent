'use client';

import { useState, useActionState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Loader2, Check } from 'lucide-react';
import { updateAiAgent } from '../../actions';
import { useDictionary } from '@/lib/i18n-context';
import { AGENT_TYPE_CONFIGS } from '@/lib/ai-agent-types';
import { AgentTypeIcon, AGENT_TONE_CLASS } from '@/lib/ai-agent-icons';
import { AgentFields, type AgentFieldValues } from '../../agent-form-parts';
import type { AiAgentType } from '@/lib/ai-agent-types';
import { CARD } from '@/lib/ui-surface';
import { PlaygroundPanel } from './playground-panel';
import { AiAgentStatusToggle } from '../../ai-agent-status-toggle';

type Channel = { id: string; type: string; label?: string };

interface EditAgentFlowProps {
    lang: string;
    agent: {
        id: string;
        name: string;
        active: boolean;
        agentType: string;
        systemPrompt: string;
        contextInfo: string;
        model: string;
        temperature: number;
        bufferSeconds: number;
        transferKeywords: string;
        handlesAdLeads: boolean;
        channelIds: string[];
    };
    channels: Channel[];
    stats: { total: number; open: number };
}

export function EditAgentFlow({ lang, agent, channels, stats }: EditAgentFlowProps) {
    const dict = useDictionary();
    const t = dict.aiAgents || {};
    const ui = dict.ui || {};
    const locale = dict.dashboard?.common?.locale || 'es-CO';
    const router = useRouter();

    const [values, setValues] = useState<AgentFieldValues>({
        name: agent.name,
        systemPrompt: agent.systemPrompt,
        contextInfo: agent.contextInfo,
        model: agent.model,
        temperature: String(agent.temperature),
        bufferSeconds: String(agent.bufferSeconds ?? 0),
        transferKeywords: agent.transferKeywords,
        handlesAdLeads: agent.handlesAdLeads,
        channelIds: agent.channelIds,
    });

    const [state, formAction, isPending] = useActionState(updateAiAgent, undefined);

    const isSuccess = state?.startsWith('Success');
    const isError = state?.startsWith('Error');

    if (isSuccess) {
        router.push(`/${lang}/company/ai-agents`);
    }

    const type = AGENT_TYPE_CONFIGS[agent.agentType as AiAgentType] || AGENT_TYPE_CONFIGS.CUSTOM;
    const numbers = channels.filter((c) => values.channelIds.includes(c.id));
    const live = agent.active && agent.channelIds.length > 0;
    const listHref = `/${lang}/company/ai-agents`;

    return (
        <div className="space-y-8 pb-6">
            {/* Encabezado */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="truncate text-[26px] font-bold tracking-[-0.01em] text-foreground">{agent.name}</h1>
                    <nav aria-label="Ruta" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Link href={listHref} className="hover:text-primary">{t.title}</Link>
                        <ChevronRight className="h-3 w-3" />
                        <span>{t.editCrumb}</span>
                    </nav>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href={listHref}
                        className="rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-white hover:text-foreground"
                    >
                        {t.cancelBtn || ui.cancel}
                    </Link>
                    <button
                        type="submit"
                        form="agent-form"
                        disabled={isPending}
                        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5C6106] disabled:opacity-60"
                    >
                        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={2.2} />}
                        {t.saveChangesBtn}
                    </button>
                </div>
            </div>

            {isError && (
                <div role="alert" className="rounded-2xl bg-[#FEF2F2] px-5 py-3 text-sm text-[#B91C1C]">
                    {state?.replace('Error: ', '')}
                </div>
            )}

            <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_400px] [&>*]:min-w-0">
                {/* Formulario */}
                <form id="agent-form" action={formAction} className="space-y-8 min-w-0">
                    <input type="hidden" name="id" value={agent.id} />
                    <input type="hidden" name="agentType" value={agent.agentType} />
                    <AgentFields
                        lang={lang}
                        values={values}
                        onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
                        channels={channels}
                    />
                </form>

                {/* Ficha + prueba */}
                <aside className="space-y-8 xl:sticky xl:top-6 xl:mt-12">
                    <section className={`${CARD} p-7`}>
                        <div className="flex items-start gap-4">
                            <span className={`flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[22px] ${AGENT_TONE_CLASS[type.tone]}`}>
                                <AgentTypeIcon type={agent.agentType} className="h-6 w-6" />
                            </span>
                            <div className="min-w-0 flex-1 pt-1">
                                <p className="truncate text-lg font-semibold text-foreground">{values.name || agent.name}</p>
                                <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                                    <span className={`h-2 w-2 rounded-full ${live ? 'bg-[#16A34A]' : 'bg-[#C8CAC2]'}`} aria-hidden="true" />
                                    {live ? t.profileLive : agent.active ? t.profileNoNumber : t.profilePaused}
                                </p>
                            </div>
                            <AiAgentStatusToggle id={agent.id} initialStatus={agent.active} />
                        </div>
                        <dl className="mt-6 grid grid-cols-3 gap-2 rounded-[20px] bg-[#F6F6F3] p-4">
                            <div>
                                <dt className="text-xs text-muted-foreground">{t.statConversations}</dt>
                                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{stats.total.toLocaleString(locale)}</dd>
                            </div>
                            <div>
                                <dt className="text-xs text-muted-foreground">{t.statOpen}</dt>
                                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{stats.open.toLocaleString(locale)}</dd>
                            </div>
                            <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">{t.statNumber}</dt>
                                <dd className="mt-1 truncate text-sm font-medium text-foreground">
                                    {numbers.length ? numbers.map((n) => n.label || 'WhatsApp').join(', ') : t.noNumber}
                                </dd>
                            </div>
                        </dl>
                        <div className="mt-5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                            <span className="rounded-full bg-[#F7F8E6] px-3 py-1 font-medium text-[#5C6106]">{type.label}</span>
                            <span className="rounded-full bg-[#F2F2EF] px-3 py-1">{values.model}</span>
                        </div>
                    </section>

                    <PlaygroundPanel agentId={agent.id} />
                </aside>
            </div>
        </div>
    );
}
