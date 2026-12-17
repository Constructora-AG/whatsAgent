'use client';

import { Switch } from '@/components/ui/switch';
import { Check, FileText, Megaphone, Phone, SlidersHorizontal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { CARD } from '@/lib/ui-surface';
import { useDictionary } from '@/lib/i18n-context';

/** Piezas compartidas por "Crear agente" y "Editar agente": mismas secciones, mismos campos. */

export const FIELD =
    'w-full rounded-2xl border border-[#E4E5DF] bg-[#F9F9F7] px-4 text-[14px] text-foreground placeholder:text-[#8A8E86] transition-colors focus:border-primary focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#6F7508]/10';
export const LABEL = 'block text-[13px] font-medium text-foreground';
export const HINT = 'mt-1.5 text-xs leading-relaxed text-muted-foreground';

export function fill(s: string | undefined, vars: Record<string, string | number>) {
    return (s || '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export function Section({
    title,
    icon: Icon,
    tone = 'blue',
    children,
}: {
    title: string;
    icon: LucideIcon;
    tone?: 'blue' | 'sky';
    children: React.ReactNode;
}) {
    return (
        <section>
            <h2 className="mb-4 flex items-center gap-2.5 text-base font-semibold text-foreground">
                <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                        tone === 'blue' ? 'bg-[#F7F8E6] text-primary' : 'bg-[#EFEFEF] text-[#6A6969]'
                    }`}
                >
                    <Icon className="h-4 w-4" strokeWidth={1.7} fill="currentColor" fillOpacity={0.12} />
                </span>
                {title}
            </h2>
            <div className={`${CARD} p-7`}>{children}</div>
        </section>
    );
}

export function ModelOptions() {
    return (
        <>
            <optgroup label="OpenAI">
                <option value="gpt-5.4-mini">GPT-5.4 Mini — Rápido y económico</option>
                <option value="gpt-5.4">GPT-5.4 — Equilibrado</option>
                <option value="gpt-5.5">GPT-5.5 — Más inteligente</option>
                <option value="gpt-4o-mini">GPT-4o Mini — Anterior</option>
                <option value="gpt-4o">GPT-4o — Anterior</option>
            </optgroup>
            <optgroup label="Anthropic Claude">
                <option value="claude-haiku-4-5-20251001">Claude Haiku 4.5 — Rápido</option>
                <option value="claude-sonnet-4-6">Claude Sonnet 4.6 — Equilibrado</option>
                <option value="claude-opus-4-8">Claude Opus 4.8 — Más avanzado</option>
                <option value="claude-opus-4-6">Claude Opus 4.6 — Anterior</option>
            </optgroup>
            <optgroup label="Google Gemini">
                <option value="gemini-3.5-flash">Gemini 3.5 Flash — Más reciente</option>
                <option value="gemini-2.5-pro">Gemini 2.5 Pro — Avanzado</option>
                <option value="gemini-2.5-flash">Gemini 2.5 Flash — Rápido y económico</option>
                <option value="gemini-2.0-flash">Gemini 2.0 Flash — Anterior</option>
                <option value="gemini-1.5-pro">Gemini 1.5 Pro — Anterior</option>
            </optgroup>
        </>
    );
}

export type AgentFieldValues = {
    name: string;
    systemPrompt: string;
    contextInfo: string;
    model: string;
    temperature: string;
    bufferSeconds: string;
    transferKeywords: string;
    handlesAdLeads: boolean;
    channelIds: string[];
};

type Channel = { id: string; type: string; label?: string };

/** Campos ocultos que leen las acciones del servidor, más las cuatro secciones visibles. */
export function AgentFields({
    values,
    onChange,
    channels,
    promptRows = 16,
}: {
    lang: string;
    values: AgentFieldValues;
    onChange: (patch: Partial<AgentFieldValues>) => void;
    channels: Channel[];
    promptRows?: number;
}) {
    const dict = useDictionary();
    const t = dict.aiAgents || {};
    const locale = dict.dashboard?.common?.locale || 'es-CO';

    return (
        <>
            <input type="hidden" name="model" value={values.model} />
            <input type="hidden" name="temperature" value={values.temperature} />
            <input type="hidden" name="bufferSeconds" value={values.bufferSeconds} />
            <input type="hidden" name="transferKeywords" value={values.transferKeywords} />
            <input type="hidden" name="dataCaptureEnabled" value="off" />
            <input type="hidden" name="handlesAdLeads" value={values.handlesAdLeads ? 'on' : 'off'} />
            {values.channelIds.map((id) => (
                <input key={id} type="hidden" name="channelIds" value={id} />
            ))}

            <Section title={t.sectionInstructions} icon={FileText}>
                <div className="space-y-6">
                    <div>
                        <label htmlFor="agent-name" className={LABEL}>{t.agentNameLabel}</label>
                        <input
                            id="agent-name"
                            name="name"
                            value={values.name}
                            onChange={(e) => onChange({ name: e.target.value })}
                            placeholder={t.agentNamePlaceholder}
                            required
                            className={`${FIELD} mt-2 h-12`}
                        />
                    </div>
                    <div>
                        <div className="flex items-baseline justify-between gap-3">
                            <label htmlFor="agent-prompt" className={LABEL}>{t.systemPromptLabel}</label>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {fill(t.charCount, { n: values.systemPrompt.length.toLocaleString(locale) })}
                            </span>
                        </div>
                        <p className={HINT}>{t.instructionsHint}</p>
                        <textarea
                            id="agent-prompt"
                            name="systemPrompt"
                            value={values.systemPrompt}
                            onChange={(e) => onChange({ systemPrompt: e.target.value })}
                            placeholder={t.promptInstructions}
                            rows={promptRows}
                            required
                            className={`${FIELD} mt-3 min-h-[240px] resize-y py-3.5 leading-relaxed [field-sizing:fixed]`}
                        />
                    </div>
                    <div>
                        <label htmlFor="agent-context" className={LABEL}>{t.additionalContext}</label>
                        <p className={HINT}>{t.contextHint}</p>
                        <textarea
                            id="agent-context"
                            name="contextInfo"
                            value={values.contextInfo}
                            onChange={(e) => onChange({ contextInfo: e.target.value })}
                            placeholder={t.contextInfoPlaceholder2}
                            rows={10}
                            className={`${FIELD} mt-3 resize-y py-3.5 leading-relaxed [field-sizing:fixed]`}
                        />
                    </div>
                </div>
            </Section>

            <Section title={t.sectionBehavior} icon={SlidersHorizontal} tone="sky">
                <div className="grid gap-6 md:grid-cols-2">
                    <div>
                        <label htmlFor="agent-model" className={LABEL}>{t.modelLabel}</label>
                        <select
                            id="agent-model"
                            value={values.model}
                            onChange={(e) => onChange({ model: e.target.value })}
                            className={`${FIELD} mt-2 h-12`}
                        >
                            <ModelOptions />
                        </select>
                    </div>
                    <div>
                        <div className="flex items-baseline justify-between">
                            <label htmlFor="agent-temp" className={LABEL}>{t.creativity}</label>
                            <span className="text-xs tabular-nums text-muted-foreground">{Number(values.temperature).toFixed(1)}</span>
                        </div>
                        <input
                            id="agent-temp"
                            type="range"
                            min="0"
                            max="2"
                            step="0.1"
                            value={values.temperature}
                            onChange={(e) => onChange({ temperature: e.target.value })}
                            className="mt-4 w-full accent-[#6F7508]"
                        />
                        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                            <span>{t.precise}</span>
                            <span>{t.creative}</span>
                        </div>
                    </div>
                    <div>
                        <label htmlFor="agent-buffer" className={LABEL}>{t.bufferLabel}</label>
                        <select
                            id="agent-buffer"
                            value={values.bufferSeconds}
                            onChange={(e) => onChange({ bufferSeconds: e.target.value })}
                            className={`${FIELD} mt-2 h-12`}
                        >
                            <option value="0">{t.bufferNow}</option>
                            {[5, 8, 10, 15].map((n) => (
                                <option key={n} value={String(n)}>{fill(t.bufferWait, { n })}</option>
                            ))}
                        </select>
                        <p className={HINT}>{t.bufferHint}</p>
                    </div>
                    <div>
                        <label htmlFor="agent-transfer" className={LABEL}>{t.transferWordsLabel}</label>
                        <input
                            id="agent-transfer"
                            value={values.transferKeywords}
                            onChange={(e) => onChange({ transferKeywords: e.target.value })}
                            className={`${FIELD} mt-2 h-12`}
                        />
                        <p className={HINT}>{t.transferHint}</p>
                    </div>
                </div>
            </Section>

            <Section title={t.sectionStore} icon={Megaphone}>
                <div>
                    <div className="flex items-center gap-4">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EFEFEF] text-[#6A6969]">
                            <Megaphone className="h-5 w-5" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p id="ads-label" className="text-[15px] font-medium text-foreground">{t.adsTitle}</p>
                            <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{t.adsDesc}</p>
                        </div>
                        <Switch
                            aria-labelledby="ads-label"
                            checked={values.handlesAdLeads}
                            onCheckedChange={(v) => onChange({ handlesAdLeads: v })}
                        />
                    </div>
                </div>
            </Section>

            {channels.length > 0 && (
                <Section title={t.sectionNumbers} icon={Phone} tone="sky">
                    <p className="mb-4 text-sm text-muted-foreground">{t.numbersHint}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {channels.map((ch) => {
                            const isSelected = values.channelIds.includes(ch.id);
                            return (
                                <button
                                    key={ch.id}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() =>
                                        onChange({
                                            channelIds: isSelected
                                                ? values.channelIds.filter((id) => id !== ch.id)
                                                : [...values.channelIds, ch.id],
                                        })
                                    }
                                    className={`flex items-center gap-3 rounded-[20px] border px-4 py-3.5 text-left transition-colors ${
                                        isSelected ? 'border-primary bg-[#FAFBEF]' : 'border-[#E4E5DF] bg-white hover:border-[#E2E79A]'
                                    }`}
                                >
                                    <span
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                            isSelected ? 'border-primary bg-primary text-white' : 'border-[#C8CAC2]'
                                        }`}
                                    >
                                        {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-medium text-foreground">WhatsApp</span>
                                        {ch.label && <span className="block truncate text-xs text-muted-foreground">{ch.label}</span>}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </Section>
            )}
        </>
    );
}
