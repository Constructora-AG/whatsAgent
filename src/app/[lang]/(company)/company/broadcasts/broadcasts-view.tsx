'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Loader2,
    Megaphone,
    Pencil,
    Plus,
    Send,
    Trash2,
    UsersRound,
    XCircle,
} from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CARD } from '@/lib/ui-surface';
import { cn } from '@/lib/utils';
import { prettyTemplateName } from '@/lib/template-params';
import { deleteContactList, getFailedRecipients, getListMemberIds } from './actions';
import { ListDialog, type PickerContact, type PickerTag } from './list-dialog';
import { SendBroadcastDialog } from './send-broadcast-dialog';

type List = { id: string; name: string; createdAt: Date; _count: { contacts: number; broadcasts: number } };
type Broadcast = {
    id: string;
    templateName: string;
    templateBody: string | null;
    status: string;
    totalContacts: number;
    sentCount: number;
    failedCount: number;
    createdAt: Date;
    contactList: { name: string };
    createdBy: { name: string | null };
};

const STATUS: Record<string, { label: string; icon: typeof Clock; tone: string }> = {
    PENDING: { label: 'En cola', icon: Clock, tone: 'bg-[#F2F2EF] text-muted-foreground' },
    IN_PROGRESS: { label: 'Enviando', icon: Loader2, tone: 'bg-[#F7F8E6] text-primary' },
    COMPLETED: { label: 'Enviada', icon: CheckCircle2, tone: 'bg-[#ECFDF3] text-[#15803D]' },
    FAILED: { label: 'Falló', icon: XCircle, tone: 'bg-[#FEF2F2] text-[#B91C1C]' },
    CANCELLED: { label: 'Cancelada', icon: AlertCircle, tone: 'bg-[#F2F2EF] text-muted-foreground' },
};

const isActive = (status: string) => status === 'PENDING' || status === 'IN_PROGRESS';

function formatDate(value: Date) {
    return new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).replace('.', '');
}

/**
 * Mientras haya una difusión en curso, la página pide tandas al servidor y se
 * refresca para mostrar el avance. Si se cierra la página, el cron sigue.
 */
function useBroadcastRunner(broadcasts: Broadcast[], startedId: string | null) {
    const router = useRouter();
    const running = useRef(new Set<string>());
    const activeIds = broadcasts.filter((b) => isActive(b.status)).map((b) => b.id);
    if (startedId && !activeIds.includes(startedId)) activeIds.push(startedId);
    const key = activeIds.join(',');

    useEffect(() => {
        if (!key) return;
        const ids = key.split(',');
        for (const id of ids) {
            if (running.current.has(id)) continue;
            running.current.add(id);
            (async () => {
                try {
                    for (let round = 0; round < 50; round++) {
                        const res = await fetch(`/api/broadcast/${id}`, { method: 'POST' });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                            toast.error(data.error || 'La difusión se detuvo. Se reintenta sola en un minuto.');
                            break;
                        }
                        if (!data.remaining) {
                            toast.success(`Difusión enviada: ${data.sentCount} entregadas a WhatsApp${data.failedCount ? `, ${data.failedCount} fallaron` : ''}.`);
                            break;
                        }
                    }
                } finally {
                    running.current.delete(id);
                    router.refresh();
                }
            })();
        }
        const timer = setInterval(() => router.refresh(), 3000);
        return () => clearInterval(timer);
    }, [key, router]);
}

