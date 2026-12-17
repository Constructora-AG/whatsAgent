import { auth } from '@/auth';
import { prisma } from '@/lib/prisma'; // force re-sync after client generation

import { ContactAvatar } from "@/components/contact-avatar";
import { Badge } from "@/components/ui/badge";
import { Instagram, Phone, Globe, CheckCircle2, MessageSquare, MessagesSquare, ArrowLeft, Bot, FileWarning, Clock, UserRoundX, ChevronRight, Inbox } from "lucide-react";
import { CARD, CARD_HOVER } from "@/lib/ui-surface";
import Link from 'next/link';
import { cn } from "@/lib/utils";
import ChatInput from './chat-input';
import { MessageList } from './message-list';
import { Role, ChannelType } from '@prisma/client';
import { getDictionary } from '@/lib/dictionary';
import type { Locale } from '@/lib/dictionary';

import { CollapsibleRightSidebar } from './collapsible-right-sidebar';
import { ConversationsRealtimeWrapper } from './conversations-realtime-wrapper';
import { WindowTimer } from './window-timer';
import { CapturingBadge } from './capturing-badge';
import { DocumentReviewBadge } from './document-review-badge';
import { ConversationList } from './conversation-list';
import { NewConversationButton } from './new-conversation-button';
import { ReopenBanner } from './reopen-banner';
import { ScrollableTabs } from './scrollable-tabs';
import { AgentFilter } from './agent-filter';
import { getConversationCounts } from '@/lib/conversation-counts';

