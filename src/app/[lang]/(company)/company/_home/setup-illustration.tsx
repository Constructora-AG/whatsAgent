/** Ilustración de línea (azul de marca): un chat de WhatsApp que vende un sofá. */
export function SetupIllustration({ done }: { done: boolean }) {
    const c = '#6F7508';
    return (
        <svg viewBox="0 0 280 200" className="h-auto w-full max-w-[280px]" aria-hidden="true">
            {/* fondo */}
            <path
                d="M70 112c-6-34 18-66 52-74 30-7 46 8 72 6 30-2 52 20 50 50-2 28-24 40-30 62-7 24-38 34-66 26-22-6-30-20-52-22-22-2-22-22-26-48z"
                fill="#F7F8E6"
            />
            <circle cx="46" cy="70" r="5" fill="#EFF2C4" />
            <circle cx="238" cy="40" r="4" fill="#EFF2C4" />
            <circle cx="252" cy="150" r="6" fill="#EFF2C4" />
            <circle cx="60" cy="168" r="4" fill="#EFF2C4" />
            <circle cx="150" cy="18" r="3" fill="#EFF2C4" />

            {/* teléfono */}
            <rect x="104" y="30" width="78" height="148" rx="16" fill="white" stroke={c} strokeWidth="2.4" />
            <path d="M132 40h22" stroke={c} strokeWidth="2.4" strokeLinecap="round" />

            {/* burbuja del cliente */}
            <rect x="114" y="54" width="50" height="18" rx="9" fill="#EFF2C4" />
            <path d="M122 63h26" stroke={c} strokeWidth="2" strokeLinecap="round" opacity="0.6" />

            {/* respuesta con el edificio del proyecto */}
            <rect x="124" y="80" width="48" height="46" rx="12" fill="white" stroke={c} strokeWidth="2" />
            <path d="M136 118V93l12-6 12 6v25" fill="#EFF2C4" stroke={c} strokeWidth="2" strokeLinejoin="round" />
            <path d="M142 99h4M150 99h4M142 106h4M150 106h4" stroke={c} strokeWidth="2" strokeLinecap="round" />
            <path d="M146 118v-5h4v5" fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" />
            <path d="M132 118h32" stroke={c} strokeWidth="2" strokeLinecap="round" />

            {/* burbuja con la información del proyecto */}
            <rect x="114" y="134" width="58" height="18" rx="9" fill={c} />
            <path d="M122 143h18" stroke="white" strokeWidth="2" strokeLinecap="round" />
            <circle cx="160" cy="143" r="3" fill="white" />

            {/* casa: el techo a dos aguas del logo */}
            <g transform="translate(52 104)">
                <path d="M3 22L21 8l18 14v22H3z" fill="#EFF2C4" stroke={c} strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M16 44V32h10v12" fill="none" stroke={c} strokeWidth="2.2" strokeLinejoin="round" />
            </g>
            <path d="M96 116c-4 0-6 2-6 6" fill="none" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 4" />

            {/* insignia de estado */}
            <circle cx="206" cy="58" r="17" fill="white" stroke={c} strokeWidth="2.2" />
            {done ? (
                <path d="M198 58l6 6 10-11" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
                <path d="M206 49v10l6 4" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            )}

            {/* destellos */}
            <path d="M226 96l4-4M232 104h6M222 86v-6" stroke={c} strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </svg>
    );
}
