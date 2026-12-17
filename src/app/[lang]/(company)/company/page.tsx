import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
    Bot,
    MessagesSquare,
    MessageCircleWarning,
    Megaphone,
    FileText,
    UsersRound,
    CheckCircle2,
    Circle,
    ChevronRight,
    ArrowUpRight,
    ArrowDownRight,
    CalendarDays,
    Settings2,
    Play,
} from 'lucide-react';
import { getDictionary, Locale } from '@/lib/dictionary';
import { homeSeries, pctChange } from '@/lib/home-stats';
import { Sparkline } from './_home/sparkline';
import { TrendChart } from './_home/trend-chart';
import { SetupIllustration } from './_home/setup-illustration';

import { CARD } from '@/lib/ui-surface';
const BLUE = '#6F7508';
const SKY = '#6A6969';
const NAVY = '#1C1F1D';

function fill(s: string, vars: Record<string, string | number>) {
    return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export default async function CompanyDashboard({
    params,
    searchParams,
}: {
    params: Promise<{ lang: string }>;
    searchParams: Promise<{ rango?: string }>;
}) {
    const { lang } = await params;
    const { rango } = await searchParams;
    const days = rango === '30' ? 30 : 7;
    const dict = await getDictionary(lang as Locale);
    const t = dict.dashboard.companyHome;
    const tc = dict.dashboard.common;
    const session = await auth();
    if (!session?.user) {
        return (
            <div className="flex flex-1 items-center justify-center p-8">
                <p className="text-sm text-muted-foreground">Sesión no encontrada.</p>
            </div>
        );
    }
    if (!session.user.companyId) {
        return (
            <div className="flex flex-1 items-center justify-center p-8">
                <div className="max-w-md text-center space-y-3">
                    <h2 className="text-lg font-semibold">Tu cuenta no está vinculada a una empresa</h2>
                    <p className="text-sm text-muted-foreground">
                        Pide al administrador que te asigne a una organización para poder ver las conversaciones.
                    </p>
                </div>
            </div>
        );
    }

    const companyId = session.user.companyId;

    const [
        series,
        unassigned,
        unanswered,
        onlineAgents,
        totalAgents,
        recentConversations,
        waChannels,
        company,
        liveAgent,
        anyAgent,
    ] = await Promise.all([
        homeSeries(companyId, days * 2),
        prisma.conversation.count({ where: { companyId, isTest: false, status: 'OPEN', assignedAgents: { none: {} }, handledByAiAgentId: null } }),
        // Igual que el filtro "Sin responder" de la bandeja: el último mensaje es del cliente.
        prisma.$queryRaw<{ n: bigint }[]>`
            SELECT count(*) AS n FROM "Conversation" c
            WHERE c."companyId" = ${companyId} AND c."isTest" = false AND c.status = 'OPEN'
              AND (SELECT m.direction FROM "Message" m WHERE m."conversationId" = c.id
                   ORDER BY m."createdAt" DESC LIMIT 1) = 'INBOUND'`.then((r) => Number(r[0]?.n ?? 0)),
        prisma.user.count({ where: { companyId, role: Role.AGENT, status: 'ONLINE' } }),
        prisma.user.count({ where: { companyId, role: Role.AGENT } }),
        prisma.conversation.findMany({
            where: { companyId, isTest: false },
            orderBy: { updatedAt: 'desc' },
            take: 8,
            select: {
                id: true,
                status: true,
                updatedAt: true,
                handledByAiAgentId: true,
                contact: { select: { name: true, phone: true } },
                assignedAgents: { select: { name: true }, take: 1 },
                messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { content: true } },
            },
        }),
        prisma.channel.count({ where: { companyId, type: 'WHATSAPP', status: 'CONNECTED' } }),
        prisma.company.findUnique({
            where: { id: companyId },
            select: { openaiApiKey: true, anthropicApiKey: true, geminiApiKey: true },
        }),
        prisma.aiAgent.findFirst({
            where: { companyId, active: true, channels: { some: { type: 'WHATSAPP' } } },
            select: { id: true },
        }),
        prisma.aiAgent.findFirst({ where: { companyId }, orderBy: { createdAt: 'asc' }, select: { id: true } }),
    ]);

    // ── Resumen: total del periodo vs. el periodo anterior ──
    const split = (s: { days: string[]; values: number[] }) => ({
        days: s.days.slice(-days),
        cur: s.values.slice(-days),
        prev: s.values.slice(0, s.values.length - days),
    });
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const conv = split(series.conversations);
    const inbound = split(series.inbound);
    const ai = split(series.aiReplies);
    const human = split(series.humanReplies);

    const stats = [
        { label: t.statConversations, s: conv, variant: 'bars' as const },
        { label: t.statInbound, s: inbound, variant: 'line' as const },
        { label: t.statAiReplies, s: ai, variant: 'bars' as const },
        { label: t.statHumanReplies, s: human, variant: 'line' as const },
    ];

    // ── Puesta a punto ──
    const hasAiKey = !!(company?.openaiApiKey || company?.anthropicApiKey || company?.geminiApiKey);
    const steps = [
        { label: t.stepWhatsapp, done: waChannels > 0, href: '/company/settings?tab=channels' },
        { label: t.stepAiKey, done: hasAiKey, href: '/company/integrations' },
        { label: t.stepAgent, done: !!liveAgent, href: anyAgent ? '/company/ai-agents' : '/company/ai-agents/new' },
    ];
    const doneCount = steps.filter((s) => s.done).length;
    const allDone = doneCount === steps.length;
    const nextStep = steps.find((s) => !s.done);
    const testHref = liveAgent ?? anyAgent ? `/company/ai-agents/${(liveAgent ?? anyAgent)!.id}/edit` : '/company/ai-agents/new';

    // ── Actividad ──
    function timeAgo(date: Date) {
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        if (seconds < 60) return tc.momentAgo;
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return tc.minutesAgo.replace('{n}', String(minutes));
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return tc.hoursAgo.replace('{n}', String(hours));
        return tc.daysAgo.replace('{n}', String(Math.floor(hours / 24)));
    }

    type Activity = { id: string; at: Date; title: string; desc: string; state: string; ring: string; href: string };
    const activity: Activity[] = [
        ...recentConversations.map((c): Activity => {
            const advisor = c.assignedAgents[0]?.name;
            const [state, ring] =
                c.status === 'RESOLVED'
                    ? [t.actResolved, '#A5A89F']
                    : advisor
                        ? [fill(t.actHuman, { name: advisor }), '#16A34A']
                        : c.handledByAiAgentId
                            ? [t.actAi, BLUE]
                            : [t.actUnassigned, '#F59E0B'];
            return {
                id: c.id,
                at: c.updatedAt,
                title: c.contact?.name || c.contact?.phone || tc.noName,
                desc: c.messages[0]?.content || tc.noMessages,
                state,
                ring,
                href: `/company/conversations?id=${c.id}`,
            };
        }),
    ]
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, 9);

    // ── Accesos rápidos ──
    const quick: { title: string; desc: string; href: string; icon: LucideIcon; tone: 'blue' | 'sky'; badge?: string }[] = [
        { title: t.qaNewAgent, desc: t.qaNewAgentDesc, href: '/company/ai-agents/new', icon: Bot, tone: 'blue' },
        {
            title: t.qaInbox,
            desc: t.qaInboxDesc,
            href: '/company/conversations?filter=all',
            icon: MessagesSquare,
            tone: 'sky',
            badge: unassigned > 0 ? fill(t.badgeUnassigned, { n: unassigned }) : undefined,
        },
        {
            title: t.qaUnanswered,
            desc: t.qaUnansweredDesc,
            href: '/company/conversations?filter=unanswered',
            icon: MessageCircleWarning,
            tone: 'blue',
            badge: unanswered > 0 ? fill(t.badgeWaiting, { n: unanswered }) : undefined,
        },
        { title: t.qaBroadcasts, desc: t.qaBroadcastsDesc, href: '/company/broadcasts', icon: Megaphone, tone: 'sky' },
        { title: t.qaTemplates, desc: t.qaTemplatesDesc, href: '/company/settings?tab=templates', icon: FileText, tone: 'blue' },
        {
            title: t.qaTeam,
            desc: fill(t.qaTeamDesc, { online: onlineAgents, total: totalAgents }),
            href: '/company/agents',
            icon: UsersRound,
            tone: 'sky',
        },
    ];

    const firstName = session.user.name?.split(' ')[0];
    const locale = tc.locale || 'es-CO';

    return (
        <div className="space-y-8 pb-6">
            {/* Encabezado */}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">
                        {firstName ? fill(t.greeting, { name: firstName }) : t.greetingNoName}
                    </h1>
                    <nav aria-label="Ruta" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{dict.dashboard.sidebar.dashboard}</span>
                        <ChevronRight className="h-3 w-3" />
                        <span>{t.overview}</span>
                    </nav>
                </div>
                <div role="group" aria-label={t.rangeLabel} className="flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_2px_2px_rgba(28,31,29,0.04)]">
                    <CalendarDays className="ml-3 mr-1 h-4 w-4 text-muted-foreground" strokeWidth={1.6} />
                    {[7, 30].map((n) => (
                        <Link
                            key={n}
                            href={`/${lang}/company${n === 30 ? '?rango=30' : ''}`}
                            aria-current={days === n ? 'true' : undefined}
                            className={`rounded-full px-4 py-2 text-sm transition-colors ${
                                days === n ? 'bg-[#EFF2C4] font-medium text-[#5C6106]' : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {n === 7 ? t.range7 : t.range30}
                        </Link>
                    ))}
                </div>
            </div>

            {/* Fila 1: puesta a punto | resumen + accesos rápidos */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 xl:grid-cols-3 [&>*]:min-w-0">
                <section className="flex flex-col">
                    <h2 className="mb-4 text-base font-semibold text-foreground">{t.setupTitle}</h2>
                    <div className={`${CARD} flex flex-1 flex-col p-6`}>
                        <div className="flex flex-1 items-center justify-center [&>svg]:max-w-[200px]">
                            <SetupIllustration done={allDone} />
                        </div>
                        <h3 className="mt-2 text-lg font-semibold tracking-[-0.01em] text-foreground">
                            {allDone ? t.setupReadyTitle : t.setupPendingTitle}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                            {allDone ? t.setupReadyDesc : fill(t.setupPendingDesc, { n: doneCount, total: steps.length })}
                        </p>
                        <ul className="mt-5 space-y-2.5">
                            {steps.map((s) => (
                                <li key={s.label} className="flex items-center gap-2.5 text-sm">
                                    {s.done ? (
                                        <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-primary" strokeWidth={1.8} fill="currentColor" fillOpacity={0.12} />
                                    ) : (
                                        <Circle className="h-[18px] w-[18px] shrink-0 text-[#C8CAC2]" strokeWidth={1.8} />
                                    )}
                                    {s.done ? (
                                        <span className="text-foreground">{s.label}</span>
                                    ) : (
                                        <Link href={`/${lang}${s.href}`} className="text-muted-foreground underline-offset-4 hover:text-primary hover:underline">
                                            {s.label}
                                        </Link>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <div className="mt-6 flex flex-wrap items-center gap-1.5">
                            <Link
                                href={`/${lang}${nextStep?.href ?? '/company/ai-agents'}`}
                                className="inline-flex items-center gap-2 rounded-full border border-primary px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white"
                            >
                                <Settings2 className="h-4 w-4" strokeWidth={1.8} />
                                {allDone ? t.configure : t.continueSetup}
                            </Link>
                            <Link
                                href={`/${lang}${testHref}`}
                                className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-primary hover:bg-[#F7F8E6]"
                            >
                                <Play className="h-4 w-4" strokeWidth={1.8} fill="currentColor" fillOpacity={0.14} />
                                {t.testAgent}
                            </Link>
                        </div>
                    </div>
                </section>

                <div className="space-y-8 xl:col-span-2">
                    <section>
                        <h2 className="mb-4 text-base font-semibold text-foreground">{t.statsTitle}</h2>
                        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                            {stats.map(({ label, s, variant }) => {
                                const total = sum(s.cur);
                                const change = pctChange(total, sum(s.prev));
                                const up = (change ?? 0) >= 0;
                                return (
                                    <div key={label} className={`${CARD} flex flex-col justify-between gap-5 p-6`}>
                                        <div>
                                            <p className="text-sm text-muted-foreground">{label}</p>
                                            <div className="mt-1 flex items-baseline gap-2">
                                                <span className="text-[22px] font-semibold tabular-nums text-foreground">{total.toLocaleString(locale)}</span>
                                                {change !== null && (
                                                    <span
                                                        className={`inline-flex items-center text-xs font-medium tabular-nums ${up ? 'text-primary' : 'text-[#C2410C]'}`}
                                                        title={fill(t.vsPrevious, { n: days })}
                                                    >
                                                        {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                                                        {Math.abs(change)}%
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex justify-center text-primary">
                                            <Sparkline values={variant === 'bars' ? s.cur.slice(-7) : s.cur} variant={variant} label={label} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section>
                        <h2 className="mb-4 text-base font-semibold text-foreground">{t.quickTitle}</h2>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
                            {quick.map((q) => (
                                <Link
                                    key={q.title}
                                    href={`/${lang}${q.href}`}
                                    className={`${CARD} group flex items-center gap-4 p-2.5 pr-5 transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(28,31,29,0.22)]`}
                                >
                                    <span
                                        className={`flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[22px] ${
                                            q.tone === 'blue' ? 'bg-[#F7F8E6] text-primary' : 'bg-[#EFEFEF] text-[#6A6969]'
                                        }`}
                                    >
                                        <q.icon className="h-6 w-6" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2">
                                            <span className="truncate text-[15px] font-medium text-foreground">{q.title}</span>
                                            {q.badge && (
                                                <span className="shrink-0 rounded-full bg-[#FFF4E5] px-2 py-0.5 text-[11px] font-medium text-[#B45309]">{q.badge}</span>
                                            )}
                                        </span>
                                        <span className="block truncate text-sm text-muted-foreground">{q.desc}</span>
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </section>
                </div>
            </div>

            {/* Fila 2: actividad | gráficas */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 xl:grid-cols-3 [&>*]:min-w-0">
                <section className="flex flex-col">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-base font-semibold text-foreground">{t.activityTitle}</h2>
                        <Link
                            href={`/${lang}/company/conversations?filter=all`}
                            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
                        >
                            {t.viewAll}
                            <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className={`${CARD} flex-1 p-7`}>
                        {activity.length === 0 ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">{t.noActivity}</p>
                        ) : (
                            <ol>
                                {activity.map((a, i) => (
                                    <li key={a.id} className="relative flex gap-4 pb-6 last:pb-0">
                                        {i < activity.length - 1 && (
                                            <span className="absolute left-[7px] top-6 bottom-1 w-px bg-[#EBECE6]" aria-hidden="true" />
                                        )}
                                        <span
                                            className="mt-1 h-4 w-4 shrink-0 rounded-full border-2 bg-white"
                                            style={{ borderColor: a.ring }}
                                            aria-hidden="true"
                                        />
                                        <Link href={`/${lang}${a.href}`} className="group min-w-0 flex-1">
                                            <span className="block truncate text-[15px] font-medium text-foreground group-hover:text-primary">{a.title}</span>
                                            <span className="block truncate text-[13px] text-muted-foreground">{a.desc}</span>
                                            <span className="mt-0.5 block text-xs text-[#8A8E86]">
                                                {[a.state, timeAgo(a.at)].filter(Boolean).join(' · ')}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>
                </section>

                <div className="space-y-8 xl:col-span-2">
                    <section>
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-base font-semibold text-foreground">{t.chartConversations}</h2>
                            <span className="rounded-full bg-white px-4 py-1.5 text-sm text-muted-foreground shadow-[0_2px_2px_rgba(28,31,29,0.04)]">
                                {days === 7 ? t.range7 : t.range30}
                            </span>
                        </div>
                        <div className={`${CARD} px-4 pb-4 pt-6`}>
                            <TrendChart
                                days={conv.days}
                                locale={locale}
                                series={[{ key: 'conv', label: t.seriesConversations, color: BLUE, values: conv.cur }]}
                            />
                        </div>
                    </section>

                    <section>
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-base font-semibold text-foreground">{t.chartMessages}</h2>
                            <ul className="flex items-center gap-4 text-sm text-muted-foreground">
                                {[
                                    [t.seriesCustomers, NAVY],
                                    [t.seriesAi, BLUE],
                                    [t.seriesHumans, SKY],
                                ].map(([label, color]) => (
                                    <li key={label} className="flex items-center gap-2">
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                                        {label}
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className={`${CARD} px-4 pb-4 pt-6`}>
                            <TrendChart
                                days={inbound.days}
                                locale={locale}
                                series={[
                                    { key: 'in', label: t.seriesCustomers, color: NAVY, values: inbound.cur },
                                    { key: 'ai', label: t.seriesAi, color: BLUE, values: ai.cur },
                                    { key: 'human', label: t.seriesHumans, color: SKY, values: human.cur, dashed: true },
                                ]}
                            />
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
