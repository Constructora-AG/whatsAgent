'use client';

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface TrendSeries {
    key: string;
    label: string;
    color: string;
    values: number[];
    dashed?: boolean;
}

interface TrendChartProps {
    days: string[];
    series: TrendSeries[];
    locale: string;
}

function dayLabel(day: string, locale: string, short: boolean) {
    // Mediodía UTC para que la fecha no cambie de día al formatear.
    const d = new Date(`${day}T12:00:00Z`);
    return short
        ? d.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' }).replace('.', '')
        : d.toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
}

export function TrendChart({ days, series, locale }: TrendChartProps) {
    const short = days.length <= 7;
    const data = days.map((day, i) => {
        const row: Record<string, string | number> = { day, label: dayLabel(day, locale, short) };
        for (const s of series) row[s.key] = s.values[i] ?? 0;
        return row;
    });

    return (
        <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 12, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EFEFEB" />
                    <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#5E625B', fontSize: 12 }}
                        dy={10}
                        interval={short ? 0 : 'preserveStartEnd'}
                        minTickGap={18}
                    />
                    <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#5E625B', fontSize: 12 }}
                        width={44}
                    />
                    <Tooltip
                        cursor={{ stroke: '#E2E79A', strokeWidth: 1 }}
                        content={({ active, payload, label }) =>
                            active && payload?.length ? (
                                <div className="rounded-2xl bg-white px-4 py-3 text-xs shadow-[0_8px_24px_-12px_rgba(28,31,29,0.3)] ring-1 ring-[#EBECE6]">
                                    <p className="mb-1.5 font-medium text-foreground capitalize">{label}</p>
                                    {payload.map((p) => (
                                        <p key={String(p.dataKey)} className="flex items-center gap-2 text-muted-foreground">
                                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                                            {series.find((s) => s.key === p.dataKey)?.label}
                                            <span className="ml-auto pl-4 font-semibold tabular-nums text-foreground">{p.value}</span>
                                        </p>
                                    ))}
                                </div>
                            ) : null
                        }
                    />
                    {series.map((s) => (
                        <Line
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            stroke={s.color}
                            strokeWidth={2}
                            strokeDasharray={s.dashed ? '5 5' : undefined}
                            dot={false}
                            activeDot={{ r: 4.5, fill: 'white', stroke: s.color, strokeWidth: 2 }}
                            isAnimationActive={false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}
