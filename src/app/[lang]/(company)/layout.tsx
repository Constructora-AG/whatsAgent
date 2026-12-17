import { Suspense } from 'react';
import { AppNav } from '@/components/dashboard/app-nav';
import { DashboardHeader } from '@/components/dashboard/header';
import { getDictionary, Locale } from '@/lib/dictionary';
import { DictionaryProvider } from '@/lib/i18n-context';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { PresenceHeartbeat } from '@/components/presence-heartbeat';


export default async function CompanyLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ lang: string }>;
}) {
    const { lang } = await params;
    const session = await auth();
    const dict = await getDictionary(lang as Locale);

    if (!session?.user) {
        redirect(`/${lang}/login`);
    }

    const role = (session.user.role as string | undefined) ?? null;

    // Only redirect pure AGENT users away. SUPERVISOR / COMPANY_ADMIN / SUPER_ADMIN
    // (and even unknown roles for safety) are allowed through so the page can
    // render rather than triggering a middleware <-> layout redirect loop.
    if (role === 'AGENT') {
        redirect(`/${lang}/agent`);
    }

    let tags: any[] = [];
    let userStatus: 'ONLINE' | 'BUSY' | 'OFFLINE' = 'OFFLINE';
    let channelInboxes: { id: string; label: string }[] = [];

    if (session?.user?.companyId) {
        try {
            const [fetchedTags, user, waChannels] = await Promise.all([
                prisma.tag.findMany({
                    where: {
                        companyId: session.user.companyId,
                        showInSidebar: true
                    },
                    orderBy: { name: 'asc' }
                }),
                session.user.id ? prisma.user.findUnique({
                    where: { id: session.user.id },
                    select: { status: true },
                }) : null,
                prisma.channel.findMany({
                    where: { companyId: session.user.companyId, type: 'WHATSAPP', status: 'CONNECTED' },
                    orderBy: { createdAt: 'asc' },
                    select: { id: true, configJson: true },
                }),
            ]);
            tags = fetchedTags;
            userStatus = (user?.status as typeof userStatus) || 'OFFLINE';

            // WhatsApp numbers for the per-number inbox entries in the sidebar.
            channelInboxes = waChannels.map((ch) => {
                const cfg = (ch.configJson || {}) as { label?: string; phoneDisplay?: string };
                return { id: ch.id, label: cfg.label?.trim() || cfg.phoneDisplay || 'WhatsApp' };
            });

            // Auto-set to ONLINE if currently OFFLINE (user just loaded dashboard)
            if (session.user.id && userStatus === 'OFFLINE') {
                userStatus = 'ONLINE';
                prisma.user.update({
                    where: { id: session.user.id },
                    data: { status: 'ONLINE', lastSeenAt: new Date() },
                }).catch(() => {});
            }
        } catch (e) {
            console.error("Failed to fetch layout data", e);
        }
    }

    const sidebarRole = role === 'SUPERVISOR' ? 'supervisor' : 'company';

    return (
        <DictionaryProvider dictionary={dict}>
            <PresenceHeartbeat />
            <div className="flex w-full h-screen overflow-hidden bg-background">
                <div className="hidden lg:block shrink-0">
                    <Suspense fallback={<div className="w-[104px]" />}>
                        <AppNav role={sidebarRole} lang={lang} tags={tags} channels={channelInboxes} dict={dict.dashboard.sidebar} />
                    </Suspense>
                </div>
                <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                    <DashboardHeader
                        title={dict.dashboard.companyTitle}
                        lang={lang}
                        role={sidebarRole}
                        tags={tags}
                        channels={channelInboxes}
                        userStatus={userStatus}
                        userName={session?.user?.name || undefined}
                        userEmail={session?.user?.email || undefined}
                        dict={dict.dashboard}
                        sidebarDict={dict.dashboard.sidebar}
                    />
                    <main className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:px-8 lg:py-7 min-w-0 overflow-x-hidden">
                        {children}
                    </main>
                </div>
            </div>
        </DictionaryProvider>
    );
}
