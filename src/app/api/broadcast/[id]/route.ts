import { NextRequest, NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { runBroadcastBatch } from '@/lib/broadcast';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function ownBroadcast(id: string) {
    const session = await auth();
    if (!session?.user?.companyId || session.user.role === Role.AGENT) return null;
    return prisma.broadcast.findFirst({
        where: { id, companyId: session.user.companyId },
        select: { id: true, status: true, totalContacts: true, sentCount: true, failedCount: true },
    });
}

/** GET: progreso de la difusión. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const broadcast = await ownBroadcast(id);
    if (!broadcast) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
    return NextResponse.json(broadcast, { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * POST: envía la siguiente tanda (hasta ~4 min). La página lo llama mientras
 * está abierta; si se cierra, el cron /api/cron/broadcasts continúa.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const broadcast = await ownBroadcast(id);
    if (!broadcast) return NextResponse.json({ error: 'No encontrada' }, { status: 404 });

    try {
        const result = await runBroadcastBatch(id, Date.now() + 240_000);
        const fresh = await prisma.broadcast.findUnique({
            where: { id },
            select: { status: true, totalContacts: true, sentCount: true, failedCount: true },
        });
        return NextResponse.json({ ...fresh, remaining: result.remaining });
    } catch (err) {
        console.error('[broadcast] batch error', err);
        return NextResponse.json({ error: err instanceof Error ? err.message : 'Error enviando la difusión.' }, { status: 500 });
    }
}
