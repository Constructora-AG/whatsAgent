import { createElement } from 'react';
import { Bot, Building2, Headset, PenLine } from 'lucide-react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/** Ícono de línea de cada plantilla de agente (se usa con relleno suave: fill="currentColor" fillOpacity≈0.12). */
export const AGENT_TYPE_ICON: Record<string, LucideIcon> = {
    SALES: Building2,
    CUSTOMER_SERVICE: Headset,
    CUSTOM: PenLine,
};

/** Ícono de la plantilla, ya con el trazo y el relleno suave de la marca. */
export function AgentTypeIcon({ type, ...props }: { type: string } & LucideProps) {
    return createElement(AGENT_TYPE_ICON[type] ?? Bot, { strokeWidth: 1.6, fill: 'currentColor', fillOpacity: 0.12, ...props });
}

/** Cuadro teñido + color del ícono según el tono de la plantilla. */
export const AGENT_TONE_CLASS: Record<string, string> = {
    blue: 'bg-[#F7F8E6] text-primary',
    sky: 'bg-[#EFEFEF] text-[#6A6969]',
    slate: 'bg-[#F2F2EF] text-[#4A4E48]',
};
