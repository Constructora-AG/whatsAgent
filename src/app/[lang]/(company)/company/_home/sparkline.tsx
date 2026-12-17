/** Mini gráfica de las tarjetas de resumen: curva suave o cápsulas (pocos puntos). */

function smoothPath(points: [number, number][]): string {
    if (points.length === 0) return '';
    if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
    let d = `M${points[0][0]},${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] ?? points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] ?? p2;
        const c1x = p1[0] + (p2[0] - p0[0]) / 6;
        const c1y = p1[1] + (p2[1] - p0[1]) / 6;
        const c2x = p2[0] - (p3[0] - p1[0]) / 6;
        const c2y = p2[1] - (p3[1] - p1[1]) / 6;
        d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
    }
    return d;
}

export function Sparkline({ values, variant = 'line', label }: { values: number[]; variant?: 'line' | 'bars'; label: string }) {
    const W = 120;
    const H = 44;
    const max = Math.max(1, ...values);
    // Escala desde un poco bajo el mínimo para que la forma se lea aunque los valores sean parecidos.
    const min = values.length ? Math.max(0, Math.min(...values) - (max - Math.min(...values)) * 0.35 - 0.5) : 0;
    const norm = (v: number) => (max === min ? 0.5 : (v - min) / (max - min));

    if (variant === 'bars' && values.length <= 10) {
        const n = values.length;
        const bw = 7;
        const gap = (W - n * bw) / Math.max(1, n - 1);
        return (
            <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full max-w-[132px]" role="img" aria-label={label}>
                {values.map((v, i) => {
                    const h = Math.max(bw, norm(v) * (H - 2));
                    return (
                        <rect
                            key={i}
                            x={i * (bw + gap) + 0.8}
                            y={H - h - 0.8}
                            width={bw - 1.6}
                            height={h}
                            rx={(bw - 1.6) / 2}
                            fill={i === n - 1 ? 'currentColor' : 'white'}
                            fillOpacity={i === n - 1 ? 0.18 : 1}
                            stroke="currentColor"
                            strokeWidth={1.6}
                        />
                    );
                })}
            </svg>
        );
    }

    const pad = 3;
    const pts: [number, number][] = values.map((v, i) => [
        pad + (i * (W - pad * 2)) / Math.max(1, values.length - 1),
        H - pad - norm(v) * (H - pad * 2),
    ]);
    const last = pts[pts.length - 1];
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full max-w-[132px] overflow-visible" role="img" aria-label={label}>
            <path d={smoothPath(pts)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
            {last && <circle cx={last[0]} cy={last[1]} r={3} fill="white" stroke="currentColor" strokeWidth={1.8} />}
        </svg>
    );
}
