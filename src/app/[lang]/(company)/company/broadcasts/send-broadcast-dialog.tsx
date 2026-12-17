'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertCircle, AlertTriangle, ChevronLeft, ExternalLink, FileText, Image as ImageIcon, Loader2, Megaphone, UserRound, UsersRound } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { getWhatsAppTemplates } from '@/lib/template-actions';
import {
    CONTACT_NAME_TOKEN,
    buildComponents,
    prettyTemplateName,
    renderTemplateText,
    templateFields,
    type TemplateDef,
} from '@/lib/template-params';
import { createBroadcast } from './actions';

export type SendList = { id: string; name: string; count: number };

type Step = 'list' | 'template' | 'content' | 'confirm';

const STEPS: { key: Step; label: string }[] = [
    { key: 'list', label: 'Lista' },
    { key: 'template', label: 'Plantilla' },
    { key: 'content', label: 'Contenido' },
    { key: 'confirm', label: 'Enviar' },
];

const CATEGORY: Record<string, string> = { MARKETING: 'Marketing', UTILITY: 'Utilidad', AUTHENTICATION: 'Autenticación' };

const SAMPLE_NAME = 'Ana';

export function SendBroadcastDialog({
    open,
    onOpenChange,
    lists,
    preselectedListId,
    onStarted,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    lists: SendList[];
    preselectedListId?: string | null;
    onStarted: (broadcastId: string) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-[640px]">
                {open && (
                    <SendFlow
                        lists={lists}
                        preselected={lists.find((l) => l.id === preselectedListId) ?? null}
                        onClose={() => onOpenChange(false)}
                        onStarted={onStarted}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function SendFlow({
    lists,
    preselected,
    onClose,
    onStarted,
}: {
    lists: SendList[];
    preselected: SendList | null;
    onClose: () => void;
    onStarted: (broadcastId: string) => void;
}) {
    const [step, setStep] = useState<Step>(preselected ? 'template' : 'list');
    const [list, setList] = useState<SendList | null>(preselected);
    const [templates, setTemplates] = useState<TemplateDef[] | null>(null);
    const [templateError, setTemplateError] = useState<string | null>(null);
    const [template, setTemplate] = useState<TemplateDef | null>(null);
    const [values, setValues] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const loadTemplates = useCallback(async () => {
        setTemplateError(null);
        setTemplates(null);
        const result = await getWhatsAppTemplates('APPROVED');
        if (result.success && result.templates) {
            // Las de autenticación son códigos de un solo uso: no sirven para difusión.
            setTemplates((result.templates as unknown as TemplateDef[]).filter((t) => t.category !== 'AUTHENTICATION'));
        } else {
            setTemplateError(result.error || 'No se pudieron cargar las plantillas.');
        }
    }, []);

    useEffect(() => {
        // Carga inicial desde Meta; el estado se actualiza al llegar la respuesta.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadTemplates();
    }, [loadTemplates]);

    const fields = template ? templateFields(template) : [];
    const missing = fields.filter((f) => {
        const v = values[f.key]?.trim();
        if (!v) return true;
        return f.kind === 'media' && !/^https:\/\/\S+$/.test(v);
    });

    function chooseTemplate(t: TemplateDef) {
        setTemplate(t);
        // Si hay una sola variable en el cuerpo, casi siempre es el nombre: se propone.
        const bodyFields = templateFields(t).filter((f) => f.section === 'body');
        setValues(bodyFields.length === 1 ? { [bodyFields[0].key]: CONTACT_NAME_TOKEN } : {});
        setStep(templateFields(t).length ? 'content' : 'confirm');
    }

    function back() {
        setError(null);
        if (step === 'confirm') setStep(fields.length ? 'content' : 'template');
        else if (step === 'content') setStep('template');
        else if (step === 'template') setStep('list');
    }

    function send() {
        if (!list || !template) return;
        setError(null);
        const text = renderTemplateText(template, values);
        startTransition(async () => {
            const result = await createBroadcast({
                contactListId: list.id,
                templateName: template.name,
                templateLang: template.language,
                templateComponents: buildComponents(template, values),
                templateBody: [text.header, text.body].filter(Boolean).join('\n\n'),
            });
            if (!result.success) {
                setError(result.error);
                return;
            }
            onStarted(result.broadcastId);
            onClose();
        });
    }

    const stepIndex = STEPS.findIndex((s) => s.key === step);

    return (
        <>
            <DialogHeader className="space-y-3 px-6 pb-4 pt-6">
                <DialogTitle>Nueva difusión</DialogTitle>
                <DialogDescription className="sr-only">Envía una plantilla aprobada de WhatsApp a una lista.</DialogDescription>
                <ol className="flex items-center gap-2 text-xs" aria-label="Pasos">
                    {STEPS.map((s, i) => (
                        <li key={s.key} className="flex items-center gap-2">
                            <span
                                aria-current={i === stepIndex ? 'step' : undefined}
                                className={cn(
                                    'flex h-6 items-center gap-1.5 rounded-full px-2.5 font-medium',
                                    i === stepIndex ? 'bg-primary text-white' : i < stepIndex ? 'bg-[#F7F8E6] text-primary' : 'bg-[#F2F2EF] text-muted-foreground',
                                )}
                            >
                                <span className="tabular-nums">{i + 1}</span>
                                <span className="hidden sm:inline">{s.label}</span>
                            </span>
                            {i < STEPS.length - 1 && <span className="h-px w-3 bg-[#DFE0DA] sm:w-5" aria-hidden />}
                        </li>
                    ))}
                </ol>
            </DialogHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
                {step === 'list' && (
                    <fieldset className="space-y-2">
                        <legend className="mb-3 text-sm text-muted-foreground">¿A quién se la envías?</legend>
                        {lists.map((l) => (
                            <button
                                key={l.id}
                                type="button"
                                onClick={() => { setList(l); setStep('template'); }}
                                className={cn(
                                    'flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left outline-none transition-colors focus-visible:ring-4 focus-visible:ring-primary/15',
                                    list?.id === l.id ? 'border-primary bg-[#FAFBEF]' : 'border-[#E6E7E1] hover:border-[#C8CAC2]',
                                )}
                            >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F7F8E6] text-primary">
                                    <UsersRound className="h-4 w-4" />
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{l.name}</span>
                                <span className="text-sm tabular-nums text-muted-foreground">
                                    {l.count.toLocaleString('es-CO')} {l.count === 1 ? 'persona' : 'personas'}
                                </span>
                            </button>
                        ))}
                    </fieldset>
                )}

                {step === 'template' && (
                    <div className="space-y-2">
                        <p className="mb-3 text-sm text-muted-foreground">
                            Solo aparecen las plantillas que Meta ya aprobó. Se crean en Configuración → Plantillas.
                        </p>
                        {templateError ? (
                            <div className="rounded-2xl bg-[#FEF2F2] px-4 py-4 text-sm text-[#B91C1C]">
                                <p>{templateError}</p>
                                <button type="button" onClick={loadTemplates} className="mt-2 font-medium underline">Reintentar</button>
                            </div>
                        ) : templates === null ? (
                            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" /> Cargando plantillas de WhatsApp…
                            </div>
                        ) : templates.length === 0 ? (
                            <p className="rounded-2xl bg-[#F6F6F3] px-4 py-10 text-center text-sm text-muted-foreground">
                                No hay plantillas aprobadas todavía.
                            </p>
                        ) : (
                            templates.map((t) => {
                                const text = renderTemplateText(t, {});
                                return (
                                    <button
                                        key={`${t.name}-${t.language}`}
                                        type="button"
                                        onClick={() => chooseTemplate(t)}
                                        className={cn(
                                            'w-full rounded-2xl border px-4 py-3 text-left outline-none transition-colors focus-visible:ring-4 focus-visible:ring-primary/15',
                                            template?.name === t.name && template.language === t.language
                                                ? 'border-primary bg-[#FAFBEF]'
                                                : 'border-[#E6E7E1] hover:border-[#C8CAC2]',
                                        )}
                                    >
                                        <span className="flex items-center gap-2">
                                            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{prettyTemplateName(t.name)}</span>
                                            {text.mediaFormat && <ImageIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Con imagen o archivo" />}
                                            <span className="shrink-0 rounded-full bg-[#F2F2EF] px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                                {CATEGORY[t.category] ?? t.category}
                                            </span>
                                        </span>
                                        {text.body && <span className="mt-1 line-clamp-2 block pl-6 text-xs leading-relaxed text-muted-foreground">{text.body}</span>}
                                    </button>
                                );
                            })
                        )}
                    </div>
                )}

                {step === 'content' && template && (
                    <div className="grid gap-6 sm:grid-cols-[1fr_240px]">
                        <div className="space-y-4">
                            {fields.map((f) => {
                                const value = values[f.key] ?? '';
                                const usesName = value === CONTACT_NAME_TOKEN;
                                return (
                                    <div key={f.key} className="space-y-2">
                                        <Label htmlFor={f.key} className="first-letter:uppercase">{f.label}</Label>
                                        {f.section === 'body' && (
                                            <div className="flex gap-1.5">
                                                <button
                                                    type="button"
                                                    aria-pressed={usesName}
                                                    onClick={() => setValues((v) => ({ ...v, [f.key]: usesName ? '' : CONTACT_NAME_TOKEN }))}
                                                    className={cn(
                                                        'flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-primary/15',
                                                        usesName ? 'bg-primary text-white' : 'bg-[#F2F2EF] text-foreground hover:bg-[#E8E9E3]',
                                                    )}
                                                >
                                                    <UserRound className="h-3.5 w-3.5" /> Nombre del cliente
                                                </button>
                                            </div>
                                        )}
                                        {!usesName && (
                                            <Input
                                                id={f.key}
                                                value={value}
                                                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                                placeholder={f.kind === 'media' ? 'https://…' : 'Escribe el texto'}
                                                inputMode={f.kind === 'media' ? 'url' : undefined}
                                            />
                                        )}
                                        {f.kind === 'media' && (
                                            <p className="text-xs text-muted-foreground">Enlace público que empiece por https://, por ejemplo la foto del producto en la tienda.</p>
                                        )}
                                        {usesName && (
                                            <p className="text-xs text-muted-foreground">Cada persona recibe su primer nombre; si no lo tenemos, dice «cliente».</p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        <Preview template={template} values={values} />
                    </div>
                )}

                {step === 'confirm' && template && list && (
                    <div className="grid gap-6 sm:grid-cols-[1fr_240px]">
                        <div className="space-y-4">
                            <dl className="divide-y divide-[#EFEFEB] rounded-2xl border border-[#E6E7E1] text-sm">
                                {[
                                    ['Lista', list.name],
                                    ['Personas', list.count.toLocaleString('es-CO')],
                                    ['Plantilla', prettyTemplateName(template.name)],
                                    ['Tipo', CATEGORY[template.category] ?? template.category],
                                ].map(([k, v]) => (
                                    <div key={k} className="flex items-center justify-between gap-4 px-4 py-3">
                                        <dt className="text-muted-foreground">{k}</dt>
                                        <dd className="truncate font-medium text-foreground">{v}</dd>
                                    </div>
                                ))}
                            </dl>
                            <p className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#B45309]">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>
                                    Se envía a <strong>{list.count.toLocaleString('es-CO')} {list.count === 1 ? 'persona' : 'personas'}</strong> y no se puede deshacer.
                                    Meta cobra cada mensaje de plantilla entregado según su tarifa.
                                </span>
                            </p>
                            {error && (
                                <p role="alert" className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                    {error}
                                </p>
                            )}
                        </div>
                        <Preview template={template} values={values} />
                    </div>
                )}
            </div>

            <DialogFooter className="mt-4 flex-row items-center justify-between gap-3 border-t border-[#EFEFEB] px-6 py-4 sm:justify-between">
                {step !== 'list' && !(step === 'template' && preselected) ? (
                    <Button variant="ghost" onClick={back} disabled={isPending}>
                        <ChevronLeft className="h-4 w-4" /> Atrás
                    </Button>
                ) : <span />}
                {step === 'content' && (
                    <Button onClick={() => setStep('confirm')} disabled={missing.length > 0}>
                        Revisar envío
                    </Button>
                )}
                {step === 'confirm' && list && (
                    <Button onClick={send} disabled={isPending} className="min-w-[160px]">
                        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
                        Enviar a {list.count.toLocaleString('es-CO')}
                    </Button>
                )}
            </DialogFooter>
        </>
    );
}

/** Vista previa con forma de mensaje de WhatsApp, con un nombre de ejemplo. */
function Preview({ template, values }: { template: TemplateDef; values: Record<string, string> }) {
    const text = renderTemplateText(template, values, SAMPLE_NAME);
    const mediaUrl = values['h:media'];
    return (
        <div className="self-start rounded-[20px] bg-[#EFEAE2] p-3" aria-label="Vista previa">
            <p className="mb-2 text-center text-[11px] text-[#667781]">Vista previa</p>
            <div className="rounded-xl rounded-tl-sm bg-white p-2 text-[13px] leading-snug text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                {text.mediaFormat && (
                    <div className="mb-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-[#F0F2F5] text-[#8696A0]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {text.mediaFormat === 'IMAGE' && mediaUrl?.startsWith('https://') ? <img src={mediaUrl} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6" />}
                    </div>
                )}
                {text.header && <p className="mb-1 font-semibold">{text.header}</p>}
                <p className="whitespace-pre-wrap break-words">{text.body}</p>
                {text.footer && <p className="mt-1 text-[11px] text-[#667781]">{text.footer}</p>}
            </div>
            {text.buttons.map((b, i) => (
                <div key={i} className="mt-1 flex items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-[13px] font-medium text-[#0B84C1]">
                    {b.type === 'URL' && <ExternalLink className="h-3.5 w-3.5" />}
                    {b.text}
                </div>
            ))}
        </div>
    );
}
