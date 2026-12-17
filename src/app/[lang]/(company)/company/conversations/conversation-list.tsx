'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ContactAvatar } from '@/components/contact-avatar';
import { Badge } from '@/components/ui/badge';
import { Instagram, Phone, Globe, Bot, FileWarning, Search, X } from 'lucide-react';
import { UnreadDot } from './unread-dot';
import { ConversationListActions } from './conversation-list-actions';
import { useDictionary } from '@/lib/i18n-context';

interface ConversationItem {
    id: string;
    status: string;
    contact: { name: string | null; phone: string } | null;
    channel: { type: string; configJson?: { label?: string; phoneDisplay?: string } | null } | null;
    messages: { content: string; createdAt: string | Date }[];
    assignedAgents: { id: string; name: string | null }[];
    handledByAiAgent?: { id: string; name: string } | null;
    documentPendingAt?: string | Date | null;
}

interface ConversationListProps {
    conversations: ConversationItem[];
    selectedId?: string;
    filter: string;
    isAgent: boolean;
    tag?: string;
    agent?: string;
    channel?: string;
    /** Con un solo número conectado la etiqueta del canal no aporta nada. */
    showChannel?: boolean;
    /** Controles extra bajo el buscador (p. ej. el filtro por asesor). */
    toolbar?: ReactNode;
}

const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Hoy → hora; ayer → «Ayer»; esta semana → día; antes → fecha corta. */
function formatWhen(value: string | Date) {
    const date = new Date(value);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = 24 * 60 * 60 * 1000;
    const ts = date.getTime();
    if (ts >= startOfToday) return date.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    if (ts >= startOfToday - day) return 'Ayer';
    if (ts >= startOfToday - 6 * day) {
        const weekday = date.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '');
        return weekday.charAt(0).toUpperCase() + weekday.slice(1);
    }
    return date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
}

