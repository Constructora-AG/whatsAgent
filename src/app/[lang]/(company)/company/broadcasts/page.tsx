import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { BroadcastsView } from './broadcasts-view';

export default async function BroadcastsPage({
    params,
    searchParams,
}: {
    params: Promise<{ lang: string }>;
    searchParams: Promise<{ tab?: string }>;
}) {
    const { lang } = await params;
    const { tab } = await searchParams;
    const session = await auth();
    if (!session?.user?.companyId) return null;
    if (session.user.role === Role.AGENT) redirect(`/${lang}/agent`);
    const companyId = session.user.companyId;

    const [lists, broadcasts, contacts, tags, connected] = await Promise.all([
        prisma.contactList.findMany({
            where: { companyId },
            select: { id: true, name: true, createdAt: true, _count: { select: { contacts: true, broadcasts: true } } },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.broadcast.findMany({
            where: { companyId },
            select: {
                id: true,
                templateName: true,
                templateBody: true,
                status: true,
                totalContacts: true,
                sentCount: true,
                failedCount: true,
                createdAt: true,
                contactList: { select: { name: true } },
                createdBy: { select: { name: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
        }),
        prisma.contact.findMany({
            where: { companyId, NOT: [{ phone: '__playground__' }, { phone: { startsWith: 'web_' } }, { phone: '' }] },
            select: { id: true, name: true, phone: true, tags: { select: { id: true } } },
            orderBy: { updatedAt: 'desc' },
        }),
        prisma.tag.findMany({
            where: { companyId, contacts: { some: {} } },
            select: { id: true, name: true, color: true },
            orderBy: { name: 'asc' },
        }),
        prisma.channel.count({ where: { companyId, type: 'WHATSAPP', status: 'CONNECTED' } }),
    ]);

    return (
        <BroadcastsView
            tab={tab === 'lists' ? 'lists' : 'sent'}
            lists={lists}
            broadcasts={broadcasts}
            contacts={contacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone, tagIds: c.tags.map((t) => t.id) }))}
            tags={tags}
            hasWhatsApp={connected > 0}
        />
    );
}
