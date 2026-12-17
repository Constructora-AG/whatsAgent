import { CircleAlert, SearchX } from 'lucide-react';

/** Pantalla de estado (error o página no encontrada) con la misma tarjeta del resto del panel. */
export function StatusScreen({
    kind,
    title,
    description,
    detail,
    children,
    fullScreen = false,
}: {
    kind: 'error' | 'not-found';
    title: string;
    description: string;
    detail?: string;
    children?: React.ReactNode;
    fullScreen?: boolean;
}) {
    const Icon = kind === 'error' ? CircleAlert : SearchX;
    return (
        <div className={`flex flex-1 items-center justify-center p-6 ${fullScreen ? 'min-h-screen bg-[#F6F6F3]' : 'min-h-[60vh]'}`}>
            <div className="w-full max-w-md rounded-[28px] bg-white p-10 text-center shadow-[0_2px_2px_rgba(28,31,29,0.04)]">
                <span
                    className={`mx-auto flex h-16 w-16 items-center justify-center rounded-[24px] ${
                        kind === 'error' ? 'bg-[#FEF3C7] text-[#B45309]' : 'bg-[#F7F8E6] text-primary'
                    }`}
                >
                    <Icon className="h-7 w-7" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                </span>
                {kind === 'not-found' && <p className="mt-6 text-sm font-semibold tabular-nums text-primary">404</p>}
                <h1 className={`${kind === 'not-found' ? 'mt-1' : 'mt-6'} text-xl font-bold tracking-[-0.01em] text-foreground`}>{title}</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
                {detail && <p className="mt-4 break-all rounded-2xl bg-[#F6F6F3] px-4 py-3 font-mono text-xs text-muted-foreground">{detail}</p>}
                {children && <div className="mt-7 flex justify-center gap-2">{children}</div>}
            </div>
        </div>
    );
}

export const STATUS_PRIMARY =
    'inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-white transition-colors hover:bg-[#5C6106]';
export const STATUS_SECONDARY =
    'inline-flex h-11 items-center justify-center rounded-full border border-[#DFE0DA] bg-white px-6 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary';
