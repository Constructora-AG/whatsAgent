'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import {
    LayoutDashboard,
    MessageSquare,
    Settings,
    Inbox,
    Sparkles,
    UsersRound,
    UserCircle,
    Phone,
    KeyRound,
    Megaphone,
} from 'lucide-react';
import { SidebarUnreadBadge } from './unread-badge';

export interface NavItem {
    title: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    children?: NavItem[];
    unreadBadge?: boolean;
}

export interface SectionGroup {
    label?: string;
    items: NavItem[];
}

export interface TagData {
    id: string;
    name: string;
    color: string;
    showInSidebar: boolean;
}

export interface ChannelInboxData {
    id: string;
    label: string;
}

/**
 * Build the "Conversaciones" sub-entries: "Todos" + one per WhatsApp number
 * (only when there are 2+ numbers, so single-number companies stay clean) +
 * the sidebar tags. Returns null when there's nothing to nest.
 */
function buildConversationChildren(t: SidebarDict, channels?: ChannelInboxData[], tags?: TagData[], basePath = '/company/conversations'): NavItem[] | null {
    const numbers = (channels ?? []);
    const sidebarTags = (tags ?? []).filter(tg => tg.showInSidebar);
    const showNumbers = numbers.length >= 2;

    if (!showNumbers && sidebarTags.length === 0) return null;

    const children: NavItem[] = [
        { title: t.all, href: basePath, icon: MessageSquare },
    ];

    if (showNumbers) {
        for (const ch of numbers) {
            children.push({
                title: ch.label,
                href: `${basePath}?channel=${ch.id}`,
                icon: Phone,
            });
        }
    }

    for (const tag of sidebarTags) {
        children.push({
            title: tag.name,
            href: `${basePath}?filter=all&tag=${tag.id}`,
            icon: ({ className }: { className?: string }) => (
                <div
                    className={className}
                    style={{ backgroundColor: tag.color, borderRadius: '50%', border: '1px solid rgba(0,0,0,0.1)' }}
                />
            ),
        });
    }

    return children;
}

export interface SidebarDict {
    dashboard: string;
    conversations: string;
    all: string;
    aiAgents: string;
    store: string;
    setup: string;
    management: string;
    team: string;
    settings: string;
    inbox: string;
    myProfile: string;
    footer: string;
    overview?: string;
    mine?: string;
    unanswered?: string;
    unassigned?: string;
    byAi?: string;
    resolved?: string;
    numbers?: string;
    labels?: string;
    myAgents?: string;
    newAgent?: string;
    storeShort?: string;
    general?: string;
    templates?: string;
    waConnected?: string;
    waMissing?: string;
    waManage?: string;
    togglePanel?: string;
}

type SidebarRole = 'company' | 'supervisor' | 'agent';

interface SidebarProps {
    role: SidebarRole;
    lang: string;
    tags?: TagData[];
    channels?: ChannelInboxData[];
    className?: string;
    onLinkClick?: () => void;
    dict?: SidebarDict;
}

function buildSections(role: SidebarRole, t: SidebarDict, tags?: TagData[], channels?: ChannelInboxData[]): { sections: SectionGroup[]; bottomItems: NavItem[] } {
    let sections: SectionGroup[] = [];
    let bottomItems: NavItem[] = [];

    switch (role) {
        case 'company': {
            const convChildren = buildConversationChildren(t, channels, tags);
            const convItem: NavItem = { title: t.conversations, href: '/company/conversations', icon: MessageSquare, unreadBadge: true };
            sections = [
                {
                    items: [
                        { title: t.dashboard, href: '/company', icon: LayoutDashboard },
                        convChildren ? { ...convItem, children: convChildren } : convItem,
                        { title: 'Difusiones', href: '/company/broadcasts', icon: Megaphone },
                    ],
                },
                {
                    label: t.setup, items: [
                        { title: t.aiAgents, href: '/company/ai-agents', icon: Sparkles },
                        { title: t.store, href: '/company/integrations', icon: KeyRound },
                    ]
                },
                {
                    label: t.management, items: [
                        { title: t.team, href: '/company/agents', icon: UsersRound },
                    ]
                },
            ];
            bottomItems = [{ title: t.settings, href: '/company/settings', icon: Settings }];
            break;
        }
        case 'supervisor': {
            const commItems: NavItem[] = [
                { title: t.conversations, href: '/company/conversations', icon: MessageSquare, unreadBadge: true },
            ];
            {
                const convChildren = buildConversationChildren(t, channels, tags);
                if (convChildren) {
                    commItems[0] = { ...commItems[0], children: convChildren };
                }
            }
            sections = [
                { items: commItems },
                {
                    label: t.management, items: [
                        { title: t.team, href: '/company/agents', icon: UsersRound },
                        { title: t.myProfile, href: '/company/profile', icon: UserCircle },
                    ]
                },
            ];
            break;
        }
        case 'agent': {
            // Agents get the same per-number inbox entries, on their own route.
            const inboxItem: NavItem = { title: t.inbox, href: '/agent', icon: Inbox, unreadBadge: true };
            const convChildren = buildConversationChildren(t, channels, tags, '/agent');
            sections = [
                { items: [convChildren ? { ...inboxItem, children: convChildren } : inboxItem] },
                { items: [{ title: t.myProfile, href: '/agent/profile', icon: UserCircle }] },
            ];
            break;
        }
    }

    return { sections, bottomItems };
}

