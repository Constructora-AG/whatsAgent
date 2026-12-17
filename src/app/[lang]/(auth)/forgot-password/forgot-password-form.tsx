'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { requestPasswordReset } from './actions';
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

export default function ForgotPasswordForm({ dict, lang }: { dict: any; lang: string }) {
    const [state, dispatch] = useActionState(requestPasswordReset, undefined);

    if (state?.success) {
        return (
            <div role="status" className="flex items-start gap-3 rounded-2xl bg-[#ECFDF3] px-4 py-3.5 text-sm text-[#15803D]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                {dict.success}
            </div>
        );
    }

    return (
        <form action={dispatch} className="space-y-5">
            <input type="hidden" name="lang" value={lang} />
            <div className="space-y-2">
                <label htmlFor="email" className={AUTH_LABEL}>{dict.emailLabel}</label>
                <input id="email" name="email" type="email" autoComplete="email" placeholder="nombre@agconstructora.com" required className={AUTH_INPUT} />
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
