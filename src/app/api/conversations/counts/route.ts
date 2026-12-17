import { NextRequest, NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getConversationCounts } from '@/lib/conversation-counts';

/** GET /api/conversations/counts?channel=… — contadores de las vistas de la bandeja para el panel. */
export async function GET(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.companyId || !session.user.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const companyId = session.user.companyId;

    // Solo un número de esta empresa; uno ajeno se ignora.
    const requested = req.nextUrl.searchParams.get('channel') || undefined;
    const channelId = requested
        ? (await prisma.channel.findFirst({ where: { id: requested, companyId }, select: { id: true } }))?.id
        : undefined;

    const counts = await getConversationCounts({
        companyId,
        userId: session.user.id,
        isAgent: session.user.role === Role.AGENT,
        channelId,
    });
    return NextResponse.json(counts, { headers: { 'Cache-Control': 'no-store' } });
}
