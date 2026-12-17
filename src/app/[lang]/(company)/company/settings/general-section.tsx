'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { CARD, CARD_HOVER } from '@/lib/ui-surface';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Building2, Users, Clock } from 'lucide-react';
import { AssignmentForm, STRATEGY_OPTIONS } from './assignment-form';
import { UnattendedThresholdForm } from './unattended-threshold-form';
import { useDictionary } from '@/lib/i18n-context';

type GeneralItem = {
    id: string;
    name: string;
    description: string;
    icon: import('lucide-react').LucideIcon;
    color: string;
    badge: string;
    badgeVariant: 'default' | 'secondary' | 'outline';
    status: 'active' | 'coming_soon';
};

type GeneralSectionProps = {
    companyName: string;
    userEmail: string;
    assignmentStrategy: string;
    specificAgentId: string | null;
    excludedAgentIds: string[];
    agents: { id: string; name: string | null; email: string; role: string }[];
    unattendedThresholdMinutes: number;
};

export function GeneralSection({
    companyName,
    userEmail,
    assignmentStrategy,
    specificAgentId,
    excludedAgentIds,
    agents,
    unattendedThresholdMinutes,
}: GeneralSectionProps) {
    const [activeItem, setActiveItem] = useState<string | null>(null);
    const dict = useDictionary();
    const t = dict.settingsUI?.general || {};
    const ui = dict.ui || {};

    const items: GeneralItem[] = [
        {
            id: 'profile',
            name: 'Perfil de la empresa',
            description: t.companyProfileDesc || 'Información básica de tu empresa como nombre y correo.',
            icon: Building2,
            color: 'bg-[#EFF2C4] text-[#5C6106] border-[#E2E79A]',
            badge: companyName || (dict.dashboard?.common?.noName || 'Sin nombre'),
            badgeVariant: 'default',
            status: 'active',
        },
        {
            id: 'assignment',
            name: 'Asignación de asesores',
            description: 'Cómo se reparten entre los asesores las conversaciones que la IA pasa a una persona.',
            icon: Users,
            color: 'bg-[#EFF2C4] text-[#5C6106] border-[#E2E79A]',
            badge: STRATEGY_OPTIONS.find((o) => o.value === assignmentStrategy)?.label ?? 'Menor carga',
            badgeVariant: 'default',
            status: 'active',
        },
        {
            id: 'unattended',
            name: 'Conversaciones desatendidas',
            description: 'Cuántos minutos puede esperar un cliente sin respuesta antes de que la conversación cuente como desatendida.',
            icon: Clock,
            color: 'bg-[#EFF2C4] text-[#5C6106] border-[#E2E79A]',
            badge: `${unattendedThresholdMinutes} min`,
            badgeVariant: 'default',
            status: 'active',
        },
    ];

    if (activeItem === 'profile') {
        return (
            <div className="max-w-3xl space-y-5">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveItem(null)}
                    className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    {t.backToGeneral || 'Volver a general'}
                </Button>
                <Card>
                    <CardContent className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">{t.companyNameLabel || 'Nombre de Empresa'}</label>
                                <input
                                    className="flex h-11 w-full rounded-xl border border-[#DFE0DA] bg-[#F6F6F3] px-3.5 py-1 text-sm text-muted-foreground"
                                    defaultValue={companyName}
                                    disabled
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">{ui.email || 'Email'}</label>
                                <input
                                    className="flex h-11 w-full rounded-xl border border-[#DFE0DA] bg-[#F6F6F3] px-3.5 py-1 text-sm text-muted-foreground"
                                    defaultValue={userEmail}
                                    disabled
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    if (activeItem === 'assignment') {
        return (
            <div className="max-w-3xl space-y-5">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveItem(null)}
                    className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    {t.backToGeneral || 'Volver a general'}
                </Button>
                <AssignmentForm
                    currentStrategy={assignmentStrategy as any}
                    currentAgentId={specificAgentId}
                    currentExcludedIds={excludedAgentIds}
                    agents={agents}
                />
            </div>
        );
    }

    if (activeItem === 'unattended') {
        return (
            <div className="max-w-3xl space-y-5">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveItem(null)}
                    className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    {t.backToGeneral || 'Volver a general'}
                </Button>
                <UnattendedThresholdForm current={unattendedThresholdMinutes} />
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
                {t.title || 'Configuración general de tu empresa.'}
            </p>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {items.map((item, i) => (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => item.status === 'active' && setActiveItem(item.id)}
                        className={`${CARD} ${CARD_HOVER} group flex flex-col p-7 text-left outline-none focus-visible:ring-4 focus-visible:ring-primary/20`}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-[20px] ${i % 2 ? 'bg-[#EFEFEF] text-[#6A6969]' : 'bg-[#F7F8E6] text-primary'}`}>
                                <item.icon className="h-6 w-6" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                            </span>
                            <span className="max-w-[55%] truncate rounded-full bg-[#F2F2EF] px-3 py-1 text-xs font-medium text-foreground">{item.badge}</span>
                        </div>
                        <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-primary">{item.name}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                        <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-medium text-primary">
                            {ui.configure || 'Configurar'}
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
