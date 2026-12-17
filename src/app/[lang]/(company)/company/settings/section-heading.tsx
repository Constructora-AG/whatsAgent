import type { LucideIcon } from 'lucide-react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/** Título de bloque de Configuración: va fuera de la tarjeta, como en «Números de WhatsApp». */
export function SectionHeading({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
    return (
        <div className="space-y-2">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F7F8E6] text-primary">
                    <Icon className="h-4 w-4" strokeWidth={1.7} fill="currentColor" fillOpacity={0.12} />
                </span>
                {title}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
    );
}

/** Pie de tarjeta: resultado del guardado a la izquierda, botón Guardar a la derecha. */
export function SaveBar({
    feedback,
    saving,
    disabled,
    onSave,
}: {
    feedback: { ok: boolean; text: string } | null;
    saving: boolean;
    disabled: boolean;
    onSave: () => void;
}) {
    return (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EFEFEB] pt-5">
            {feedback && (
                <p
                    role="status"
                    className={cn(
                        'mr-auto flex items-center gap-2 text-sm',
                        feedback.ok ? 'text-[#15803D]' : 'text-[#B91C1C]',
                    )}
                >
                    {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    {feedback.text}
                </p>
            )}
            <Button onClick={onSave} disabled={saving || disabled} className="min-w-[120px]">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? 'Guardando…' : 'Guardar'}
            </Button>
        </div>
    );
}