const defaultDict: SidebarDict = {
    dashboard: 'Inicio',
    conversations: 'Conversaciones',
    all: 'Todas',
    aiAgents: 'Agentes IA',
    store: 'Proveedor de IA',
    setup: 'AGENTES',
    management: 'EQUIPO',
    team: 'Asesores',
    settings: 'Configuración',
    inbox: 'Bandeja',
    myProfile: 'Mi perfil',
    footer: 'AG Constructora · Agentes IA de WhatsApp',
};

export function Sidebar({ role, lang, tags, channels, className, onLinkClick, dict }: SidebarProps) {
    const pathname = usePathname();
    const t = dict || defaultDict;
    const { sections, bottomItems } = buildSections(role, t, tags, channels);

    return (
        <div className={clsx("border-r bg-sidebar w-[240px] flex flex-col h-screen sticky top-0", className)}>
            {/* Logo */}
            <div className="flex h-14 items-center border-b border-sidebar-border px-6 lg:h-[60px] shrink-0">
                <Link href={`/${lang}`} className="flex items-center font-semibold" onClick={onLinkClick}>
                    <Image src="/logo.png" alt="AG Constructora" width={60} height={37} />
                </Link>
            </div>

            {/* Navigation */}
            <div className="flex-1 overflow-y-auto py-3">
                <nav className="grid items-start px-3 text-sm font-medium">
                    {sections.map((section, sIdx) => (
                        <div key={sIdx} className={sIdx > 0 ? "mt-4" : ""}>
                            {section.label && (
                                <span className="text-[11px] uppercase tracking-[0.06em] text-sidebar-foreground/60 px-3 mb-1.5 block font-semibold">
                                    {section.label}
                                </span>
                            )}
                            {section.items.map((item, index) => (
                                <SidebarItem key={index} item={item} lang={lang} pathname={pathname} onLinkClick={onLinkClick} />
                            ))}
                        </div>
                    ))}
                </nav>
            </div>

            {/* Bottom pinned items */}
            {bottomItems.length > 0 && (
                <div className="border-t border-sidebar-border px-3 py-3 shrink-0">
                    <nav className="grid items-start text-sm font-medium">
                        {bottomItems.map((item, index) => (
                            <SidebarItem key={index} item={item} lang={lang} pathname={pathname} onLinkClick={onLinkClick} />
                        ))}
                    </nav>
                </div>
            )}

            {/* Footer */}
            <div className="border-t border-sidebar-border px-4 py-3 shrink-0">
                <p className="text-[11px] text-sidebar-foreground/60 text-center leading-relaxed">
                    {t.footer}
                </p>
            </div>
        </div>
    );
}

function SidebarItem({ item, lang, pathname, onLinkClick }: { item: NavItem, lang: string, pathname: string, onLinkClick?: () => void }) {
    const localizedHref = `/${lang}${item.href}`;
    const isActive = pathname === localizedHref || (item.children && item.children.some(child => pathname === `/${lang}${child.href}`));

    if (item.children) {
        return (
            <div className="w-full">
                <Link
                    href={localizedHref}
                    onClick={onLinkClick}
                    className={clsx(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2 transition-all",
                        isActive ? "bg-sidebar-accent text-sidebar-primary font-medium" : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
                    )}
                >
                    <item.icon className="h-4 w-4" />
                    {item.title}
                    {item.unreadBadge && <SidebarUnreadBadge />}
                </Link>
                <div className="pl-6 space-y-0.5 mt-0.5">
                    {item.children.map((child, index) => {
                        const childHref = `/${lang}${child.href}`;
                        const isChildActive = pathname === childHref;
                        return (
                            <Link
                                key={index}
                                href={childHref}
                                onClick={onLinkClick}
                                className={clsx(
                                    "flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition-all",
                                    isChildActive ? "text-sidebar-primary font-medium bg-sidebar-accent/50" : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/30"
                                )}
                            >
                                {child.icon && <child.icon className="h-3.5 w-3.5" />}
                                {child.title}
                            </Link>
                        )
                    })}
                </div>
            </div>
        )
    }

    return (
        <Link
            href={localizedHref}
            onClick={onLinkClick}
            className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2 transition-all",
                isActive ? "bg-sidebar-accent text-sidebar-primary font-medium" : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50"
            )}
        >
            <item.icon className="h-4 w-4" />
            {item.title}
            {item.unreadBadge && <SidebarUnreadBadge />}
        </Link>
    );
}
