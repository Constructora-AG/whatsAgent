'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { AssignmentStrategy } from '@prisma/client';
import { Check, Hand, Repeat, Scale, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ContactAvatar } from '@/components/contact-avatar';
import { CARD } from '@/lib/ui-surface';
import { cn } from '@/lib/utils';
import { updateAssignmentStrategy } from './actions';
import { SaveBar, SectionHeading } from './section-heading';

type Advisor = { id: string; name: string | null; email: string; role: string };

export const STRATEGY_OPTIONS: { value: AssignmentStrategy; label: string; description: string; icon: LucideIcon }[] = [
    { value: 'LEAST_BUSY', label: 'Menor carga', description: 'Va al asesor con menos conversaciones abiertas.', icon: Scale },
    { value: 'ROUND_ROBIN', label: 'Por turnos', description: 'Se reparten en orden, una a cada asesor.', icon: Repeat },
    { value: 'SPECIFIC_AGENT', label: 'Un solo asesor', description: 'Todas van a la misma persona.', icon: UserRound },
    { value: 'MANUAL_ONLY', label: 'Manual', description: 'Quedan en «Sin asignar» hasta que alguien las tome.', icon: Hand },
];

function sameSet(a: string[], b: string[]) {
    if (a.length !== b.length) return false;
    const sa = new Set(a);
    return b.every((x) => sa.has(x));
}

export function AssignmentForm({
    currentStrategy,
    currentAgentId,
    currentExcludedIds,
    agents,
}: {
    currentStrategy: AssignmentStrategy;
    currentAgentId: string | null;
    currentExcludedIds: string[];
    agents: Advisor[];
}) {
    const { lang } = useParams<{ lang: string }>();
    const [strategy, setStrategy] = useState<AssignmentStrategy>(currentStrategy);
    const [agentId, setAgentId] = useState<string>(currentAgentId || '');
    const [excluded, setExcluded] = useState<string[]>(currentExcludedIds);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

    const automatic = strategy === 'LEAST_BUSY' || strategy === 'ROUND_ROBIN';
    // Los administradores nunca entran al reparto automático: no se listan.
    const advisors = agents.filter((a) => a.role !== 'COMPANY_ADMIN');

    const hasChanges =
        strategy !== currentStrategy ||
        (strategy === 'SPECIFIC_AGENT' && agentId !== (currentAgentId || '')) ||
        (automatic && !sameSet(excluded, currentExcludedIds));

    function pick(value: AssignmentStrategy) {
        setStrategy(value);
        setFeedback(null);
    }

    function toggleReceives(id: string, receives: boolean) {
        setFeedback(null);
        setExcluded((prev) => (receives ? prev.filter((x) => x !== id) : [...prev, id]));
    }

    async function save() {
        setSaving(true);
        setFeedback(null);
        try {
            const result = await updateAssignmentStrategy(
                strategy,
                strategy === 'SPECIFIC_AGENT' ? agentId : undefined,
                automatic ? excluded : [],
            );
            setFeedback({ ok: result.success, text: result.success ? 'Cambios guardados.' : result.message });
        } catch {
            setFeedback({ ok: false, text: 'No se pudo guardar. Vuelve a intentarlo.' });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-4">
            <SectionHeading
                icon={Users}
                title="Asignación de asesores"
                description="Cuando la IA pasa una conversación a una persona, así se elige qué asesor la atiende."
            />

            <div className={`${CARD} space-y-7 p-6 sm:p-7`}>
                <fieldset className="space-y-3">
                    <legend className="mb-3 text-sm font-medium text-foreground">Cómo se reparten</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {STRATEGY_OPTIONS.map((option) => {
                            const selected = strategy === option.value;
                            return (
                                <label
                                    key={option.value}
                                    className={cn(
                                        'relative flex cursor-pointer items-start gap-3.5 rounded-[20px] border p-4 transition-colors',
                                        'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/15',
                                        selected
                                            ? 'border-primary bg-[#FAFBEF]'
                                            : 'border-[#E6E7E1] hover:border-[#C8CAC2] hover:bg-[#FAFAF8]',
                                    )}
                                >
                                    <input
                                        type="radio"
                                        name="assignment-strategy"
                                        value={option.value}
                                        checked={selected}
                                        onChange={() => pick(option.value)}
                                        className="sr-only"
                                    />
                                    <span
                                        className={cn(
                                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]',
                                            selected ? 'bg-primary text-white' : 'bg-[#F7F8E6] text-primary',
                                        )}
                                    >
                                        <option.icon className="h-[18px] w-[18px]" strokeWidth={1.7} />
                                    </span>
                                    <span className="min-w-0 flex-1 pr-6">
                                        <span className="block text-sm font-semibold text-foreground">{option.label}</span>
                                        <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                                            {option.description}
                                        </span>
                                    </span>
                                    {selected && (
                                        <span className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                                            <Check className="h-3 w-3" strokeWidth={3} />
                                        </span>
                                    )}
                                </label>
                            );
                        })}
                    </div>
                </fieldset>

                {strategy === 'SPECIFIC_AGENT' && (
                    <div className="max-w-sm space-y-2">
                        <label className="text-sm font-medium text-foreground">Asesor que las recibe</label>
                        <Select value={agentId} onValueChange={(v) => { setAgentId(v); setFeedback(null); }}>
                            <SelectTrigger>
                                <SelectValue placeholder="Elige un asesor" />
                            </SelectTrigger>
                            <SelectContent>
                                {agents.map((a) => (
                                    <SelectItem key={a.id} value={a.id}>
                                        {a.name || a.email}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}

                {automatic && (
                    <div className="space-y-3">
                        <div>
                            <p className="text-sm font-medium text-foreground">Quién entra al reparto</p>
                            <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                                Si apagas a alguien, no le llegan conversaciones solas, pero se le pueden asignar a mano desde el chat. Los administradores no entran al reparto.
                            </p>
                        </div>
                        {advisors.length === 0 ? (
                            <div className="rounded-[20px] bg-[#F6F6F3] px-5 py-6 text-center">
                                <p className="text-sm font-medium text-foreground">Todavía no hay asesores</p>
                                <p className="mt-1 text-[13px] text-muted-foreground">
                                    Mientras tanto, las conversaciones que la IA pase quedan en «Sin asignar».{' '}
                                    <Link href={`/${lang}/company/agents`} className="font-medium text-primary hover:underline">
                                        Invitar asesores
                                    </Link>
                                </p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-[#EFEFEB] rounded-[20px] bg-[#F6F6F3] px-4">
                                {advisors.map((a) => {
                                    const receives = !excluded.includes(a.id);
                                    const switchId = `receives-${a.id}`;
                                    return (
                                        <li key={a.id} className="relative flex items-center gap-3 py-3">
                                            <ContactAvatar name={a.name || a.email} className="h-9 w-9 text-xs" />
                                            <label htmlFor={switchId} className="min-w-0 flex-1 cursor-pointer">
                                                <span className="block truncate text-sm font-medium text-foreground">{a.name || a.email}</span>
                                                <span className="block truncate text-xs text-muted-foreground">
                                                    {receives ? 'Recibe conversaciones' : 'Fuera del reparto'}
                                                </span>
                                            </label>
                                            <Switch
                                                id={switchId}
                                                checked={receives}
                                                onCheckedChange={(v) => toggleReceives(a.id, v)}
                                            />
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                )}

                <SaveBar feedback={feedback} saving={saving} disabled={!hasChanges || (strategy === 'SPECIFIC_AGENT' && !agentId)} onSave={save} />
            </div>
        </div>
    );
}
