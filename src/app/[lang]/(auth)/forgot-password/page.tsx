import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ForgotPasswordForm from './forgot-password-form';
import { getDictionary, Locale } from '@/lib/dictionary';
import { AuthShell } from '../auth-shell';

export default async function ForgotPasswordPage({ params }: { params: Promise<{ lang: Locale }> }) {
    const { lang } = await params;
    const dict = await getDictionary(lang);
    const d = dict.auth.forgotPassword;

    return (
        <AuthShell
            lang={lang}
            title={d.title}
            subtitle={d.subtitle}
            footer={
                <Link href={`/${lang}/login`} className="inline-flex items-center gap-1.5 font-medium text-primary hover:text-[#5C6106]">
                    <ArrowLeft className="h-4 w-4" />
                    {d.backToLogin}
                </Link>
            }
        >
            <ForgotPasswordForm dict={d} lang={lang} />
        </AuthShell>
    );
}
