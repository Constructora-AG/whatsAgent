'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { MessageCircle, ChevronRight } from 'lucide-react';
import { SidebarUnreadBadge } from './unread-badge';
import { buildNavGroups, activeGroup, isLinkActive, type NavRole, type NavGroup, type NavLink } from './nav-groups';
import type { SidebarDict, TagData, ChannelInboxData } from './sidebar';

export const NAV_PANEL_EVENT = 'nav-panel-toggle';
const STORAGE_KEY = 'nav-panel-collapsed';

interface AppNavProps {
    role: NavRole;
    lang: string;
    dict: SidebarDict;
    tags?: TagData[];
    channels?: ChannelInboxData[];
}

/** Barra de íconos con nombre + panel con las subsecciones del grupo activo (escritorio). */
export function AppNav({ role, lang, dict, tags, channels }: AppNavProps) {
    const pathname = usePathname();
    const search = useSearchParams();
    const path = pathname.replace(new RegExp(`^/${lang}(?=/|$)`), '') || '/';
    const groups = buildNavGroups(role, dict, channels, tags);
    const current = activeGroup(groups, path);
    const [collapsed, setCollapsed] = useState(false);

    useEffect(() => {
        setCollapsed(localStorage.getItem(STORAGE_KEY) === '1');
        const onToggle = () =>
            setCollapsed((c) => {
                localStorage.setItem(STORAGE_KEY, c ? '0' : '1');
                return !c;
            });
        window.addEventListener(NAV_PANEL_EVENT, onToggle);
        return () => window.removeEventListener(NAV_PANEL_EVENT, onToggle);
    }, []);

    const isInbox = current?.key === 'conversations' || current?.key === 'inbox';
    const counts = useInboxCounts(isInbox, search.get('channel'), search.toString());

    const top = groups.filter((g) => !g.bottom);
    const bottom = groups.filter((g) => g.bottom);
    const inboxDefaults = { filter: 'mine', tab: 'sent' };

    return (
        <div className="flex h-screen sticky top-0">
            {/* Barra de íconos */}
            <nav
                aria-label="Secciones"
                className="w-[104px] shrink-0 bg-white border-r border-[#EFEFEB] flex flex-col items-center py-5"
            >
                <Link href={`/${lang}${groups[0]?.href ?? ''}`} className="mb-6 rounded-2xl focus-visible:outline-2 focus-visible:outline-primary">
                    <Image src="/favicon.png" alt="AG Constructora" width={44} height={44} className="h-11 w-11 rounded-xl" priority />
                </Link>
                <div className="flex flex-col gap-1.5 w-full px-2.5">
                    {top.map((g) => (
                        <RailItem key={g.key} group={g} lang={lang} active={current?.key === g.key} />
                    ))}
                </div>
                <div className="mt-auto flex flex-col gap-1.5 w-full px-2.5">
                    {bottom.map((g) => (
                        <RailItem key={g.key} group={g} lang={lang} active={current?.key === g.key} />
                    ))}
                </div>
            </nav>

            {/* Panel de subsecciones */}
            {current && !collapsed && (
                <aside
                    aria-label={current.title}
                    className="w-[248px] shrink-0 bg-white rounded-br-[32px] shadow-[0_2px_2px_rgba(28,31,29,0.04)] flex flex-col self-start h-screen"
                >
                    <div className="px-7 pt-9 pb-4">
                        <p className="text-[15px] font-semibold text-primary tracking-[-0.01em]">{current.title}</p>
                    </div>
                    <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-5">
                        {current.sections.map((section, i) => (
                            <div key={i}>
                                {section.label && (
                                    <p className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">{section.label}</p>
                                )}
                                <ul className="space-y-1">
                                    {section.links.map((link) => {
                                        const active = isLinkActive(link.href, path, search, inboxDefaults);
                                        const count = link.countKey && counts ? counts[link.countKey] : undefined;
                                        if (link.hideWhenEmpty && !count && !active) return null;
                                        return (
                                            <li key={link.href}>
                                                <Link
                                                    href={`/${lang}${link.href}`}
                                                    aria-current={active ? 'page' : undefined}
                                                    className={clsx(
                                                        'flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] transition-colors',
                                                        active
                                                            ? 'bg-[#F3F3F0] text-primary font-medium'
                                                            : 'text-foreground/80 hover:bg-[#F6F6F3] hover:text-foreground',
                                                    )}
                                                >
                                                    {link.dot ? (
                                                        <span className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/10" style={{ backgroundColor: link.dot }} />
                                                    ) : (
                                                        <span className={clsx('h-1.5 w-1.5 rounded-full shrink-0', active ? 'bg-primary' : 'bg-[#C8CAC2]')} />
                                                    )}
                                                    <span className="truncate">{link.title}</span>
                                                    {count !== undefined && <CountPill count={count} tone={link.countTone} active={active} />}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>
                    {role !== 'agent' && <WhatsAppStatus lang={lang} channels={channels ?? []} dict={dict} />}
                </aside>
            )}
        </div>
    );
}

type InboxCounts = Record<NonNullable<NavLink['countKey']>, number>;

/** Contadores de las vistas de la bandeja; se refrescan al navegar, cada 30 s y al volver a la pestaña. */
function useInboxCounts(enabled: boolean, channel: string | null, navKey: string): InboxCounts | null {
    const [counts, setCounts] = useState<InboxCounts | null>(null);
    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        const load = () => {
            const qs = channel ? `?channel=${encodeURIComponent(channel)}` : '';
            fetch(`/api/conversations/counts${qs}`, { cache: 'no-store' })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => { if (!cancelled && data) setCounts(data); })
                .catch(() => undefined);
        };
        load();
        const timer = setInterval(load, 30_000);
        const onVisible = () => { if (document.visibilityState === 'visible') load(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [enabled, channel, navKey]);
    return enabled ? counts : null;
}

function CountPill({ count, tone, active }: { count: number; tone?: 'warn'; active: boolean }) {
    return (
        <span
            className={clsx(
                'ml-auto min-w-[24px] rounded-full px-2 py-0.5 text-center text-[11px] font-medium tabular-nums',
                tone === 'warn' && count > 0
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : active
                        ? 'bg-white text-primary'
                        : 'bg-[#F2F2EF] text-muted-foreground',
            )}
        >
            {count}
        </span>
    );
}

function RailItem({ group, lang, active }: { group: NavGroup; lang: string; active: boolean }) {
    const Icon = group.icon;
    return (
        <Link
            href={`/${lang}${group.href}`}
            aria-current={active ? 'page' : undefined}
            className={clsx(
                'relative flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-[12px] leading-tight text-center transition-colors',
                active ? 'bg-[#F3F3F0] text-primary font-medium' : 'text-foreground/75 hover:bg-[#F6F6F3] hover:text-foreground',
            )}
        >
            <Icon
                className="h-[22px] w-[22px]"
                strokeWidth={1.6}
                fill={active ? 'currentColor' : 'none'}
                fillOpacity={active ? 0.14 : 0}
            />
            <span>{group.title}</span>
            {group.unreadBadge && (
                <span className="absolute top-1.5 right-3">
                    <SidebarUnreadBadge />
                </span>
            )}
        </Link>
    );
}

/** Tarjeta al pie del panel: número de WhatsApp que atiende el agente. */
function WhatsAppStatus({ lang, channels, dict }: { lang: string; channels: ChannelInboxData[]; dict: SidebarDict }) {
    const connected = channels.length > 0;
    return (
        <div className="px-5 pb-7 pt-2">
            <Link
                href={`/${lang}/company/settings?tab=channels`}
                className="group block rounded-[24px] bg-[#F6F6F3] px-5 py-5 text-center hover:bg-[#F7F8E6] transition-colors"
            >
                <span className="relative mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary">
                    <MessageCircle className="h-6 w-6" strokeWidth={1.6} fill="currentColor" fillOpacity={0.14} />
                    <span
                        className={clsx(
                            'absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full ring-2 ring-white',
                            connected ? 'bg-[#16A34A]' : 'bg-[#F59E0B]',
                        )}
                    />
                </span>
                <p className="text-[13px] font-medium text-foreground">
                    {connected ? (dict.waConnected ?? 'WhatsApp conectado') : (dict.waMissing ?? 'Conecta un número de WhatsApp')}
                </p>
                {connected && (
                    <p className="mt-0.5 text-xs text-muted-foreground truncate">{channels.map((c) => c.label).join(' · ')}</p>
                )}
                <span className="mt-2 inline-flex items-center gap-0.5 text-xs font-medium text-primary">
                    {dict.waManage ?? 'Ver números'}
                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
            </Link>
        </div>
    );
}
