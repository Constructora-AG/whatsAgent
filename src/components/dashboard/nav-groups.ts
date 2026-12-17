import type { LucideIcon } from 'lucide-react';
import {
    House,
    MessagesSquare,
    Bot,
    KeyRound,
    UsersRound,
    Settings,
    Inbox,
    UserRound,
    Megaphone,
} from 'lucide-react';
import type { SidebarDict, TagData, ChannelInboxData } from './sidebar';

/**
 * Menú en dos niveles: la barra de íconos muestra los grupos y el panel lateral
 * las subsecciones del grupo activo. Lo comparten la barra de escritorio y el
 * menú del móvil.
 */

export interface NavLink {
    title: string;
    /** Ruta sin el prefijo de idioma; puede llevar query string. */
    href: string;
    /** Color de etiqueta: se pinta como punto en lugar de ícono. */
    dot?: string;
    /** Vista de la bandeja: contador que se muestra al lado (ver /api/conversations/counts). */
    countKey?: 'mine' | 'unanswered' | 'unassigned' | 'ai' | 'docs' | 'all' | 'resolved';
    /** Contador en ámbar cuando hay pendientes. */
    countTone?: 'warn';
    /** Se oculta mientras el contador esté en 0. */
    hideWhenEmpty?: boolean;
}

export interface NavSection {
    label?: string;
    links: NavLink[];
}

export interface NavGroup {
    key: string;
    title: string;
    href: string;
    icon: LucideIcon;
    /** Rutas que activan el grupo (prefijos, sin idioma). */
    match: string[];
    exact?: boolean;
    unreadBadge?: boolean;
    sections: NavSection[];
    /** Va abajo en la barra de íconos. */
    bottom?: boolean;
}

export type NavRole = 'company' | 'supervisor' | 'agent';

function conversationSections(
    t: SidebarDict,
    base: string,
    role: NavRole,
    channels: ChannelInboxData[] = [],
    tags: TagData[] = [],
): NavSection[] {
    const views: NavLink[] = [
        { title: t.mine ?? 'Mías', href: `${base}?filter=mine`, countKey: 'mine' },
        { title: t.unanswered ?? 'Sin responder', href: `${base}?filter=unanswered`, countKey: 'unanswered', countTone: 'warn' },
    ];
    if (role !== 'agent') {
        views.push(
            { title: t.unassigned ?? 'Sin asignar', href: `${base}?filter=unassigned`, countKey: 'unassigned', countTone: 'warn' },
            { title: t.byAi ?? 'Atendidas por IA', href: `${base}?filter=ai`, countKey: 'ai' },
            { title: 'Documentos por revisar', href: `${base}?filter=docs`, countKey: 'docs', countTone: 'warn', hideWhenEmpty: true },
            { title: t.all, href: `${base}?filter=all`, countKey: 'all' },
        );
    }
    views.push({ title: t.resolved ?? 'Finalizadas', href: `${base}?filter=resolved` });

    const sections: NavSection[] = [{ links: views }];
    if (channels.length >= 2) {
        sections.push({
            label: t.numbers ?? 'Números',
            links: channels.map((ch) => ({ title: ch.label, href: `${base}?channel=${ch.id}` })),
        });
    }
    const sidebarTags = tags.filter((tg) => tg.showInSidebar);
    if (sidebarTags.length) {
        sections.push({
            label: t.labels ?? 'Etiquetas',
            links: sidebarTags.map((tg) => ({ title: tg.name, href: `${base}?filter=all&tag=${tg.id}`, dot: tg.color })),
        });
    }
    return sections;
}