// Server Component receiving searchParams
export default async function ConversationsPage({
    searchParams,
    params: routeParams,
}: {
    searchParams: Promise<{ conversationId?: string; filter?: string; tag?: string; agent?: string; channel?: string }>;
    params: Promise<{ lang: string }>;
}) {
    const session = await auth();
    if (!session?.user?.companyId) return null;
    const userId = session.user.id;
    const userRole = session.user.role;
    const isAgent = userRole === Role.AGENT;

    const params = await searchParams;
    const selectedId = params?.conversationId;
    // Force 'mine' filter for agents if they try to access others, or default to 'mine'
    let filter = params?.filter || 'mine';
    const tag = params?.tag;
    // Channel filter: narrow the inbox to a single WhatsApp number.
    const channelFilter = params?.channel;
    // Agent filter (admins & supervisors only): narrow the list to one agent's conversations.
    const agentFilter = !isAgent ? params?.agent : undefined;

    if (isAgent && filter !== 'mine' && filter !== 'resolved' && filter !== 'unanswered') {
        filter = 'mine';
    }

    const { lang } = await routeParams;
    const dict = await getDictionary(lang as Locale);
    const t = dict.conversations || {};

    // Fetch Tags for Selector
    const companyTags = await prisma.tag.findMany({
        where: { companyId: session.user.companyId },
        orderBy: { name: 'asc' }
    });

    // --- 1. Contadores de las vistas (los mismos que muestra el panel) ---
    const { mine: mineCount, unanswered: unansweredCount, unassigned: unassignedCount, all: allCount, resolved: resolvedCount, ai: aiCount, docs: docsCount } =
        await getConversationCounts({ companyId: session.user.companyId, userId, isAgent, channelId: channelFilter });

    // --- 2. Fetch Filtered Conversations ---
    const where: any = {
        companyId: session.user.companyId,
        isTest: false,
        status: filter === 'resolved' ? 'RESOLVED' : 'OPEN'
    };

    if (filter === 'resolved') {
        if (isAgent) {
            where.assignedAgents = { some: { id: userId } };
        }
    } else if (filter === 'mine') {
        where.assignedAgents = { some: { id: userId } };
    } else if (filter === 'unanswered') {
        // Scope to the user's accessible OPEN conversations; the INBOUND-last
        // filtering is applied below on the fetched results.
        if (isAgent) where.assignedAgents = { some: { id: userId } };
    } else if (filter === 'unassigned' && !isAgent) {
        where.assignedAgents = { none: {} };
        where.handledByAiAgentId = null;
    } else if (filter === 'ai' && !isAgent) {
        where.handledByAiAgentId = { not: null };
    } else if (filter === 'docs' && !isAgent) {
        where.documentPendingAt = { not: null };
    } else if (isAgent) {
        // Fallback safety: always filter by mine for agents
        where.assignedAgents = { some: { id: userId } };
    }

    if (tag) {
        where.tags = {
            some: {
                id: tag
            }
        };
    }

    // Number-divided inbox: only show conversations on the selected WhatsApp
    // number. `where` already scopes by companyId, so a foreign channelId is safe.
    if (channelFilter) {
        where.channelId = channelFilter;
    }

    // When an admin/supervisor filters by a specific agent, scope the list to
    // that agent's assigned conversations regardless of the mine/unassigned tab.
    if (agentFilter) {
        where.assignedAgents = { some: { id: agentFilter } };
        delete where.handledByAiAgentId;
    }

    let conversations = await prisma.conversation.findMany({
        where,
        include: {
            messages: {
                orderBy: { createdAt: 'desc' },
                take: 1
            },
            contact: true,
            assignedAgents: true,
            handledByAiAgent: { select: { id: true, name: true } },
            channel: true
        },
        // Por el último mensaje: asignar o etiquetar no debe reordenar la bandeja.
        orderBy: {
            lastMessageAt: 'desc'
        }
    });

    // Mismo criterio que la fecha visible en la lista: el último mensaje real.
    const lastActivity = (c: (typeof conversations)[number]) =>
        new Date(c.messages[0]?.createdAt ?? c.lastMessageAt).getTime();
    conversations.sort((a, b) => lastActivity(b) - lastActivity(a));

    // "Sin responder": keep only conversations whose last message is INBOUND.
    if (filter === 'unanswered') {
        conversations = conversations.filter((c) => c.messages[0]?.direction === 'INBOUND');
    }


    // --- 3. Fetch Selected Conversation Data ---
    let selectedConversation = null;
    let messages: any[] = [];
    const companyAgents = await prisma.user.findMany({
        where: {
            companyId: session.user.companyId,
            active: true,
            role: { in: [Role.AGENT, Role.SUPERVISOR, Role.COMPANY_ADMIN] } // Show Admins/Supervisors too so they can be assigned manually
        },
        select: { id: true, name: true, email: true }
    });

    // Fetch contacts for "New conversation" button
    const contactsForTemplate = await prisma.contact.findMany({
        where: { companyId: session.user.companyId, phone: { not: '__playground__' } },
        select: { id: true, name: true, phone: true },
        orderBy: { name: 'asc' },
        take: 200,
    });

    if (selectedId) {
        // Enforce ownership check for agents
        const conversationCheck = await prisma.conversation.findUnique({
            where: { id: selectedId },
            include: { assignedAgents: true }
        });

        if (conversationCheck) {
            const isAssigned = conversationCheck.assignedAgents.some(a => a.id === userId);
            if (!isAgent || isAssigned) {
                const [convData, capturedData] = await Promise.all([
                    prisma.conversation.findUnique({
                        where: { id: selectedId },
                        include: {
                            contact: true,
                            messages: {
                                orderBy: { createdAt: 'asc' }
                            },
                            assignedAgents: true,
                            handledByAiAgent: { select: { id: true, name: true } },
                            tags: true,
                            channel: true,
                            insights: {
                                orderBy: { createdAt: 'desc' },
                                take: 1,
                            },
                        }
                    }),
                    prisma.capturedData.findMany({
                        where: { conversationId: selectedId },
                        orderBy: { createdAt: 'asc' },
                    }).catch(() => []),
                ]);
                if (convData) {
                    selectedConversation = { ...convData, capturedData };
                    messages = convData.messages;
                }
            }
        }
    }

    const VIEW_TITLES: Record<string, string> = {
        mine: t.mine || 'Mías',
        unanswered: t.unanswered || 'Sin responder',
        unassigned: t.unassigned || 'Sin asignar',
        ai: 'Atendidas por IA',
        docs: 'Documentos por revisar',
        all: t.all || 'Todas',
        resolved: t.finished || 'Finalizadas',
    };
    const viewTitle = VIEW_TITLES[filter] ?? VIEW_TITLES.all;
    // Con un solo número de WhatsApp, la etiqueta del número en cada conversación sobra.
    const connectedChannels = await prisma.channel.count({ where: { companyId: session.user.companyId, status: 'CONNECTED' } });

    const hasSelection = !!selectedConversation;
    const backToListHref = (() => {
        const qs = new URLSearchParams();
        if (filter) qs.set('filter', filter);
        if (tag) qs.set('tag', tag);
        if (agentFilter) qs.set('agent', agentFilter);
        if (channelFilter) qs.set('channel', channelFilter);
        const query = qs.toString();
        return `/${lang}/company/conversations${query ? `?${query}` : ''}`;
    })();

    // Build a tab href that keeps the active number (channel) and tag filters,
    // so switching tabs never reverts to "all numbers".
    const tabHref = (f: string) => {
        const qs = new URLSearchParams();
        qs.set('filter', f);
        if (tag) qs.set('tag', tag);
        if (channelFilter) qs.set('channel', channelFilter);
        return `?${qs.toString()}`;
    };

    return (
        <ConversationsRealtimeWrapper>
        <div className={cn(CARD, "flex h-[calc(100dvh-6rem)] flex-col overflow-hidden md:flex-row lg:h-[calc(100dvh-8rem)]")}>
            {/* Sidebar List — hidden on mobile when a conversation is selected */}
            <div className={cn(
                "w-full md:w-[300px] xl:w-[340px] 2xl:w-[380px] shrink-0 border-r border-[#EFEFEB] flex-col bg-white",
                hasSelection ? "hidden md:flex" : "flex"
            )}>
                {/* Header & Tabs */}
                <div>
                    <div className="px-5 pt-5 pb-3 flex items-center justify-between">
                        <div className="min-w-0">
                            <p className="text-xs font-medium text-muted-foreground">{t.title}</p>
                            <h2 className="mt-0.5 flex items-baseline gap-2 text-[19px] font-bold tracking-[-0.01em] text-foreground">
                                <span className="truncate">{viewTitle}</span>
                                <span className="text-sm font-medium tabular-nums text-muted-foreground">{conversations.length}</span>
                            </h2>
                        </div>
                        <NewConversationButton contacts={contactsForTemplate} lang={lang} />
                    </div>
                    {/* Pestañas: solo sin el panel lateral (por debajo de lg); arriba las vistas viven en el panel. */}
                    <div className="lg:hidden">
                    <ScrollableTabs>
                        <Link
                            href={tabHref('mine')}
                            className={cn(
                                "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                filter === 'mine' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                            )}
                        >
                            {t.mine} <Badge variant="secondary" className="px-1 py-0 h-4 min-w-[16px] justify-center bg-[#F2F2EF] text-muted-foreground text-[10px] rounded-full">{mineCount}</Badge>
                        </Link>
                        <Link
                            href={tabHref('unanswered')}
                            className={cn(
                                "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                filter === 'unanswered' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                            )}
                        >
                            {t.unanswered || 'Sin responder'} <Badge variant="secondary" className={cn("px-1 py-0 h-4 min-w-[16px] justify-center text-[10px] rounded-full", unansweredCount > 0 ? "bg-[#FEF3C7] text-[#B45309]" : "bg-[#F2F2EF] text-muted-foreground")}>{unansweredCount}</Badge>
                        </Link>
                        {!isAgent && (
                            <>
                                <Link
                                    href={tabHref('unassigned')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                        filter === 'unassigned' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                                    )}
                                >
                                    {t.unassigned} <Badge variant="secondary" className="px-1 py-0 h-4 min-w-[16px] justify-center bg-[#F2F2EF] text-muted-foreground text-[10px] rounded-full">{unassignedCount}</Badge>
                                </Link>
                                <Link
                                    href={tabHref('ai')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                        filter === 'ai' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                                    )}
                                >
                                    <Bot className="h-3.5 w-3.5" />
                                    {t.aiAgent || 'Agente IA'} <Badge variant="secondary" className={cn("px-1 py-0 h-4 min-w-[16px] justify-center text-[10px] rounded-full", aiCount > 0 ? "bg-[#EFF2C4] text-[#5C6106]" : "bg-[#F2F2EF] text-muted-foreground")}>{aiCount}</Badge>
                                </Link>
                                <Link
                                    href={tabHref('docs')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                        filter === 'docs' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                                    )}
                                >
                                    <FileWarning className="h-3.5 w-3.5" />
                                    {t.docsTab || 'Docs por revisar'} <Badge variant="secondary" className={cn("px-1 py-0 h-4 min-w-[16px] justify-center text-[10px] rounded-full", docsCount > 0 ? "bg-[#FEF3C7] text-[#B45309]" : "bg-[#F2F2EF] text-muted-foreground")}>{docsCount}</Badge>
                                </Link>
                                <Link
                                    href={tabHref('all')}
                                    className={cn(
                                        "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                        filter === 'all' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                                    )}
                                >
                                    {t.all} <Badge variant="secondary" className="px-1 py-0 h-4 min-w-[16px] justify-center bg-[#F2F2EF] text-muted-foreground text-[10px] rounded-full">{allCount}</Badge>
                                </Link>
                            </>
                        )}
                        <Link
                            href={tabHref('resolved')}
                            className={cn(
                                "px-3 py-1.5 rounded-full text-xs whitespace-nowrap flex items-center gap-1.5 transition-colors",
                                filter === 'resolved' ? "bg-[#F7F8E6] text-primary font-semibold" : "text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground"
                            )}
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.finished} <Badge variant="secondary" className="px-1 py-0 h-4 min-w-[16px] justify-center bg-[#F2F2EF] text-muted-foreground text-[10px] rounded-full">{resolvedCount}</Badge>
                        </Link>
                    </ScrollableTabs>
                    </div>
                </div>

                <ConversationList
                    conversations={conversations as any}
                    selectedId={selectedId}
                    filter={filter}
                    isAgent={isAgent}
                    tag={tag}
                    agent={agentFilter}
                    showChannel={connectedChannels >= 2}
                    toolbar={!isAgent && companyAgents.length > 0 ? (
                        <AgentFilter agents={companyAgents} selected={agentFilter} />
                    ) : null}
                    channel={channelFilter}
                />
            </div>

            {/* Main Area (Chat or Welcome) — hidden on mobile when no conversation is selected */}
            <div className={cn(
                "flex-1 flex-col bg-white min-w-0",
                hasSelection ? "flex" : "hidden md:flex"
            )}>
                {selectedConversation ? (
                    <>
                        {/* Chat Header */}
                        <div className="h-[72px] border-b border-[#EFEFEB] flex items-center px-3 sm:px-6 bg-white justify-between sticky top-0 z-10 gap-2">
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                <Link
                                    href={backToListHref}
                                    className="md:hidden shrink-0 -ml-1 p-2 rounded-md hover:bg-muted text-foreground"
                                    aria-label="Volver a la lista"
                                >
                                    <ArrowLeft className="h-5 w-5" />
                                </Link>
                                <ContactAvatar
                                    name={selectedConversation.contact?.name}
                                    phone={selectedConversation.contact?.phone}
                                    imageUrl={selectedConversation.contact?.imageUrl}
                                    className="h-9 w-9 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                    <h3 className="font-semibold text-[15px] text-foreground truncate">{selectedConversation.contact?.name}</h3>
                                    <div className="mt-0.5 flex min-w-0 items-center gap-2">
                                        {selectedConversation.channel?.type === ChannelType.INSTAGRAM ? (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 border-[#FBCFE8] text-[#BE185D] bg-[#FDF2F8] flex items-center gap-1">
                                                <Instagram className="h-3 w-3" /> Instagram
                                            </Badge>
                                        ) : selectedConversation.channel?.type === ChannelType.MESSENGER ? (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 border-[#E2E79A] text-primary bg-[#F7F8E6] flex items-center gap-1">
                                                <MessageSquare className="h-3 w-3" /> Messenger
                                            </Badge>
                                        ) : selectedConversation.channel?.type === ChannelType.WHATSAPP ? (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 border-transparent rounded-full text-[#15803D] bg-[#ECFDF3] flex items-center gap-1 px-1.5">
                                                <Phone className="h-3 w-3" /> WhatsApp
                                            </Badge>
                                        ) : selectedConversation.channel?.type === ChannelType.WEB_CHAT ? (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 border-[#E2E79A] text-primary bg-[#F7F8E6] flex items-center gap-1">
                                                <Globe className="h-3 w-3" /> Web Chat
                                            </Badge>
                                        ) : selectedConversation.channel?.type ? (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1">{selectedConversation.channel.type}</Badge>
                                        ) : null}
                                        {selectedConversation.channel?.type !== ChannelType.WEB_CHAT && (
                                            <p className="truncate text-xs text-muted-foreground">{selectedConversation.contact?.phone}</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                                <DocumentReviewBadge
                                    conversationId={selectedConversation.id}
                                    pendingSince={selectedConversation.documentPendingAt?.toISOString() ?? null}
                                />
                                <CapturingBadge conversationId={selectedConversation.id} />
                                {selectedConversation.channel?.type !== ChannelType.WEB_CHAT && (
                                    <WindowTimer conversationId={selectedConversation.id} />
                                )}
                            </div>
                        </div>


                        {/* Messages */}
                        <MessageList messages={messages} />

                        {/* Input Area */}
                        {selectedConversation.status === 'RESOLVED' ? (
                            <ReopenBanner conversationId={selectedConversation.id} />
                        ) : (
                            <div className="p-3 sm:p-4 bg-white border-t border-[#EFEFEB] sticky bottom-0 z-10" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
                                <ChatInput
                                conversationId={selectedConversation.id}
                                channelType={selectedConversation.channel?.type}
                                channelId={selectedConversation.channelId}
                                contactId={selectedConversation.contactId}
                            />
                            </div>
                        )}
                    </>
                ) : (
                    // --- Sin conversación abierta ---
                    <div className="flex flex-1 items-center justify-center overflow-auto bg-[#FAFAF8] p-8 md:p-12">
                        <div className="w-full max-w-[560px] text-center">
                            <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] bg-[#F7F8E6] text-primary">
                                <MessagesSquare className="h-9 w-9" strokeWidth={1.5} fill="currentColor" fillOpacity={0.12} />
                            </span>
                            <h1 className="mt-6 text-[22px] font-bold tracking-[-0.01em] text-foreground">
                                {(t.emptyTitle || '¡Hola, {name}!').replace('{name}', (session.user.name || '').split(' ')[0])}
                            </h1>
                            <p className="mx-auto mt-2 max-w-[44ch] text-sm leading-relaxed text-muted-foreground">
                                {isAgent ? t.emptyDescAgent : t.emptyDesc}
                            </p>
                            <div className={cn("mt-8 grid gap-3 text-left", isAgent ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
                                {[
                                    { href: tabHref('mine'), icon: Inbox, label: t.mine, value: mineCount, tone: 'bg-[#F7F8E6] text-primary' },
                                    { href: tabHref('unanswered'), icon: Clock, label: t.unanswered || 'Sin responder', value: unansweredCount, tone: 'bg-[#FEF3C7] text-[#B45309]' },
                                    ...(!isAgent ? [{ href: tabHref('unassigned'), icon: UserRoundX, label: t.unassigned, value: unassignedCount, tone: 'bg-[#EFEFEF] text-[#6A6969]' }] : []),
                                ].map(({ href, icon: Icon, label, value, tone }) => (
                                    <Link key={label} href={href} className={cn(CARD, CARD_HOVER, "group flex flex-col gap-4 p-5")}>
                                        <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl", tone)}>
                                            <Icon className="h-5 w-5" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                                        </span>
                                        <span>
                                            <span className="block text-2xl font-bold tabular-nums text-foreground">{value}</span>
                                            <span className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground group-hover:text-primary">
                                                {label}
                                                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                            </span>
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Context Sidebar (collapsible) */}
            {
                selectedConversation && (
                    <CollapsibleRightSidebar
                        conversation={selectedConversation}
                        companyTags={companyTags}
                        companyAgents={companyAgents}
                        isAgent={isAgent}
                        insight={(selectedConversation as any).insights?.[0] || null}
                    />
                )
            }
        </div >
        </ConversationsRealtimeWrapper>
    );
}
