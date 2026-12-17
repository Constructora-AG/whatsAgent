import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { ProfileForm } from '../../../(agent)/agent/profile/profile-form';
import { getDictionary, Locale } from '@/lib/dictionary';

export default async function CompanyProfilePage({ params }: { params: Promise<{ lang: string }> }) {
    const { lang } = await params;
    const dict = await getDictionary(lang as Locale);
    const t = dict.dashboard.agentProfile;
    const session = await auth();
    if (!session?.user?.id) return null;

    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, name: true, email: true, createdAt: true },
    });

    if (!user) return null;

    return (
        <div className="w-full max-w-5xl space-y-8 pb-6">
            <div>
                <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">{t.title}</h1>
                <p className="text-muted-foreground text-sm mt-1">
                    {t.subtitle}
                </p>
            </div>

            <ProfileForm user={user} />
        </div>
    );
}
