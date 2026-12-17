import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { CreateAgentDialog } from './create-agent-dialog';
import { RoleToggle } from './role-toggle';
import { AgentStatusToggle } from './agent-status-toggle';
import { DeleteAgentDialog } from './delete-agent-dialog';
import { ContactAvatar } from '@/components/contact-avatar';
import { getDictionary, Locale } from '@/lib/dictionary';
import { MessagesSquare, UsersRound, Wifi } from 'lucide-react';
import { CARD } from '@/lib/ui-surface';

export default async function AgentsPage({ params }: { params: Promise<{ lang: string }> }) {
    const { lang } = await params;
    const dict = await getDictionary(lang as Locale);
    const t = dict.dashboard.agents;
    const tc = dict.dashboard.common;
    const session = await auth();
    if (!session?.user?.companyId) return null;

    const isAdmin = session.user.role === Role.COMPANY_ADMIN;
    const isSupervisor = session.user.role === Role.SUPERVISOR;
    const canAddPeople = isAdmin || isSupervisor;

    const agents = await prisma.user.findMany({
        where: {
            companyId: session.user.companyId,
            role: { in: [Role.AGENT, Role.SUPERVISOR, Role.COMPANY_ADMIN] },
            NOT: { id: session.user.id }
        },
        include: {
            _count: { select: { assignedConversations: { where: { status: 'OPEN' } } } },
        },
        orderBy: { createdAt: 'desc' },
    });

    const roleLabel: Record<string, string> = {
        COMPANY_ADMIN: 'Admin',
        SUPERVISOR: 'Supervisor',
        AGENT: t.role,
    };

    const roleBadgeClass: Record<string, string> = {
        COMPANY_ADMIN: 'bg-[#EFEFEF] text-[#6A6969]',
        SUPERVISOR: 'bg-[#EFEFEF] text-[#6A6969]',
        AGENT: 'bg-[#F7F8E6] text-[#5C6106]',
    };

    const statusDotColor: Record<string, string> = {
        ONLINE: 'bg-[#16A34A]',
        BUSY: 'bg-[#F59E0B]',
        OFFLINE: 'bg-[#C8CAC2]',
    };

    const statusLabel: Record<string, string> = {
        ONLINE: tc.online,
        BUSY: tc.busy,
        OFFLINE: tc.offline,
    };

    const online = agents.filter((a) => a.active && a.status === 'ONLINE').length;
    const openTotal = agents.reduce((n, a) => n + a._count.assignedConversations, 0);

    return (
        <div className="space-y-8 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">{t.title}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
                </div>
                {canAddPeople && <CreateAgentDialog allowRoleSelection={isAdmin} />}
            </div>

            {agents.length > 0 && (
                <div className="grid grid-cols-3 gap-3 sm:gap-6">
                    {[
                        { icon: UsersRound, label: lang === 'es' ? 'Personas en el equipo' : 'People on the team', value: agents.length, tone: 'bg-[#F7F8E6] text-primary' },
                        { icon: Wifi, label: lang === 'es' ? 'En línea ahora' : 'Online now', value: online, tone: 'bg-[#ECFDF3] text-[#16A34A]' },
                        { icon: MessagesSquare, label: lang === 'es' ? 'Conversaciones abiertas' : 'Open conversations', value: openTotal, tone: 'bg-[#EFEFEF] text-[#6A6969]' },
                    ].map(({ icon: Icon, label, value, tone }) => (
                        <div key={label} className={`${CARD} flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-6`}>
                            <span className={`hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:flex ${tone}`}>
                                <Icon className="h-5 w-5" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                            </span>
                            <div>
                                <p className="text-2xl font-bold tabular-nums text-foreground">{value}</p>
                                <p className="text-xs leading-snug text-muted-foreground sm:text-sm">{label}</p>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {agents.length === 0 ? (
                <div className={`${CARD} flex flex-col items-center px-6 py-16 text-center`}>
                    <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-[24px] bg-[#F7F8E6] text-primary">
                        <UsersRound className="h-7 w-7" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                    </span>
                    <p className="font-semibold text-foreground">{t.noAgents}</p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                        {lang === 'es'
                            ? 'Invita a las personas que atienden cuando la IA pasa una conversación a un humano.'
                            : 'Invite the people who reply when the AI hands a conversation to a human.'}
                    </p>
                </div>
            ) : (
                <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
                    {agents.map((agent) => {
                        const openConvs = agent._count.assignedConversations;
                        return (
                            <article key={agent.id} className={`${CARD} flex min-w-0 flex-col p-6 sm:p-7 ${agent.active ? '' : 'opacity-70'}`}>
                                <div className="flex items-start gap-4">
                                    <div className="relative shrink-0">
                                        <ContactAvatar name={agent.name || 'Agent'} className="h-14 w-14 text-base" />
                                        <span
                                            className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${statusDotColor[agent.status] || 'bg-[#C8CAC2]'}`}
                                            aria-hidden="true"
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1 pt-1">
                                        <p className="truncate text-lg font-semibold tracking-[-0.01em] text-foreground">{agent.name}</p>
                                        <p className="truncate text-sm text-muted-foreground">{agent.email}</p>
                                    </div>
                                    {isAdmin ? (
                                        <RoleToggle userId={agent.id} currentRole={agent.role} />
                                    ) : (
                                        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${roleBadgeClass[agent.role] || roleBadgeClass.AGENT}`}>
                                            {roleLabel[agent.role] || agent.role}
                                        </span>
                                    )}
                                </div>

                                <dl className="mt-6 grid grid-cols-2 gap-2 rounded-[20px] bg-[#F6F6F3] p-4">
                                    <div>
                                        <dt className="text-xs text-muted-foreground">{lang === 'es' ? 'Estado' : 'Status'}</dt>
                                        <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                                            <span className={`h-2 w-2 rounded-full ${statusDotColor[agent.status] || 'bg-[#C8CAC2]'}`} aria-hidden="true" />
                                            {statusLabel[agent.status] || agent.status}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs text-muted-foreground">{t.openConv}</dt>
                                        <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{openConvs}</dd>
                                    </div>
                                </dl>

                                {isAdmin && agent.role !== Role.COMPANY_ADMIN && (
                                    <div className="mt-5 flex items-center justify-between gap-3">
                                        <label className="flex items-center gap-2.5 text-sm text-muted-foreground">
                                            <AgentStatusToggle id={agent.id} initialStatus={agent.active} />
                                            <span>{agent.active ? (lang === 'es' ? 'Puede atender' : 'Can reply') : (lang === 'es' ? 'Desactivado' : 'Disabled')}</span>
                                        </label>
                                        <DeleteAgentDialog agentId={agent.id} agentName={agent.name} />
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
