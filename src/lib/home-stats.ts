import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/** Zona horaria de la tienda: los días del Inicio se cuentan en hora de Colombia. */
export const STORE_TZ = 'America/Bogota';

export interface DailySeries {
    /** YYYY-MM-DD, del más antiguo al más reciente. */
    days: string[];
    values: number[];
}

type Row = { day: string; k: string; n: bigint | number };

/**
 * Cuenta por día (hora de Colombia) los últimos `days` días, hoy incluido.
 * `inner` debe devolver columnas `ts` (timestamp UTC sin zona, como lo guarda Prisma) y `k` (serie).
 */
async function daily(inner: Prisma.Sql, days: number, keys: string[]): Promise<Record<string, DailySeries>> {
    const rows = await prisma.$queryRaw<Row[]>`
        WITH d AS (
            SELECT generate_series(
                (now() AT TIME ZONE ${STORE_TZ})::date - (${days}::int - 1),
                (now() AT TIME ZONE ${STORE_TZ})::date,
                interval '1 day'
            )::date AS day
        ),
        e AS (
            SELECT ((x.ts AT TIME ZONE 'UTC') AT TIME ZONE ${STORE_TZ})::date AS day, x.k
            FROM (${inner}) x
        )
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day, e.k, count(e.k) AS n
        FROM d LEFT JOIN e ON e.day = d.day
        GROUP BY d.day, e.k
        ORDER BY d.day`;

    const allDays = [...new Set(rows.map((r) => r.day))];
    const out: Record<string, DailySeries> = {};
    for (const key of keys) {
        out[key] = {
            days: allDays,
            values: allDays.map((day) => Number(rows.find((r) => r.day === day && r.k === key)?.n ?? 0)),
        };
    }
    return out;
}

export interface HomeSeries {
    conversations: DailySeries;
    inbound: DailySeries;
    aiReplies: DailySeries;
    humanReplies: DailySeries;
}

/** Series diarias del Inicio para `days` días (hoy incluido). */
export async function homeSeries(companyId: string, days: number): Promise<HomeSeries> {
    const since = Prisma.sql`now() - (${days}::int + 1) * interval '1 day'`;

    const [conv, msgs] = await Promise.all([
        daily(
            Prisma.sql`SELECT c."createdAt" AS ts, 'conv'::text AS k FROM "Conversation" c
                WHERE c."companyId" = ${companyId} AND c."isTest" = false AND c."createdAt" >= ${since}`,
            days,
            ['conv'],
        ),
        daily(
            Prisma.sql`SELECT m."createdAt" AS ts,
                    CASE WHEN m.direction = 'INBOUND' THEN 'in'
                         WHEN m."senderId" IS NULL THEN 'ai'
                         ELSE 'human' END AS k
                FROM "Message" m JOIN "Conversation" c ON c.id = m."conversationId"
                WHERE m."companyId" = ${companyId} AND c."isTest" = false AND m."createdAt" >= ${since}`,
            days,
            ['in', 'ai', 'human'],
        ),
    ]);

    return {
        conversations: conv.conv,
        inbound: msgs.in,
        aiReplies: msgs.ai,
        humanReplies: msgs.human,
    };
}

/** Variación porcentual entre dos totales; null si no hay base para comparar. */
export function pctChange(current: number, previous: number): number | null {
    if (previous === 0) return null;
    return Math.round(((current - previous) / previous) * 100);
}
