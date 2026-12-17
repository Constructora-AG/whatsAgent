import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';

/**
 * POST /api/whatsapp/signup-event
 * Deja en los registros del servidor los avisos de la ventana de Embedded Signup
 * (evento, paso, código de error, ID de sesión) para diagnosticar la conexión.
 */
export async function POST(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.companyId) return NextResponse.json({ ok: false }, { status: 401 });

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const pick = (k: string) => {
        const v = body?.[k];
        return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v).slice(0, 300) : undefined;
    };
    console.info(
        '[WhatsApp signup-event]',
        JSON.stringify({
            companyId: session.user.companyId,
            event: pick('event'),
            current_step: pick('current_step'),
            error_code: pick('error_code'),
            error_message: pick('error_message'),
            session_id: pick('session_id'),
            is_on_biz_app: pick('is_on_biz_app'),
        }),
    );
    return NextResponse.json({ ok: true });
}
