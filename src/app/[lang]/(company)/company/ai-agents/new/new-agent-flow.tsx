'use client';

import { useState, useActionState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChevronRight, Loader2, MessageCircle, Power, Sparkles } from 'lucide-react';
import { AGENT_TYPE_CONFIGS, type AiAgentType } from '@/lib/ai-agent-types';
import { AgentTypeIcon, AGENT_TONE_CLASS } from '@/lib/ai-agent-icons';
import { CARD, CARD_HOVER } from '@/lib/ui-surface';
import { useDictionary } from '@/lib/i18n-context';
import { createAiAgent } from '../actions';
import { AgentFields, type AgentFieldValues } from '../agent-form-parts';

type Channel = { id: string; type: string; label?: string };

interface NewAgentFlowProps {
    lang: string;
    channels: Channel[];
}

const TEMPLATE_ORDER: AiAgentType[] = ['SALES', 'CUSTOMER_SERVICE', 'CUSTOM'];

export function NewAgentFlow({ lang, channels }: NewAgentFlowProps) {
    const dict = useDictionary();
    const t = dict.aiAgents || {};
    const router = useRouter();
    const listHref = `/${lang}/company/ai-agents`;

    const [step, setStep] = useState<1 | 2>(1);
    const [selectedType, setSelectedType] = useState<AiAgentType>('SALES');
    const [values, setValues] = useState<AgentFieldValues>({
        name: '',
        systemPrompt: '',
        contextInfo: '',
        model: 'gpt-5.4-mini',
        temperature: '0.5',
        bufferSeconds: '0',
        transferKeywords: 'humano, agente, persona',
        handlesAdLeads: false,
        // Con un solo número, el agente nace asignado a él.
        channelIds: channels.length === 1 ? [channels[0].id] : [],
    });

    const [state, formAction, isPending] = useActionState(createAiAgent, undefined);
    const isError = state?.startsWith('Error');
    if (state?.startsWith('Success')) router.push(listHref);

    function selectTemplate(type: AiAgentType) {
        const config = AGENT_TYPE_CONFIGS[type];
        setSelectedType(type);
        setValues((v) => ({
            ...v,
            name: type === 'CUSTOM' ? '' : `Agente de ${config.label.toLowerCase()}`,
            systemPrompt: config.defaultPrompt,
        }));
        setStep(2);
        window.scrollTo({ top: 0 });
    }

    const stepLabel = (n: 1 | 2) => (t.stepOf || 'Paso {n} de 2').replace('{n}', String(n));

    // ===== Paso 1: plantilla =====
    if (step === 1) {
        return (
            <div className="space-y-8 pb-6">
                <div>
                    <p className="text-xs font-medium text-primary">{stepLabel(1)}</p>
                    <h1 className="mt-1 text-[26px] font-bold tracking-[-0.01em] text-foreground">{t.createAgentPage}</h1>
                    <nav aria-label="Ruta" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Link href={listHref} className="hover:text-primary">{t.title}</Link>
                        <ChevronRight className="h-3 w-3" />
                        <span>{t.newAgent}</span>
                    </nav>
                </div>

                <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{t.createAgentPageDesc}</p>

                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {TEMPLATE_ORDER.map((type) => {
                        const config = AGENT_TYPE_CONFIGS[type];
                        return (
                            <button
                                key={type}
                                type="button"
                                onClick={() => selectTemplate(type)}
                                className={`${CARD} ${CARD_HOVER} group flex flex-col p-7 text-left outline-none focus-visible:ring-4 focus-visible:ring-primary/20`}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <span className={`flex h-[60px] w-[60px] items-center justify-center rounded-[22px] ${AGENT_TONE_CLASS[config.tone]}`}>
                                        <AgentTypeIcon type={type} className="h-6 w-6" />
                                    </span>
                                    {type === 'SALES' && (
                                        <span className="rounded-full bg-[#F7F8E6] px-3 py-1 text-xs font-medium text-[#5C6106]">
                                            {t.recommended || 'Recomendado'}
                                        </span>
                                    )}
                                </div>
                                <h2 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-foreground group-hover:text-primary">
                                    {config.label}
                                </h2>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{config.description}</p>
                                <ul className="mt-5 space-y-2.5 border-t border-[#EFEFEB] pt-5">
                                    {config.highlights.map((h) => (
                                        <li key={h} className="flex items-start gap-2.5 text-sm text-foreground">
                                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#E6F6EC] text-[#16A34A]">
                                                <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                            </span>
                                            {h}
                                        </li>
                                    ))}
                                </ul>
                                <span className="mt-auto inline-flex items-center gap-1.5 pt-7 text-sm font-medium text-primary">
                                    {t.useTemplate || 'Usar esta plantilla'}
                                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>
        );
    }

    // ===== Paso 2: configuración =====
    const config = AGENT_TYPE_CONFIGS[selectedType];
    const numbers = channels.filter((c) => values.channelIds.includes(c.id));

    return (
        <div className="space-y-8 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <p className="text-xs font-medium text-primary">{stepLabel(2)}</p>
                    <h1 className="mt-1 truncate text-[26px] font-bold tracking-[-0.01em] text-foreground">{t.configureAgent}</h1>
                    <nav aria-label="Ruta" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Link href={listHref} className="hover:text-primary">{t.title}</Link>
                        <ChevronRight className="h-3 w-3" />
                        <button type="button" onClick={() => setStep(1)} className="hover:text-primary">{t.newAgent}</button>
                        <ChevronRight className="h-3 w-3" />
                        <span>{config.label}</span>
                    </nav>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-white hover:text-foreground"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        {t.changeTemplate}
                    </button>
                    <button
                        type="submit"
                        form="agent-form"
                        disabled={isPending}
                        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5C6106] disabled:opacity-60"
                    >
                        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                        {t.createAgentBtn2}
                    </button>
                </div>
            </div>

            {isError && (
                <div role="alert" className="rounded-2xl bg-[#FEF2F2] px-5 py-3 text-sm text-[#B91C1C]">
                    {state?.replace('Error: ', '')}
                </div>
            )}

            <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 xl:grid-cols-[minmax(0,1fr)_400px] [&>*]:min-w-0">
                <form id="agent-form" action={formAction} className="min-w-0 space-y-8">
                    <input type="hidden" name="agentType" value={selectedType} />
                    <AgentFields
                        lang={lang}
                        values={values}
                        onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
                        channels={channels}
                        promptRows={14}
                    />
                </form>

                <aside className="space-y-8 xl:sticky xl:top-6 xl:mt-12">
                    {/* Ficha en vivo */}
                    <section className={`${CARD} p-7`}>
                        <div className="flex items-start gap-4">
                            <span className={`flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[22px] ${AGENT_TONE_CLASS[config.tone]}`}>
                                <AgentTypeIcon type={selectedType} className="h-6 w-6" />
                            </span>
                            <div className="min-w-0 flex-1 pt-1">
                                <p className="truncate text-lg font-semibold text-foreground">{values.name || t.agentNamePlaceholder}</p>
                                <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                                    <span className="h-2 w-2 rounded-full bg-[#C8CAC2]" aria-hidden="true" />
                                    {t.draftStatus || 'Sin crear todavía'}
                                </p>
                            </div>
                        </div>
                        <dl className="mt-6 grid grid-cols-2 gap-2 rounded-[20px] bg-[#F6F6F3] p-4">
                            <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">{t.statNumber}</dt>
                                <dd className="mt-1 truncate text-sm font-medium text-foreground">
                                    {numbers.length ? numbers.map((n) => n.label || 'WhatsApp').join(', ') : t.noNumber}
                                </dd>
                            </div>
                            <div className="min-w-0">
                                <dt className="text-xs text-muted-foreground">{t.modelLabel}</dt>
                                <dd className="mt-1 truncate text-sm font-medium text-foreground">{values.model}</dd>
                            </div>
                        </dl>
                        <div className="mt-5 flex flex-wrap gap-2 text-xs">
                            <span className="rounded-full bg-[#F7F8E6] px-3 py-1 font-medium text-[#5C6106]">{config.label}</span>
                        </div>
                    </section>

                    {/* Qué sigue */}
                    <section className={`${CARD} p-7`}>
                        <h2 className="text-base font-semibold text-foreground">{t.nextTitle || 'Después de crearlo'}</h2>
                        <ol className="mt-5 space-y-5">
                            {[
                                { icon: MessageCircle, title: t.nextTestTitle, desc: t.nextTestDesc },
                                { icon: Power, title: t.nextLiveTitle, desc: t.nextLiveDesc },
                            ].map(({ icon: StepIcon, title, desc }, i) => (
                                <li key={i} className="flex gap-4">
                                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFEFEF] text-[#6A6969]">
                                        <StepIcon className="h-5 w-5" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                                    </span>
                                    <div>
                                        <p className="text-sm font-medium text-foreground">{title}</p>
                                        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </section>
                </aside>
            </div>
        </div>
    );
}
