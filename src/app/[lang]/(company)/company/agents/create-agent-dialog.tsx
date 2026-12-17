'use client';

import { useActionState, useState } from 'react';
import { AlertCircle, Check, Headset, KeyRound, Loader2, Plus, ShieldCheck, type LucideIcon } from 'lucide-react';
import { createAgent } from './actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type NewRole = 'AGENT' | 'SUPERVISOR' | 'COMPANY_ADMIN';

const ROLES: { value: NewRole; label: string; description: string; icon: LucideIcon }[] = [
    { value: 'AGENT', label: 'Asesor', description: 'Atiende las conversaciones que le asignan.', icon: Headset },
    { value: 'SUPERVISOR', label: 'Supervisor', description: 'Ve todas las conversaciones y las reparte.', icon: ShieldCheck },
    { value: 'COMPANY_ADMIN', label: 'Admin', description: 'Acceso total: ajustes, difusiones y equipo.', icon: KeyRound },
];

export function CreateAgentDialog({ allowRoleSelection = true }: { allowRoleSelection?: boolean }) {
    const [open, setOpen] = useState(false);
    const [role, setRole] = useState<NewRole>('AGENT');
    const [state, action, isPending] = useActionState(async (prev: string | undefined, formData: FormData) => {
        const result = await createAgent(prev, formData);
        if (result.startsWith('Success')) {
            setOpen(false);
            setRole('AGENT');
        }
        return result;
    }, undefined);

    const error = state?.startsWith('Error') ? state.replace(/^Error:\s*/, '') : null;

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className="h-10 px-5">
                    <Plus className="h-4 w-4" />
                    Invitar asesor
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[540px]">
                <DialogHeader>
                    <DialogTitle>Invitar a un asesor</DialogTitle>
                    <DialogDescription>
                        Crea la cuenta de quien atiende cuando la IA pasa una conversación a una persona. Compártele el correo y la contraseña para que entre.
                    </DialogDescription>
                </DialogHeader>
                <form action={action} className="space-y-4 pt-2">
                    <div className="space-y-2">
                        <Label htmlFor="name">Nombre</Label>
                        <Input id="name" name="name" autoComplete="off" placeholder="Nombre y apellido" required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="email">Correo</Label>
                        <Input id="email" name="email" type="email" autoComplete="off" placeholder="nombre@agconstructora.com" required />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="password">Contraseña</Label>
                        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
                        <p className="text-xs text-muted-foreground">Mínimo 8 caracteres. La persona puede cambiarla desde su perfil.</p>
                    </div>

                    {allowRoleSelection ? (
                        <fieldset className="space-y-2">
                            <legend className="mb-2 text-sm font-medium text-foreground">Rol</legend>
                            <div className="grid gap-2 sm:grid-cols-3">
                                {ROLES.map((r) => {
                                    const selected = role === r.value;
                                    return (
                                        <label
                                            key={r.value}
                                            className={cn(
                                                'relative flex cursor-pointer flex-col gap-2 rounded-[18px] border p-3.5 transition-colors',
                                                'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/15',
                                                selected ? 'border-primary bg-[#FAFBEF]' : 'border-[#E6E7E1] hover:border-[#C8CAC2]',
                                            )}
                                        >
                                            <input
                                                type="radio"
                                                name="role"
                                                value={r.value}
                                                checked={selected}
                                                onChange={() => setRole(r.value)}
                                                className="sr-only"
                                            />
                                            <span
                                                className={cn(
                                                    'flex h-8 w-8 items-center justify-center rounded-xl',
                                                    selected ? 'bg-primary text-white' : 'bg-[#F7F8E6] text-primary',
                                                )}
                                            >
                                                <r.icon className="h-4 w-4" strokeWidth={1.8} />
                                            </span>
                                            <span>
                                                <span className="block text-sm font-semibold text-foreground">{r.label}</span>
                                                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{r.description}</span>
                                            </span>
                                            {selected && (
                                                <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                                                    <Check className="h-3 w-3" strokeWidth={3} />
                                                </span>
                                            )}
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ) : (
                        <input type="hidden" name="role" value="AGENT" />
                    )}

                    {error && (
                        <p role="alert" className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            {error}
                        </p>
                    )}

                    <DialogFooter className="pt-2">
                        <Button type="submit" disabled={isPending} className="min-w-[140px]">
                            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                            Crear cuenta
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
