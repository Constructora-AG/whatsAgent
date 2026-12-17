'use client';

import { useState, useTransition } from 'react';
import { setUserRole } from './actions';
import { Role } from '@prisma/client';
import { ChevronDown, Loader2 } from 'lucide-react';

interface RoleToggleProps {
    userId: string;
    currentRole: Role;
}

export function RoleToggle({ userId, currentRole }: RoleToggleProps) {
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);

    function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
        const value = e.target.value;
        const next = value === Role.COMPANY_ADMIN ? Role.COMPANY_ADMIN
            : value === Role.SUPERVISOR ? Role.SUPERVISOR
            : Role.AGENT;
        if (next === currentRole) return;
        setError(null);
        startTransition(async () => {
            try {
                await setUserRole(userId, next);
            } catch {
                setError('No se pudo cambiar el rol. Recarga la página e inténtalo de nuevo.');
            }
        });
    }

    const baseClass = currentRole === 'AGENT'
        ? 'bg-[#F7F8E6] text-[#5C6106]'
        : 'bg-[#EFEFEF] text-[#6A6969]';

    return (
        <div className="flex shrink-0 items-center gap-2">
            <div className={`relative ${currentRole === 'AGENT' ? 'text-[#5C6106]' : 'text-[#6A6969]'}`}>
                <select
                    value={currentRole}
                    onChange={onChange}
                    disabled={isPending}
                    aria-label="Cambiar rol"
                    title="Cambiar rol"
                    className={`appearance-none rounded-full border-0 py-1 pl-3 pr-7 text-xs font-medium cursor-pointer outline-none transition-shadow hover:ring-2 hover:ring-primary/15 focus-visible:ring-4 focus-visible:ring-primary/20 disabled:opacity-50 ${baseClass}`}
                >
                    <option value="AGENT">Asesor</option>
                    <option value="SUPERVISOR">Supervisor</option>
                    <option value="COMPANY_ADMIN">Admin</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-70" aria-hidden="true" />
            </div>
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5E625B]" />}
            {error && <span role="alert" className="text-xs text-destructive" title={error}>No se guardó</span>}
        </div>
    );
}
