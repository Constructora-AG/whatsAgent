import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { runBroadcastBatch } from '@/lib/broadcast';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Continúa las difusiones en curso o pendientes. Corre cada minuto para que un
 * envío no dependa de que alguien deje la página abierta.
 */
export async function GET(req: NextRequest) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || req.headers.get('authorization') !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const deadline = Date.now() + 50_000; // termina antes de la siguiente corrida
    const active = await prisma.broadcast.findMany({
        where: { status: { in: ['PENDING', 'IN_PROGRESS'] } },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: 5,
    });

    const results: Record<string, unknown> = {};
    for (const b of active) {
        if (Date.now() >= deadline) break;
        try {
            results[b.id] = await runBroadcastBatch(b.id, deadline);
        } catch (err) {
            results[b.id] = { error: err instanceof Error ? err.message : 'error' };
        }
    }
    return NextResponse.json({ ok: true, results });
}
