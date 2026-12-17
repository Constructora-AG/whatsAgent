import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { IntegrationsClient } from './integrations-client';

export default async function IntegrationsPage() {
    const session = await auth();
    if (!session?.user?.companyId) return null;
    const companyId = session.user.companyId;

    const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: {
            openaiApiKey: true,
            openaiApiKeyUpdatedAt: true,
            anthropicApiKey: true,
            anthropicApiKeyUpdatedAt: true,
            geminiApiKey: true,
            geminiApiKeyUpdatedAt: true,
        },
    });

    return (
        <IntegrationsClient
            openai={{
                hasApiKey: !!company?.openaiApiKey,
                updatedAt: company?.openaiApiKeyUpdatedAt?.toISOString() || null,
            }}
            anthropic={{
                hasApiKey: !!company?.anthropicApiKey,
                updatedAt: company?.anthropicApiKeyUpdatedAt?.toISOString() || null,
            }}
            gemini={{
                hasApiKey: !!company?.geminiApiKey,
                updatedAt: company?.geminiApiKeyUpdatedAt?.toISOString() || null,
            }}
        />
    );
}
