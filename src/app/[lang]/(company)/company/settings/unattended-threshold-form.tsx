'use client';

import { useState, useTransition } from 'react';
import { Clock } from 'lucide-react';
import { CARD } from '@/lib/ui-surface';
import { cn } from '@/lib/utils';
import { updateUnattendedThreshold } from './actions';
import { SaveBar, SectionHeading } from './section-heading';

const PRESETS = [5, 10, 20, 30, 60];

function presetLabel(minutes: number) {
    return minutes === 60 ? '1 hora' : `${minutes} min`;
}

export function UnattendedThresholdForm({ current }: { current: number }) {
    const [minutes, setMinutes] = useState<number>(current);
    const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
    const [isPending, startTransition] = useTransition();

    const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440;

    function choose(value: number) {
        setMinutes(value);
        setFeedback(null);
    }

    function save() {
        setFeedback(null);
        startTransition(async () => {
            const result = await updateUnattendedThreshold(minutes);
            setFeedback({ ok: result.success, text: result.success ? 'Cambios guardados.' : result.message });
        });
    }

    return (
        <div className="space-y-4">
            <SectionHeading
                icon={Clock}
                title="Conversaciones desatendidas"
                description="Cuánto puede esperar un cliente que escribió sin que nadie del equipo le responda antes de que la conversación cuente como desatendida."
            />

            <div className={`${CARD} space-y-7 p-6 sm:p-7`}>
                <fieldset>
                    <legend className="mb-3 text-sm font-medium text-foreground">Tiempo de espera</legend>
                    <div className="flex flex-wrap gap-2">
                        {PRESETS.map((preset) => {
                            const selected = minutes === preset;
                            return (
                                <button
                                    key={preset}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => choose(preset)}
                                    className={cn(
                                        'h-10 rounded-full px-4 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-4 focus-visible:ring-primary/15',
                                        selected
                                            ? 'bg-primary text-white'
                                            : 'bg-[#F2F2EF] text-foreground hover:bg-[#E8E9E3]',
                                    )}
                                >
                                    {presetLabel(preset)}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                <div className="space-y-2">
                    <label htmlFor="unattended-minutes" className="text-sm font-medium text-foreground">
                        Otro tiempo
                    </label>
                    <div className="flex max-w-[220px] items-center rounded-xl border border-[#DFE0DA] bg-white pr-3.5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/12">
                        <input
                            id="unattended-minutes"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={1440}
                            value={Number.isFinite(minutes) ? minutes : ''}
                            onChange={(e) => choose(Number(e.target.value))}
                            className="h-11 w-full min-w-0 rounded-xl bg-transparent px-3.5 text-sm tabular-nums text-foreground outline-none"
                        />
                        <span className="text-sm text-muted-foreground">minutos</span>
                    </div>
                    <p className={cn('text-xs', valid ? 'text-muted-foreground' : 'text-[#B91C1C]')}>
                        Entre 1 minuto y 24 horas (1440 minutos).
                    </p>
                </div>

                <SaveBar
                    feedback={feedback}
                    saving={isPending}
                    disabled={!valid || minutes === current}
                    onSave={save}
                />
            </div>
        </div>
    );
}
