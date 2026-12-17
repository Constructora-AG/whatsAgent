'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { resetPassword } from './actions';
import { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from '../auth-styles';

function SubmitButton({ text, pendingText }: { text: string; pendingText: string }) {
    const { pending } = useFormStatus();
    return (
        <button type="submit" disabled={pending} className={AUTH_BUTTON}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {pending ? pendingText : text}
        </button>
    );
}

export default function ResetPasswordForm({ dict, token, lang }: { dict: any; token: string; lang: string }) {
    const [state, dispatch] = useActionState(resetPassword, undefined);

    if (state?.success) {
        return (
            <div className="space-y-6">
                <div role="status" className="flex items-start gap-3 rounded-2xl bg-[#ECFDF3] px-4 py-3.5 text-sm text-[#15803D]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    {dict.success}
                </div>
                <Link href={`/${lang}/login`} className={AUTH_BUTTON}>
                    {lang === 'es' ? 'Ir a iniciar sesión' : 'Go to sign in'}
                </Link>
            </div>
        );
    }

    return (
        <form action={dispatch} className="space-y-5">
            <input type="hidden" name="token" value={token} />
            <div className="space-y-2">
                <label htmlFor="password" className={AUTH_LABEL}>{dict.passwordLabel}</label>
                <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={AUTH_INPUT} />
            </div>
            <div className="space-y-2">
                <label htmlFor="confirmPassword" className={AUTH_LABEL}>{dict.confirmPasswordLabel}</label>
                <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} className={AUTH_INPUT} />
            </div>
            {state?.error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {state.error}
                </div>
            )}
            <SubmitButton text={dict.submitButton} pendingText={dict.submitButtonPending} />
        </form>
    );
}
