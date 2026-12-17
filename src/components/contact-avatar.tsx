import { cn } from '@/lib/utils';

// Pares fondo suave / texto, dentro de la paleta de AG Constructora (oliva, lima, grafito) más tres acentos sobrios.
const AVATAR_COLORS: [string, string][] = [
    ['#EFF2C4', '#5C6106'],
    ['#E0F2FE', '#0369A1'],
    ['#E8E9E3', '#1C1F1D'],
    ['#DCFCE7', '#15803D'],
    ['#FEF3C7', '#B45309'],
    ['#FFE4E6', '#BE123C'],
];

function getColor(seed: string): [string, string] {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
        hash = seed.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string | null | undefined, phone?: string | null): string {
    if (name && name.trim()) {
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return parts[0].substring(0, 2).toUpperCase();
    }
    if (phone) {
        return phone.substring(phone.length - 2);
    }
    return '?';
}

export interface ContactAvatarProps {
    name: string | null | undefined;
    phone?: string | null;
    imageUrl?: string | null;
    className?: string;
    fallbackClassName?: string;
}

export function ContactAvatar({
    name,
    phone,
    className,
}: ContactAvatarProps) {
    const seed = name || phone || 'unknown';
    const initials = getInitials(name, phone);
    const [bgColor, fgColor] = getColor(seed);

    return (
        <div
            className={cn('h-10 w-10 rounded-full flex items-center justify-center shrink-0', className)}
            style={{ backgroundColor: bgColor }}
        >
            <span className="font-semibold text-xs leading-none" style={{ color: fgColor }}>
                {initials}
            </span>
        </div>
    );
}
