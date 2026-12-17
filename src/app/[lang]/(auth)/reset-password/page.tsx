import Link from 'next/link';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import ResetPasswordForm from './reset-password-form';
import { getDictionary, Locale } from '@/lib/dictionary';
import { AuthShell } from '../auth-shell';

export default async function ResetPasswordPage({
    params,
    searchParams,
}: {
    params: Promise<{ lang: Locale }>;
    searchParams: Promise<{ token?: string }>;
}) {
    const { lang } = await params;
    const { token } = await searchParams;
    const dict = await getDictionary(lang);
    const d = dict.auth.resetPassword;

    const back = (
        <Link href={`/${lang}/login`} className="inline-flex items-center gap-1.5 font-medium text-primary hover:text-[#5C6106]">
            <ArrowLeft className="h-4 w-4" />
            {dict.auth.forgotPassword.backToLogin}
        </Link>
    );

    if (!token) {
        return (
            <AuthShell lang={lang} title={d.title} footer={back}>
                <div role="alert" className="flex items-start gap-3 rounded-2xl bg-[#FEF2F2] px-4 py-3.5 text-sm text-[#B91C1C]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {d.invalidToken}
                </div>
                <Link
                    href={`/${lang}/forgot-password`}
                    className="mt-6 flex h-12 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-white transition-colors hover:bg-[#5C6106]"
                >
                    {dict.auth.forgotPassword.submitButton}
                </Link>
            </AuthShell>
        );
    }

    return (
        <AuthShell lang={lang} title={d.title} subtitle={d.subtitle} footer={back}>
            <ResetPasswordForm dict={d} token={token} lang={lang} />
        </AuthShell>
    );
}