export function buildNavGroups(
    role: NavRole,
    t: SidebarDict,
    channels?: ChannelInboxData[],
    tags?: TagData[],
): NavGroup[] {
    if (role === 'agent') {
        return [
            {
                key: 'inbox',
                title: t.inbox,
                href: '/agent',
                icon: Inbox,
                match: ['/agent'],
                exact: true,
                unreadBadge: true,
                sections: conversationSections(t, '/agent', role, channels, tags),
            },
            {
                key: 'profile',
                title: t.myProfile,
                href: '/agent/profile',
                icon: UserRound,
                match: ['/agent/profile'],
                sections: [{ links: [{ title: t.myProfile, href: '/agent/profile' }] }],
            },
        ];
    }

    const conversations: NavGroup = {
        key: 'conversations',
        title: t.conversations,
        href: '/company/conversations',
        icon: MessagesSquare,
        match: ['/company/conversations'],
        unreadBadge: true,
        sections: conversationSections(t, '/company/conversations', role, channels, tags),
    };
    const team: NavGroup = {
        key: 'team',
        title: t.team,
        href: '/company/agents',
        icon: UsersRound,
        match: ['/company/agents', '/company/profile'],
        sections: [
            {
                links: [
                    { title: t.team, href: '/company/agents' },
                    { title: t.myProfile, href: '/company/profile' },
                ],
            },
        ],
    };

    if (role === 'supervisor') return [conversations, team];

    return [
        {
            key: 'home',
            title: t.dashboard,
            href: '/company',
            icon: House,
            match: ['/company'],
            exact: true,
            sections: [{ links: [{ title: t.overview ?? 'Resumen', href: '/company' }] }],
        },
        conversations,
        {
            key: 'broadcasts',
            title: 'Difusiones',
            href: '/company/broadcasts',
            icon: Megaphone,
            match: ['/company/broadcasts'],
            sections: [
                {
                    links: [
                        { title: 'Envíos', href: '/company/broadcasts?tab=sent' },
                        { title: 'Listas', href: '/company/broadcasts?tab=lists' },
                    ],
                },
            ],
        },
        {
            key: 'agents',
            title: t.aiAgents,
            href: '/company/ai-agents',
            icon: Bot,
            match: ['/company/ai-agents'],
            sections: [
                {
                    links: [
                        { title: t.myAgents ?? 'Mis agentes', href: '/company/ai-agents' },
                        { title: t.newAgent ?? 'Crear agente', href: '/company/ai-agents/new' },
                    ],
                },
            ],
        },
        {
            key: 'store',
            title: t.storeShort ?? 'IA',
            href: '/company/integrations',
            icon: KeyRound,
            match: ['/company/integrations'],
            sections: [{ links: [{ title: t.store, href: '/company/integrations' }] }],
        },
        team,
        {
            key: 'settings',
            title: t.settings,
            href: '/company/settings',
            icon: Settings,
            match: ['/company/settings'],
            bottom: true,
            sections: [
                {
                    links: [
                        { title: t.general ?? 'General', href: '/company/settings?tab=general' },
                        { title: 'WhatsApp', href: '/company/settings?tab=channels' },
                        { title: t.templates ?? 'Plantillas', href: '/company/settings?tab=templates' },
                        { title: t.labels ?? 'Etiquetas', href: '/company/settings?tab=tags' },
                    ],
                },
            ],
        },
    ];
}

/** Grupo activo según la ruta (sin idioma). */
export function activeGroup(groups: NavGroup[], path: string): NavGroup | undefined {
    let best: NavGroup | undefined;
    let bestLen = -1;
    for (const g of groups) {
        for (const m of g.match) {
            const hit = g.exact ? path === m : path === m || path.startsWith(`${m}/`);
            if (hit && m.length > bestLen) {
                best = g;
                bestLen = m.length;
            }
        }
    }
    return best;
}

/**
 * ¿El enlace corresponde a la página actual? Compara ruta y, si el enlace trae
 * query string, cada parámetro. `defaults` resuelve el parámetro que la página
 * asume cuando no viene en la URL (p. ej. la bandeja abre en "Mías").
 */
export function isLinkActive(href: string, path: string, search: URLSearchParams, defaults: Record<string, string> = {}): boolean {
    const [hPath, hQuery] = href.split('?');
    if (hPath !== path) return false;
    if (!hQuery) return true;
    const want = new URLSearchParams(hQuery);
    for (const [k, v] of want.entries()) {
        const have = search.get(k) ?? defaults[k];
        if (have !== v) return false;
    }
    // Un enlace sin `tag`/`channel` no queda activo si la URL filtra por uno.
    for (const extra of ['tag', 'channel']) {
        if (!want.has(extra) && search.has(extra)) return false;
    }
    return true;
}
