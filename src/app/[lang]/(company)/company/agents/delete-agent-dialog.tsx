'use client';

import { useState, useTransition } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { deleteAgent } from './actions';

interface DeleteAgentDialogProps {
    agentId: string;
    agentName: string | null;
}

export function DeleteAgentDialog({ agentId, agentName }: DeleteAgentDialogProps) {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    function handleDelete() {
        setError(null);
        startTransition(async () => {
            const result = await deleteAgent(agentId);
            if (result.startsWith('Error')) {
                setError(result.replace(/^Error:\s*/, ''));
                return;
            }
            setOpen(false);
        });
    }

    return (
        <AlertDialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setError(null); }}>
            <AlertDialogTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Eliminar a ${agentName || 'este asesor'}`}
                    className="h-9 w-9 rounded-full text-muted-foreground hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                >
                    <Trash2 className="h-4 w-4" />
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar a {agentName || 'este asesor'}?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Pierde el acceso de inmediato y sus conversaciones abiertas quedan sin asignar. No se puede deshacer. Si solo quieres pausarlo, apaga «Puede atender» en su tarjeta.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {error && <p role="alert" className="rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">{error}</p>}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
                    <Button variant="destructive" onClick={handleDelete} disabled={isPending}>
                        {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                        Eliminar asesor
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
