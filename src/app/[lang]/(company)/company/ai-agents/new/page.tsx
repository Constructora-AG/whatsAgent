import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { NewAgentFlow } from './new-agent-flow';

export default async function NewAgentPage({ params }: { params: Promise<{ lang: string }> }) {
    const { lang } = await params;
    const session = await auth();
    if (!session?.user?.companyId) return null;

    const channels = await prisma.channel.findMany({
        where: { companyId: session.user.companyId, type: 'WHATSAPP' },
        select: { id: true, type: true, configJson: true },
    });

    return (
        <NewAgentFlow
            lang={lang}
            channels={channels
                .filter(c => !(c.configJson as { isPlayground?: boolean } | null)?.isPlayground)
                .map(c => {
                    const cfg = c.configJson as { label?: string; phoneDisplay?: string; phoneNumberId?: string } | null;
                    return { id: c.id, type: c.type, label: cfg?.label?.trim() || cfg?.phoneDisplay || cfg?.phoneNumberId || undefined };
                })}
        />
    );
}
