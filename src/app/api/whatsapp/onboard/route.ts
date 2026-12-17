import { randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { ChannelStatus, ChannelType, Prisma } from '@prisma/client';
import { readChannelSecret, writeChannelSecret } from '@/lib/channel-config';
import { WA_GRAPH, requestCoexistenceSync } from '@/lib/whatsapp-coexistence';

const WHATSAPP_NUMBER_LIMIT = 10;

/**
 * POST /api/whatsapp/onboard
 * Cierra el Embedded Signup (v5): canjea el código de un solo uso por el token
 * del negocio, guarda el número y suscribe el WABA al webhook.
 *
 * - Número de la app WhatsApp Business (coexistencia): NO se registra con
 *   /register, porque ya vive en el celular; se piden la agenda y el historial.
 * - Número nuevo: se registra en la Cloud API con un PIN de dos pasos propio.
 */
export async function POST(req: NextRequest) {
    const session = await auth();
    if (!session?.user?.companyId || !['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(session.user.role as string)) {
        return NextResponse.json({ error: 'Solo un administrador puede conectar números.' }, { status: 403 });
    }
    const companyId = session.user.companyId;

    const appId = process.env.WHATSAPP_APP_ID;
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (!appId || !appSecret) {
        return NextResponse.json({ error: 'Falta configurar la app de Meta de WhatsApp en el servidor.' }, { status: 500 });
    }

    const body = (await req.json().catch(() => null)) as
        | { code?: string; wabaId?: string; phoneNumberId?: string; onBizApp?: boolean }
        | null;
    const code = body?.code?.trim();
    const wabaId = body?.wabaId?.trim();
    if (!code || code.length < 10 || !wabaId || !/^\d+$/.test(wabaId)) {
        return NextResponse.json({ error: 'Meta no devolvió los datos completos de la conexión.' }, { status: 400 });
    }
    let phoneNumberId = body?.phoneNumberId?.trim() || undefined;
    if (phoneNumberId && !/^\d+$/.test(phoneNumberId)) phoneNumberId = undefined;
    // Si Meta no lo dice (versiones viejas del flujo), se asume coexistencia: es
    // lo seguro, porque registrar un número de la app lo sacaría del celular.
    const onBizApp = body?.onBizApp !== false;

    // 1. Canjear el código por el token de acceso del negocio.
    const tokenUrl = new URL(`${WA_GRAPH}/oauth/access_token`);
    tokenUrl.searchParams.set('client_id', appId);
    tokenUrl.searchParams.set('client_secret', appSecret);
    tokenUrl.searchParams.set('code', code);
    const tokenRes = await fetch(tokenUrl);
    const tokenJson = await tokenRes.json().catch(() => null);
    const accessToken: string | undefined = tokenJson?.access_token;
    if (!tokenRes.ok || !accessToken) {
        console.error('[WhatsApp onboard] Falló el canje del código', tokenJson?.error?.message);
        return NextResponse.json(
            { error: tokenJson?.error?.message ?? 'Meta rechazó el código de autorización. Vuelve a intentarlo.' },
            { status: 502 },
        );
    }
    const auth_ = { Authorization: `Bearer ${accessToken}` };

    // 2. En coexistencia Meta puede no mandar el número: se le pregunta al WABA.
    if (!phoneNumberId) {
        const listRes = await fetch(`${WA_GRAPH}/${wabaId}/phone_numbers?fields=id`, { headers: auth_ });
        const listJson = await listRes.json().catch(() => null);
        phoneNumberId = listJson?.data?.[0]?.id;
        if (!phoneNumberId) {
            return NextResponse.json({ error: 'La cuenta de WhatsApp no tiene ningún número todavía.' }, { status: 502 });
        }
    }

    // 3. El número tal como lo muestra Meta.
    let phoneDisplay = '';
    let verifiedName = '';
    try {
        const r = await fetch(`${WA_GRAPH}/${phoneNumberId}?fields=display_phone_number,verified_name`, { headers: auth_ });
        const j = await r.json();
        if (r.ok) {
            phoneDisplay = j.display_phone_number || '';
            verifiedName = j.verified_name || '';
        }
    } catch { /* no bloquea: sin el número bonito la conexión igual funciona */ }

    // 4. Guardar el canal. Un número = un canal; si ya existía (o estaba
    //    desconectado), se reutiliza para que vuelva su historial.
    let existing = await prisma.channel.findFirst({
        where: { companyId, type: ChannelType.WHATSAPP, configJson: { path: ['phoneNumberId'], equals: phoneNumberId } },
    });
    if (!existing && phoneDisplay) {
        existing = await prisma.channel.findFirst({
            where: {
                companyId,
                type: ChannelType.WHATSAPP,
                status: ChannelStatus.DISCONNECTED,
                configJson: { path: ['phoneDisplay'], equals: phoneDisplay },
            },
        });
    }
    // El número no puede estar conectado en otra empresa.
    const elsewhere = await prisma.channel.findFirst({
        where: {
            type: ChannelType.WHATSAPP,
            status: ChannelStatus.CONNECTED,
            NOT: { companyId },
            configJson: { path: ['phoneNumberId'], equals: phoneNumberId },
        },
        select: { id: true },
    });
    if (elsewhere) {
        return NextResponse.json({ error: 'Ese número ya está conectado en otra cuenta.' }, { status: 409 });
    }
    if (!existing) {
        const count = await prisma.channel.count({
            where: { companyId, type: ChannelType.WHATSAPP, status: ChannelStatus.CONNECTED },
        });
        if (count >= WHATSAPP_NUMBER_LIMIT) {
            return NextResponse.json({ error: `Límite de ${WHATSAPP_NUMBER_LIMIT} números alcanzado.` }, { status: 409 });
        }
    }

    const prev = (existing?.configJson as Record<string, unknown> | null) ?? {};
    const isReconnect = prev.connectionMode === 'coexistence';

    // Número nuevo: registrarlo en la Cloud API (sin esto no puede enviar).
    const warnings: string[] = [];
    let pin: string | undefined;
    if (!onBizApp) {
        // Al reconectar se reutiliza el PIN: si ya tenía verificación en dos
        // pasos, Meta rechaza un PIN distinto.
        pin = readChannelSecret(prev.pin) || String(randomInt(0, 1_000_000)).padStart(6, '0');
        try {
            const regRes = await fetch(`${WA_GRAPH}/${phoneNumberId}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...auth_ },
                body: JSON.stringify({ messaging_product: 'whatsapp', pin }),
            });
            const regJson = await regRes.json().catch(() => null);
            if (!regRes.ok || regJson?.success === false) {
                warnings.push(`Meta no registró el número en la Cloud API: ${regJson?.error?.message ?? regRes.status}`);
            }
        } catch {
            warnings.push('Meta no registró el número en la Cloud API.');
        }
    }
    const configJson: Record<string, unknown> = {
        phoneNumberId,
        wabaId,
        accessToken: writeChannelSecret(accessToken),
        appSecret: writeChannelSecret(appSecret),
        verifyToken: (prev.verifyToken as string | undefined) || process.env.WHATSAPP_VERIFY_TOKEN || '',
        connectionMode: onBizApp ? 'coexistence' : 'embedded',
        coexistence: onBizApp,
        ...(pin ? { pin: writeChannelSecret(pin) } : {}),
        phoneDisplay: phoneDisplay || verifiedName || phoneNumberId,
        connectedAt: (prev.connectedAt as string | undefined) || new Date().toISOString(),
        connectedBy: session.user.email,
        ...(prev.label ? { label: prev.label } : {}),
        // El avance del historial solo se reinicia en una conexión nueva.
        ...(!onBizApp
            ? {}
            : isReconnect && typeof prev.historyProgress === 'number'
              ? { historyProgress: prev.historyProgress, historyCompletedAt: prev.historyCompletedAt }
              : { historyProgress: 0 }),
    };

    const data = {
        status: ChannelStatus.CONNECTED,
        configJson: configJson as Prisma.InputJsonValue,
        tokenExpiresAt: null,
        tokenStatus: null,
    };
    const channel = existing
        ? await prisma.channel.update({ where: { id: existing.id }, data, select: { id: true } })
        : await prisma.channel.create({ data: { ...data, companyId, type: ChannelType.WHATSAPP }, select: { id: true } });

    // 5. Suscribir el WABA al webhook. Sin esto no llega nada. Si la app de Meta
    //    es compartida con otro producto, el override manda los eventos de este
    //    WABA a esta plataforma y no al webhook general de la app.
    const callbackUrl = `${process.env.AUTH_URL || req.nextUrl.origin}/api/webhook/whatsapp`;
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
    try {
        const subRes = await fetch(`${WA_GRAPH}/${wabaId}/subscribed_apps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...auth_ },
            body: JSON.stringify(verifyToken ? { override_callback_uri: callbackUrl, verify_token: verifyToken } : {}),
        });
        const subJson = await subRes.json().catch(() => null);
        if (!subRes.ok || subJson?.success === false) {
            warnings.push(`No se pudo suscribir el número al webhook: ${subJson?.error?.message ?? subRes.status}`);
        }
    } catch {
        warnings.push('No se pudo suscribir el número al webhook.');
    }

    // 6. Coexistencia: pedir la agenda y el historial (llegan por webhook, por
    //    eso va después). Cada conexión abre su propia ventana de 24 h.
    if (onBizApp && !warnings.length) {
        const errors = await requestCoexistenceSync(phoneNumberId, accessToken);
        if (errors.length) warnings.push(`Conectado, pero Meta no aceptó traer el historial: ${errors.join(' · ')}`);
    }

    revalidatePath('/[lang]/company/settings', 'page');
    return NextResponse.json({ channelId: channel.id, phoneDisplay, ...(warnings.length ? { warning: warnings.join(' ') } : {}) });
}