export function ConversationList({ conversations, selectedId, filter, isAgent, tag, agent, channel, showChannel = true, toolbar }: ConversationListProps) {
    const dict = useDictionary();
    const t = dict.conversations || {};
    const [query, setQuery] = useState('');

    const visible = useMemo(() => {
        const q = normalize(query.trim());
        if (!q) return conversations;
        const digits = q.replace(/\D/g, '');
        return conversations.filter((conv) => {
            const name = normalize(conv.contact?.name || '');
            const phone = (conv.contact?.phone || '').replace(/\D/g, '');
            const last = normalize(conv.messages[0]?.content || '');
            return name.includes(q) || last.includes(q) || (digits.length >= 3 && phone.includes(digits));
        });
    }, [conversations, query]);

    // Preserve the active filters (tag, agent, number) when opening a conversation.
    const buildHref = (conversationId: string) => {
        const qs = new URLSearchParams();
        if (filter) qs.set('filter', filter);
        if (tag) qs.set('tag', tag);
        if (agent) qs.set('agent', agent);
        if (channel) qs.set('channel', channel);
        qs.set('conversationId', conversationId);
        return `?${qs.toString()}`;
    };

    return (
        <>
        <div className="px-5 pt-2 pb-4 border-b border-[#EFEFEB] space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                    type="text"
                    inputMode="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
                    placeholder={t.searchPlaceholder || 'Buscar por nombre, teléfono o mensaje'}
                    aria-label="Buscar conversaciones"
                    className="h-11 w-full rounded-full border border-transparent bg-[#F6F6F3] pl-10 pr-10 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-[#DFE0DA] focus:bg-white focus:ring-4 focus:ring-primary/10"
                />
                {query && (
                    <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-[#EFEFEB] hover:text-foreground"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>
            {toolbar}
        </div>
        <div className="flex-1 overflow-auto py-2">
            {conversations.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground px-4 space-y-2">
                    <p className="font-medium">{t.noConversations}</p>
                    <p className="text-xs opacity-70">{t.conversationsAppearHere}</p>
                </div>
            ) : visible.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground px-4 space-y-2">
                    <p className="font-medium text-foreground">Nada coincide con «{query.trim()}»</p>
                    <p className="text-xs">La búsqueda revisa las conversaciones de esta vista.</p>
                </div>
            ) : (
                visible.map((conv) => {
                    const lastMsg = conv.messages[0];
                    const isActive = conv.id === selectedId;
                    const channelBadge = showChannel && conv.channel?.type;
                    const hasMeta = Boolean(channelBadge || conv.documentPendingAt || conv.handledByAiAgent || conv.assignedAgents?.length);
                    return (
                        <Link
                            key={conv.id}
                            href={buildHref(conv.id)}
                            className={cn(
                                "relative group mx-2 my-0.5 flex items-start gap-3 rounded-2xl px-3 py-3 hover:bg-[#F6F6F3] transition-colors",
                                !isActive && conv.documentPendingAt && "bg-amber-50/70 hover:bg-amber-50",
                                isActive && "bg-[#F7F8E6] hover:bg-[#F7F8E6]"
                            )}
                        >
                            <UnreadDot conversationId={conv.id} />
                            <ContactAvatar
                                name={conv.contact?.name}
                                phone={conv.contact?.phone}
                            />
                            <div className="flex-1 overflow-hidden">
                                <div className="flex items-center justify-between mb-0.5">
                                    <span className="font-semibold text-sm truncate text-foreground">{conv.contact?.name || conv.contact?.phone || t.unknownUser}</span>
                                    <div className="flex items-center gap-1 ml-2">
                                        <span className="text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
                                            {lastMsg ? formatWhen(lastMsg.createdAt) : ''}
                                        </span>
                                        <ConversationListActions conversationId={conv.id} status={conv.status} isAgent={isAgent} />
                                    </div>
                                </div>
                                <p className={cn("text-sm text-muted-foreground truncate", hasMeta && "mb-2")}>
                                    {lastMsg?.content || t.newConversation}
                                </p>
                                {hasMeta && (
                                <div className="flex gap-2 flex-wrap items-center">
                                    {!channelBadge ? null : conv.channel?.type === 'INSTAGRAM' ? (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-[#FBCFE8] text-[#BE185D] bg-[#FDF2F8] font-normal flex items-center gap-1">
                                            <Instagram className="h-3 w-3" /> Instagram
                                        </Badge>
                                    ) : conv.channel?.type === 'WHATSAPP' ? (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-transparent rounded-full text-[#15803D] bg-[#ECFDF3] font-normal flex items-center gap-1 max-w-[160px] px-1.5">
                                            <Phone className="h-3 w-3 shrink-0" />
                                            <span className="truncate">{conv.channel.configJson?.label?.trim() || conv.channel.configJson?.phoneDisplay || 'WhatsApp'}</span>
                                        </Badge>
                                    ) : conv.channel?.type === 'WEB_CHAT' ? (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-[#E2E79A] text-primary bg-[#F7F8E6] font-normal flex items-center gap-1">
                                            <Globe className="h-3 w-3" /> Web Chat
                                        </Badge>
                                    ) : conv.channel?.type ? (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-[#DFE0DA] text-muted-foreground font-normal">
                                            {conv.channel.type}
                                        </Badge>
                                    ) : null}
                                    {conv.documentPendingAt && (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-transparent rounded-full text-[#B45309] bg-[#FEF3C7] font-medium flex items-center gap-1 px-1.5">
                                            <FileWarning className="h-3 w-3" /> {t.docPendingBadge || 'Doc. por revisar'}
                                        </Badge>
                                    )}
                                    {conv.handledByAiAgent && (
                                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-transparent rounded-full text-[#5C6106] bg-[#EFF2C4] font-normal flex items-center gap-1 px-1.5">
                                            <Bot className="h-3 w-3" /> {conv.handledByAiAgent.name}
                                        </Badge>
                                    )}
                                    {conv.assignedAgents && conv.assignedAgents.length > 0 && (
                                        <div className="flex -space-x-2">
                                            {conv.assignedAgents.slice(0, 3).map(agent => (
                                                <Avatar key={agent.id} className="h-5 w-5 border-2 border-white ring-1 ring-[#EFEFEB]">
                                                    <AvatarFallback className="text-[9px] font-medium bg-[#EFF2C4] text-[#5C6106]">
                                                        {agent.name?.[0]?.toUpperCase() || 'A'}
                                                    </AvatarFallback>
                                                </Avatar>
                                            ))}
                                            {conv.assignedAgents.length > 3 && (
                                                <div className="h-5 w-5 rounded-full bg-[#F2F2EF] border-2 border-white flex items-center justify-center ring-1 ring-[#EFEFEB]">
                                                    <span className="text-[8px] font-medium text-muted-foreground">+{conv.assignedAgents.length - 3}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                                )}
                            </div>
                        </Link>
                    );
                })
            )}
        </div>
        </>
    );
}