export function BroadcastsView({
    tab,
    lists,
    broadcasts,
    contacts,
    tags,
    hasWhatsApp,
}: {
    tab: 'sent' | 'lists';
    lists: List[];
    broadcasts: Broadcast[];
    contacts: PickerContact[];
    tags: PickerTag[];
    hasWhatsApp: boolean;
}) {
    const { lang } = useParams<{ lang: string }>();
    const router = useRouter();
    const [listDialog, setListDialog] = useState<{ open: boolean; initial: { id: string; name: string; memberIds: string[] } | null }>({ open: false, initial: null });
    const [sendOpen, setSendOpen] = useState(false);
    const [sendListId, setSendListId] = useState<string | null>(null);
    const [startedId, setStartedId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<List | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [failedFor, setFailedFor] = useState<Broadcast | null>(null);
    const [isPending, startTransition] = useTransition();

    useBroadcastRunner(broadcasts, startedId);

    const base = `/${lang}/company/broadcasts`;
    const sendLists = lists.filter((l) => l._count.contacts > 0).map((l) => ({ id: l.id, name: l.name, count: l._count.contacts }));

    function openSend(listId?: string) {
        setSendListId(listId ?? null);
        setSendOpen(true);
    }

    function openEdit(list: List) {
        startTransition(async () => {
            const memberIds = await getListMemberIds(list.id);
            setListDialog({ open: true, initial: { id: list.id, name: list.name, memberIds } });
        });
    }

    function confirmDelete() {
        if (!deleting) return;
        setDeleteError(null);
        startTransition(async () => {
            const result = await deleteContactList(deleting.id);
            if (!result.success) {
                setDeleteError(result.error);
                return;
            }
            setDeleting(null);
            toast.success('Lista eliminada.');
            router.refresh();
        });
    }

    const primaryAction =
        tab === 'lists' || sendLists.length === 0 ? (
            <Button className="h-10 px-5" onClick={() => setListDialog({ open: true, initial: null })}>
                <Plus className="h-4 w-4" /> Nueva lista
            </Button>
        ) : (
            <Button className="h-10 px-5" onClick={() => openSend()} disabled={!hasWhatsApp}>
                <Megaphone className="h-4 w-4" /> Nueva difusión
            </Button>
        );

    return (
        <div className="space-y-6 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">Difusiones</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Envía una plantilla aprobada de WhatsApp a una lista de clientes.</p>
                </div>
                {primaryAction}
            </div>

            {!hasWhatsApp && (
                <p className="flex items-start gap-2 rounded-2xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#B45309]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    Conecta un número de WhatsApp en Configuración → WhatsApp para poder enviar.
                </p>
            )}

            <nav className="flex gap-1 rounded-full bg-white p-1 shadow-[0_2px_2px_rgba(28,31,29,0.04)] sm:w-fit lg:hidden" aria-label="Secciones">
                {([['sent', 'Envíos'], ['lists', 'Listas']] as const).map(([key, label]) => (
                    <Link
                        key={key}
                        href={key === 'sent' ? base : `${base}?tab=lists`}
                        aria-current={tab === key ? 'page' : undefined}
                        className={cn(
                            'flex h-9 flex-1 items-center justify-center rounded-full px-5 text-sm font-medium transition-colors',
                            tab === key ? 'bg-[#F7F8E6] text-primary' : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {label}
                    </Link>
                ))}
            </nav>

            {tab === 'sent' ? (
                broadcasts.length === 0 ? (
                    <EmptyState
                        icon={Megaphone}
                        title="Todavía no has enviado difusiones"
                        text={sendLists.length === 0
                            ? 'Primero arma una lista con las personas que la van a recibir.'
                            : 'Elige una lista y una plantilla aprobada para enviar tu primera difusión.'}
                        action={sendLists.length === 0
                            ? <Button onClick={() => setListDialog({ open: true, initial: null })}><Plus className="h-4 w-4" /> Crear una lista</Button>
                            : <Button onClick={() => openSend()} disabled={!hasWhatsApp}><Megaphone className="h-4 w-4" /> Nueva difusión</Button>}
                    />
                ) : (
                    <ul className={`${CARD} divide-y divide-[#EFEFEB] overflow-hidden`}>
                        {broadcasts.map((b) => {
                            const status = STATUS[b.status] ?? STATUS.PENDING;
                            const done = b.sentCount + b.failedCount;
                            const pct = b.totalContacts ? Math.round((done / b.totalContacts) * 100) : 0;
                            return (
                                <li key={b.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="truncate text-sm font-semibold text-foreground">{prettyTemplateName(b.templateName)}</span>
                                            <span className={cn('inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-medium', status.tone)}>
                                                <status.icon className={cn('h-3.5 w-3.5', b.status === 'IN_PROGRESS' && 'animate-spin')} />
                                                {status.label}
                                            </span>
                                        </div>
                                        <p className="mt-1 truncate text-xs text-muted-foreground">
                                            {b.contactList.name} · {formatDate(b.createdAt)}{b.createdBy?.name ? ` · ${b.createdBy.name}` : ''}
                                        </p>
                                        {b.templateBody && <p className="mt-1.5 line-clamp-1 text-sm text-muted-foreground">{b.templateBody.split('{{nombre}}').join('…')}</p>}
                                    </div>
                                    <div className="w-full shrink-0 sm:w-56">
                                        <div className="flex items-baseline justify-between text-xs">
                                            <span className="tabular-nums text-foreground">
                                                <span className="font-semibold">{b.sentCount.toLocaleString('es-CO')}</span>
                                                <span className="text-muted-foreground"> de {b.totalContacts.toLocaleString('es-CO')} enviadas</span>
                                            </span>
                                            {b.failedCount > 0 && (
                                                <button type="button" onClick={() => setFailedFor(b)} className="font-medium tabular-nums text-[#B91C1C] hover:underline">
                                                    {b.failedCount} fallaron
                                                </button>
                                            )}
                                        </div>
                                        <div
                                            className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[#EFEFEB]"
                                            role="progressbar"
                                            aria-valuenow={pct}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                            aria-label="Avance del envío"
                                        >
                                            <div className="bg-primary transition-[width] duration-500" style={{ width: `${b.totalContacts ? (b.sentCount / b.totalContacts) * 100 : 0}%` }} />
                                            <div className="bg-[#F87171] transition-[width] duration-500" style={{ width: `${b.totalContacts ? (b.failedCount / b.totalContacts) * 100 : 0}%` }} />
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )
            ) : lists.length === 0 ? (
                <EmptyState
                    icon={UsersRound}
                    title="Aún no hay listas"
                    text="Una lista reúne a las personas que van a recibir una difusión: clientes que ya te escribieron o números que pegues."
                    action={<Button onClick={() => setListDialog({ open: true, initial: null })}><Plus className="h-4 w-4" /> Crear una lista</Button>}
                />
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {lists.map((l) => (
                        <li key={l.id} className={`${CARD} flex flex-col p-6`}>
                            <div className="flex items-start justify-between gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F7F8E6] text-primary">
                                    <UsersRound className="h-5 w-5" strokeWidth={1.8} />
                                </span>
                                <div className="flex gap-1">
                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full text-muted-foreground" aria-label={`Editar ${l.name}`} onClick={() => openEdit(l)} disabled={isPending}>
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-9 w-9 rounded-full text-muted-foreground hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                        aria-label={`Eliminar ${l.name}`}
                                        onClick={() => { setDeleteError(null); setDeleting(l); }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                            <h3 className="mt-4 truncate text-base font-semibold text-foreground">{l.name}</h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                                <span className="tabular-nums">{l._count.contacts.toLocaleString('es-CO')}</span> {l._count.contacts === 1 ? 'persona' : 'personas'}
                                {l._count.broadcasts > 0 && ` · usada en ${l._count.broadcasts} ${l._count.broadcasts === 1 ? 'envío' : 'envíos'}`}
                            </p>
                            <div className="mt-auto pt-5">
                                <Button variant="secondary" className="w-full" onClick={() => openSend(l.id)} disabled={!hasWhatsApp || l._count.contacts === 0}>
                                    <Send className="h-4 w-4" /> Enviar difusión
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <ListDialog
                open={listDialog.open}
                onOpenChange={(open) => setListDialog((s) => ({ ...s, open }))}
                contacts={contacts}
                tags={tags}
                initial={listDialog.initial}
            />

            <SendBroadcastDialog
                open={sendOpen}
                onOpenChange={setSendOpen}
                lists={sendLists}
                preselectedListId={sendListId}
                onStarted={(id) => {
                    setStartedId(id);
                    toast.success('Difusión en marcha. Puedes seguir trabajando; el envío continúa aunque cierres esta página.');
                    router.push(base);
                    router.refresh();
                }}
            />

            <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar la lista «{deleting?.name}»?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Se borra la lista, no los clientes: siguen en sus conversaciones. No se puede deshacer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {deleteError && <p role="alert" className="rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">{deleteError}</p>}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
                        <Button variant="destructive" onClick={confirmDelete} disabled={isPending}>
                            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                            Eliminar lista
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <FailedDialog broadcast={failedFor} onClose={() => setFailedFor(null)} />
        </div>
    );
}

function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Clock; title: string; text: string; action: React.ReactNode }) {
    return (
        <div className={`${CARD} flex flex-col items-center px-6 py-14 text-center`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7F8E6] text-primary">
                <Icon className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
            <div className="mt-5">{action}</div>
        </div>
    );
}

type Failed = Awaited<ReturnType<typeof getFailedRecipients>>;

function FailedDialog({ broadcast, onClose }: { broadcast: Broadcast | null; onClose: () => void }) {
    return (
        <Dialog open={!!broadcast} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="flex max-h-[80vh] flex-col sm:max-w-[520px]">
                <DialogHeader>
                    <DialogTitle>No llegaron a WhatsApp</DialogTitle>
                    <DialogDescription>
                        Motivo que dio WhatsApp para cada número. Los más comunes: el número no tiene WhatsApp o la persona bloqueó los mensajes de empresas.
                    </DialogDescription>
                </DialogHeader>
                {broadcast && <FailedList broadcastId={broadcast.id} />}
            </DialogContent>
        </Dialog>
    );
}

function FailedList({ broadcastId }: { broadcastId: string }) {
    const [rows, setRows] = useState<Failed | null>(null);
    useEffect(() => {
        let cancelled = false;
        getFailedRecipients(broadcastId).then((r) => { if (!cancelled) setRows(r); });
        return () => { cancelled = true; };
    }, [broadcastId]);

    if (!rows) {
        return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
    }
    return (
        <ul className="min-h-0 flex-1 divide-y divide-[#EFEFEB] overflow-y-auto rounded-2xl border border-[#E6E7E1]">
            {rows.map((r) => (
                <li key={r.id} className="px-4 py-3">
                    <p className="text-sm font-medium text-foreground">
                        {r.contact.name && r.contact.name !== r.contact.phone ? r.contact.name : `+${r.contact.phone}`}
                        {r.contact.name && r.contact.name !== r.contact.phone && <span className="ml-2 text-xs font-normal tabular-nums text-muted-foreground">+{r.contact.phone}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-[#B91C1C]">{r.errorMessage || 'Sin detalle'}</p>
                </li>
            ))}
        </ul>
    );
}
