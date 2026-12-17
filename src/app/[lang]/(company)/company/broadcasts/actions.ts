'use server';

import { revalidatePath } from 'next/cache';
import { ChannelType, Role } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { normalizePhone } from '@/lib/template-params';

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

async function companyAdmin() {
    const session = await auth();
    if (!session?.user?.companyId || !session.user.id || session.user.role === Role.AGENT) return null;
    return { companyId: session.user.companyId, userId: session.user.id };
}

const PAGE = '/[lang]/company/broadcasts';

/** Ids de los integrantes de una lista (para editarla). */
export async function getListMemberIds(listId: string): Promise<string[]> {
    const me = await companyAdmin();
    if (!me) return [];
    const list = await prisma.contactList.findFirst({
        where: { id: listId, companyId: me.companyId },
        select: { contacts: { select: { id: true } } },
    });
    return list?.contacts.map((c) => c.id) ?? [];
}

/**
 * Crea o actualiza una lista. `contactIds` son clientes ya existentes y
 * `phones` números pegados a mano: los que no existen se crean como contacto.
 */
export async function saveContactList(data: {
    id?: string;
    name: string;
    contactIds: string[];
    phones: string[];
}): Promise<Result<{ id: string; total: number }>> {
    const me = await companyAdmin();
    if (!me) return { success: false, error: 'No tienes permiso para gestionar listas.' };

    const name = data.name.trim();
    if (!name) return { success: false, error: 'Ponle un nombre a la lista.' };

    // Solo contactos de esta empresa.
    const existing = data.contactIds.length
        ? await prisma.contact.findMany({
            where: { companyId: me.companyId, id: { in: data.contactIds } },
            select: { id: true },
        })
        : [];
    const ids = new Set(existing.map((c) => c.id));

    const phones = [...new Set(data.phones.map(normalizePhone).filter((p): p is string => !!p))];
    if (phones.length) {
        const known = await prisma.contact.findMany({
            where: { companyId: me.companyId, phone: { in: phones } },
            select: { id: true, phone: true },
        });
        known.forEach((c) => ids.add(c.id));
        const knownPhones = new Set(known.map((c) => c.phone));
        for (const phone of phones.filter((p) => !knownPhones.has(p))) {
            const created = await prisma.contact.create({
                data: { companyId: me.companyId, phone, name: phone, originChannel: ChannelType.WHATSAPP },
                select: { id: true },
            });
            ids.add(created.id);
        }
    }

    if (ids.size === 0) return { success: false, error: 'Agrega al menos una persona a la lista.' };
    const members = [...ids].map((id) => ({ id }));

    if (data.id) {
        const list = await prisma.contactList.findFirst({ where: { id: data.id, companyId: me.companyId }, select: { id: true } });
        if (!list) return { success: false, error: 'Esa lista ya no existe.' };
        await prisma.contactList.update({ where: { id: list.id }, data: { name, contacts: { set: members } } });
        revalidatePath(PAGE, 'page');
        return { success: true, id: list.id, total: ids.size };
    }

    const list = await prisma.contactList.create({
        data: { companyId: me.companyId, name, contacts: { connect: members } },
        select: { id: true },
    });
    revalidatePath(PAGE, 'page');
    return { success: true, id: list.id, total: ids.size };
}

export async function deleteContactList(listId: string): Promise<Result> {
    const me = await companyAdmin();
    if (!me) return { success: false, error: 'No tienes permiso para gestionar listas.' };

    const list = await prisma.contactList.findFirst({
        where: { id: listId, companyId: me.companyId },
        select: { id: true, _count: { select: { broadcasts: true } } },
    });
    if (!list) return { success: false, error: 'Esa lista ya no existe.' };
    if (list._count.broadcasts > 0) {
        return { success: false, error: 'Ya se usó en una difusión y queda en el historial, así que no se puede eliminar. Puedes editarla.' };
    }
    await prisma.contactList.delete({ where: { id: list.id } });
    revalidatePath(PAGE, 'page');
    return { success: true };
}

export async function createBroadcast(data: {
    contactListId: string;
    templateName: string;
    templateLang: string;
    templateComponents: unknown[];
    templateBody: string;
}): Promise<Result<{ broadcastId: string; total: number }>> {
    const me = await companyAdmin();
    if (!me) return { success: false, error: 'No tienes permiso para enviar difusiones.' };

    const channel = await prisma.channel.findFirst({
        where: { companyId: me.companyId, type: ChannelType.WHATSAPP, status: 'CONNECTED' },
        select: { id: true },
    });
    if (!channel) return { success: false, error: 'Conecta un número de WhatsApp antes de enviar.' };

    const list = await prisma.contactList.findFirst({
        where: { id: data.contactListId, companyId: me.companyId },
        select: { contacts: { where: { phone: { not: '' } }, select: { id: true } } },
    });
    if (!list) return { success: false, error: 'Esa lista ya no existe.' };
    if (list.contacts.length === 0) return { success: false, error: 'La lista no tiene números de WhatsApp.' };

    const broadcast = await prisma.broadcast.create({
        data: {
            companyId: me.companyId,
            contactListId: data.contactListId,
            templateName: data.templateName,
            templateLang: data.templateLang,
            templateComponents: data.templateComponents as object[],
            templateBody: data.templateBody,
            totalContacts: list.contacts.length,
            createdById: me.userId,
            logs: { create: list.contacts.map((c) => ({ contactId: c.id, status: 'PENDING' })) },
        },
        select: { id: true },
    });

    revalidatePath(PAGE, 'page');
    return { success: true, broadcastId: broadcast.id, total: list.contacts.length };
}

/** Destinatarios que fallaron, con el motivo que dio WhatsApp. */
export async function getFailedRecipients(broadcastId: string) {
    const me = await companyAdmin();
    if (!me) return [];
    return prisma.broadcastLog.findMany({
        where: { broadcastId, status: 'FAILED', broadcast: { companyId: me.companyId } },
        select: { id: true, errorMessage: true, contact: { select: { name: true, phone: true } } },
        orderBy: { createdAt: 'asc' },
        take: 200,
    });
}
