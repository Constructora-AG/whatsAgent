'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { authenticate } from './actions';
import { AUTH_BUTTON, AUTH_INPUT, AUTH_LABEL } from '../auth-styles';
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';

function SubmitButton({ text, pendingText }: { text: string; pendingText: string }) {
    const { pending } = useFormStatus();
    return (
        <button
            type="submit"
            disabled={pending}
            className={AUTH_BUTTON}
        >
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {pending ? pendingText : text}
        </button>
    );
}

export default function LoginForm({ dict, lang }: { dict: any; lang: string }) {
    const [errorMessage, dispatch] = useActionState(authenticate, undefined);
    const [showPassword, setShowPassword] = useState(false);

    return (
        <form action={dispatch} className="space-y-5">
            <input type="hidden" name="lang" value={lang} />
            {/* Email */}
            <div className="space-y-2">
                <label htmlFor="email" className={AUTH_LABEL}>
                    {dict.emailLabel}
                </label>
                <input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="nombre@agconstructora.com"
                    autoComplete="email"
                    required
                    className={AUTH_INPUT}
                />
            </div>

            {/* Password */}
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <label htmlFor="password" className={AUTH_LABEL}>
                        {dict.passwordLabel}
                    </label>
                    <Link
                        href={`/${lang}/forgot-password`}
                        className="text-[13px] font-medium text-primary transition-colors hover:text-[#5C6106]"
                    >
                        {dict.forgotPassword}
                    </Link>
                </div>
                <div className="relative">
                    <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        className={`${AUTH_INPUT} pr-12`}
                    />
                    <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#8F938B] transition-colors hover:bg-[#EEEEEA] hover:text-[#5E625B]"
                        aria-label={showPassword ? dict.hidePassword : dict.showPassword}
                    >
                        {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                        ) : (
                            <Eye className="h-4 w-4" />
                        )}
                    </button>
                </div>
            </div>

            {/* Error */}
            {errorMessage && (
                <div role="alert" className="flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] px-4 py-3">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                    <span className="text-[13px] text-[#B91C1C]">{errorMessage}</span>
                </div>
            )}

            {/* Submit */}
            <div className="pt-1">
                <SubmitButton text={dict.submitButton} pendingText={dict.submitButtonPending} />
            </div>
        </form>
    );
}
