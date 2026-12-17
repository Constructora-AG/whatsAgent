'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertCircle, Check, ClipboardList, Loader2, Search, UsersRound } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { normalizePhone } from '@/lib/template-params';
import { saveContactList } from './actions';

export type PickerContact = { id: string; name: string | null; phone: string; tagIds: string[] };
export type PickerTag = { id: string; name: string; color: string };

const VISIBLE = 150;

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function displayName(c: PickerContact) {
    return c.name && c.name !== c.phone ? c.name : null;
}

export function ListDialog({
    open,
    onOpenChange,
    contacts,
    tags,
    initial,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    contacts: PickerContact[];
    tags: PickerTag[];
    /** Para editar: la lista y sus integrantes actuales. */
    initial?: { id: string; name: string; memberIds: string[] } | null;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-[600px]">
                {/* El contenido se monta al abrir: el formulario empieza limpio o con la lista a editar. */}
                {open && <ListForm contacts={contacts} tags={tags} initial={initial} onDone={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}

function ListForm({
    contacts,
    tags,
    initial,
    onDone,
}: {
    contacts: PickerContact[];
    tags: PickerTag[];
    initial?: { id: string; name: string; memberIds: string[] } | null;
    onDone: () => void;
}) {
    const router = useRouter();
    const [name, setName] = useState(initial?.name ?? '');
    const [mode, setMode] = useState<'pick' | 'paste'>('pick');
    const [selected, setSelected] = useState<Set<string>>(() => new Set(initial?.memberIds ?? []));
    const [query, setQuery] = useState('');
    const [tagId, setTagId] = useState<string | null>(null);
    const [pasted, setPasted] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const filtered = useMemo(() => {
        const q = normalize(query.trim());
        const digits = q.replace(/\D/g, '');
        return contacts.filter((c) => {
            if (tagId && !c.tagIds.includes(tagId)) return false;
            if (!q) return true;
            return normalize(c.name || '').includes(q) || (digits.length >= 3 && c.phone.includes(digits));
        });
    }, [contacts, query, tagId]);

    const pastedLines = pasted.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
    const pastedValid = [...new Set(pastedLines.map(normalizePhone).filter((p): p is string => !!p))];
    const pastedInvalid = pastedLines.filter((l) => !normalizePhone(l));

    // Total sin contar dos veces un número pegado que ya está elegido.
    const selectedPhones = new Set(contacts.filter((c) => selected.has(c.id)).map((c) => c.phone));
    const total = selected.size + pastedValid.filter((p) => !selectedPhones.has(p)).length;

    const allFilteredSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));

    function toggle(id: string) {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    function toggleFiltered() {
        setSelected((prev) => {
            const next = new Set(prev);
            if (allFilteredSelected) filtered.forEach((c) => next.delete(c.id));
            else filtered.forEach((c) => next.add(c.id));
            return next;
        });
    }

    function save() {
        setError(null);
        startTransition(async () => {
            const result = await saveContactList({
                id: initial?.id,
                name,
                contactIds: [...selected],
                phones: pastedValid,
            });
            if (!result.success) {
                setError(result.error);
                return;
            }
            toast.success(initial ? 'Lista actualizada.' : `Lista creada con ${result.total} ${result.total === 1 ? 'persona' : 'personas'}.`);
            onDone();
            router.refresh();
        });
    }

    return (
        <>
            <DialogHeader className="space-y-1.5 px-6 pb-4 pt-6">
                <DialogTitle>{initial ? 'Editar lista' : 'Nueva lista'}</DialogTitle>
                <DialogDescription>
                    Reúne a las personas que van a recibir una difusión. Elige clientes que ya te escribieron o pega números.
                </DialogDescription>
            </DialogHeader>

            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6">
                <div className="space-y-2">
                    <Label htmlFor="list-name">Nombre</Label>
                    <Input
                        id="list-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej.: Clientes que compraron salas"
                        autoComplete="off"
                    />
                </div>

                <div role="tablist" aria-label="Cómo agregar personas" className="flex gap-1 rounded-full bg-[#F2F2EF] p-1">
                    {([
                        { value: 'pick', label: 'Elegir clientes', icon: UsersRound },
                        { value: 'paste', label: 'Pegar números', icon: ClipboardList },
                    ] as const).map((m) => (
                        <button
                            key={m.value}
                            type="button"
                            role="tab"
                            aria-selected={mode === m.value}
                            onClick={() => setMode(m.value)}
                            className={cn(
                                'flex h-9 flex-1 items-center justify-center gap-2 rounded-full text-sm font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-primary/15',
                                mode === m.value ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(28,31,29,0.08)]' : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <m.icon className="h-4 w-4" />
                            {m.label}
                        </button>
                    ))}
                </div>

                {mode === 'pick' ? (
                    <div className="flex min-h-0 flex-1 flex-col gap-3">
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Buscar por nombre o teléfono"
                                aria-label="Buscar clientes"
                                className="pl-10"
                            />
                        </div>

                        {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5" aria-label="Filtrar por etiqueta">
                                {[{ id: null, name: 'Todos', color: '' }, ...tags].map((tag) => {
                                    const active = tagId === tag.id;
                                    return (
                                        <button
                                            key={tag.id ?? 'all'}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setTagId(tag.id)}
                                            className={cn(
                                                'flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-primary/15',
                                                active ? 'bg-primary text-white' : 'bg-[#F2F2EF] text-foreground hover:bg-[#E8E9E3]',
                                            )}
                                        >
                                            {tag.color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />}
                                            {tag.name}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span className="tabular-nums">
                                {filtered.length.toLocaleString('es-CO')} {filtered.length === 1 ? 'cliente' : 'clientes'}
                            </span>
                            {filtered.length > 0 && (
                                <button type="button" onClick={toggleFiltered} className="font-medium text-primary hover:underline">
                                    {allFilteredSelected
                                        ? 'Quitar estos'
                                        : `Agregar ${query || tagId ? 'estos' : 'todos'} (${filtered.length.toLocaleString('es-CO')})`}
                                </button>
                            )}
                        </div>

                        <div className="min-h-[180px] flex-1 overflow-y-auto rounded-2xl border border-[#E6E7E1]">
                            {filtered.length === 0 ? (
                                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                                    {contacts.length === 0 ? 'Todavía no hay clientes. Pega números para armar la lista.' : 'Nadie coincide con la búsqueda.'}
                                </p>
                            ) : (
                                <ul className="divide-y divide-[#EFEFEB]">
                                    {filtered.slice(0, VISIBLE).map((c) => {
                                        const checked = selected.has(c.id);
                                        const label = displayName(c);
                                        return (
                                            <li key={c.id}>
                                                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-[#F6F6F3]">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() => toggle(c.id)}
                                                        className="peer sr-only"
                                                    />
                                                    <span
                                                        aria-hidden
                                                        className={cn(
                                                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-primary/15',
                                                            checked ? 'border-primary bg-primary text-white' : 'border-[#C8CAC2] bg-white',
                                                        )}
                                                    >
                                                        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium text-foreground">{label ?? `+${c.phone}`}</span>
                                                        {label && <span className="block text-xs tabular-nums text-muted-foreground">+{c.phone}</span>}
                                                    </span>
                                                </label>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            {filtered.length > VISIBLE && (
                                <p className="border-t border-[#EFEFEB] px-4 py-3 text-center text-xs text-muted-foreground">
                                    Se muestran {VISIBLE} de {filtered.length.toLocaleString('es-CO')}. Busca para encontrar a alguien en particular; «Agregar» incluye a todos.
                                </p>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2 pb-1">
                        <Label htmlFor="list-phones">Números de WhatsApp</Label>
                        <Textarea
                            id="list-phones"
                            value={pasted}
                            onChange={(e) => setPasted(e.target.value)}
                            placeholder={'3001234567\n+57 310 555 0000\n573205551234'}
                            className="min-h-[200px] font-mono text-sm"
                        />
                        <p className="text-xs text-muted-foreground">
                            Uno por línea o separados por comas. Los celulares de 10 dígitos se toman como de Colombia; para otros países incluye el indicativo.
                        </p>
                        {pastedLines.length > 0 && (
                            <p className="text-xs">
                                <span className="font-medium text-[#15803D]">{pastedValid.length} válidos</span>
                                {pastedInvalid.length > 0 && (
                                    <span className="text-[#B45309]"> · {pastedInvalid.length} no se reconocen ({pastedInvalid.slice(0, 3).join(', ')}{pastedInvalid.length > 3 ? '…' : ''})</span>
                                )}
                            </p>
                        )}
                    </div>
                )}

                {error && (
                    <p role="alert" className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        {error}
                    </p>
                )}
            </div>

            <DialogFooter className="mt-4 flex-row items-center justify-between gap-3 border-t border-[#EFEFEB] px-6 py-4 sm:justify-between">
                <span className="text-sm text-muted-foreground">
                    <span className="font-semibold tabular-nums text-foreground">{total.toLocaleString('es-CO')}</span>{' '}
                    {total === 1 ? 'persona' : 'personas'} en la lista
                </span>
                <Button onClick={save} disabled={isPending || !name.trim() || total === 0} className="min-w-[140px]">
                    {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {initial ? 'Guardar lista' : 'Crear lista'}
                </Button>
            </DialogFooter>
        </>
    );
}
