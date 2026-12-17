import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { ChannelType, ChannelStatus, Role } from '@prisma/client';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Building2, Plug, Tag, FileText, ChevronRight } from "lucide-react";
import { TagsSection } from "./tags-section";
import { TemplatesSection } from "./templates-section";
import { GeneralSection } from "./general-section";
import { ChannelsSection } from "./channels-section";
import { getDictionary, Locale } from '@/lib/dictionary';

export default async function SettingsPage(props: {
    params: Promise<{ lang: string }>;
    searchParams: Promise<{ tab?: string }>;
}) {
    const [{ lang }, searchParams] = await Promise.all([props.params, props.searchParams]);
    const activeTab = searchParams.tab || 'general';
    const dict = await getDictionary(lang as Locale);
    const ts = dict.dashboard.settings;

    const TABS: { key: string; label: string; icon: typeof Building2; href?: string }[] = [
        { key: 'general', label: ts.tabs.general, icon: Building2 },
        { key: 'channels', label: 'WhatsApp', icon: Plug },
        { key: 'templates', label: ts.tabs.templates, icon: FileText },
        { key: 'tags', label: ts.tabs.tags, icon: Tag },
    ];

    const session = await auth();
    const companyId = session?.user?.companyId;
    if (!companyId) return null;

    const [company, whatsappChannels, tags, companyAgents] = await Promise.all([
        prisma.company.findUnique({
            where: { id: companyId },
            select: {
                name: true,
                assignmentStrategy: true,
                specificAgentId: true,
                excludedAgentIds: true,
                unattendedThresholdMinutes: true,
            },
        }),
        prisma.channel.findMany({ where: { companyId, type: ChannelType.WHATSAPP, status: ChannelStatus.CONNECTED }, orderBy: { createdAt: 'asc' } }),
        prisma.tag.findMany({
            where: { companyId },
            orderBy: { createdAt: 'desc' },
            include: { _count: { select: { conversations: true } } }
        }),
        prisma.user.findMany({
            where: { companyId, active: true, role: { in: [Role.AGENT, Role.SUPERVISOR, Role.COMPANY_ADMIN] } },
            select: { id: true, name: true, email: true, role: true },
            orderBy: { name: 'asc' },
        }),
    ]);

    const userEmail = session?.user?.email || '';

    // Números de WhatsApp (hasta 10). Cada Channel = un número.
    const whatsappNumbers = whatsappChannels.map((ch) => {
        const cfg = (ch.configJson || {}) as { phoneNumberId?: string; verifyToken?: string; accessToken?: string; appSecret?: string; wabaId?: string; phoneDisplay?: string; connectionMode?: 'oauth' | 'manual' | 'coexistence' | 'embedded'; label?: string; historyProgress?: number };
        return {
            channelId: ch.id,
            phoneNumberId: cfg.phoneNumberId,
            verifyToken: cfg.verifyToken,
            wabaId: cfg.wabaId,
            hasAccessToken: !!cfg.accessToken,
            automationPriority: ch.automationPriority || 'AI_FIRST',
            phoneDisplay: cfg.phoneDisplay,
            connectionMode: cfg.connectionMode || 'manual',
            tokenStatus: ch.tokenStatus || null,
            tokenExpiresAt: ch.tokenExpiresAt?.toISOString() || null,
            label: cfg.label || '',
            historyProgress: typeof cfg.historyProgress === 'number' ? cfg.historyProgress : null,
        };
    });

    // Embedded Signup en coexistencia: solo si la app de Meta está configurada.
    const coexistence = process.env.WHATSAPP_APP_ID && process.env.WHATSAPP_ES_CONFIG_ID
        ? { appId: process.env.WHATSAPP_APP_ID, configId: process.env.WHATSAPP_ES_CONFIG_ID }
        : null;

    const active = TABS.find((tab) => tab.key === activeTab) || TABS[0];

    return (
        <div className="w-full space-y-8 pb-6">
            <div>
                <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">{ts.title}</h1>
                <nav aria-label="Ruta" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Link href="?tab=general" className="hover:text-primary">{ts.title}</Link>
                    <ChevronRight className="h-3 w-3" />
                    <span>{active.label}</span>
                </nav>
            </div>

            {/* Pestañas solo donde no está el panel lateral (en escritorio el panel ya las muestra) */}
            <nav className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:hidden">
                {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                        <Link
                            key={tab.key}
                            href={tab.href || `?tab=${tab.key}`}
                            className={cn(
                                "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors",
                                isActive ? "bg-primary text-white" : "bg-white text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <Icon className="h-4 w-4" />
                            {tab.label}
                        </Link>
                    );
                })}
            </nav>

            <div>
                <div className="min-w-0 space-y-6">
                    {activeTab === 'general' && (
                        <GeneralSection
                            companyName={company?.name || ''}
                            userEmail={userEmail}
                            assignmentStrategy={company?.assignmentStrategy || 'LEAST_BUSY'}
                            specificAgentId={company?.specificAgentId || null}
                            excludedAgentIds={company?.excludedAgentIds || []}
                            agents={companyAgents}
                            unattendedThresholdMinutes={company?.unattendedThresholdMinutes ?? 20}
                        />
                    )}

                    {activeTab === 'channels' && (
                        <ChannelsSection whatsappNumbers={whatsappNumbers} coexistence={coexistence} webhookUrl={`${process.env.AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || ''}/api/webhook/whatsapp`} />
                    )}

                    {activeTab === 'tags' && (
                        <TagsSection tags={tags} />
                    )}

                    {activeTab === 'templates' && (
                        <TemplatesSection />
                    )}
                </div>
            </div>
        </div>
    );
}
