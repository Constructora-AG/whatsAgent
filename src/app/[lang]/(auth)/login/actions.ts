'use server';

import { signIn } from '@/auth';
import { AuthError } from 'next-auth';

export async function authenticate(
    prevState: string | undefined,
    formData: FormData
) {
    const rawLang = formData.get('lang');
    const lang = rawLang === 'en' ? 'en' : 'es';
    try {
        await signIn('credentials', {
            ...Object.fromEntries(formData),
            redirectTo: `/${lang}/dashboard`,
        });
    } catch (error) {
        if (error instanceof AuthError) {
            const es = lang === 'es';
            if (error.cause?.err?.message === 'COMPANY_SUSPENDED') {
                return es
                    ? 'Tu cuenta está suspendida. Escríbele al administrador de AG Constructora.'
                    : 'Your account is suspended. Contact your AG Constructora administrator.';
            }
            if (error.type === 'CredentialsSignin') {
                return es
                    ? 'El correo o la contraseña no coinciden. Revísalos e inténtalo de nuevo.'
                    : 'That email and password don’t match. Check them and try again.';
            }
            return es ? 'No pudimos iniciar sesión. Inténtalo de nuevo en un momento.' : 'We couldn’t sign you in. Try again in a moment.';
        }
        throw error;
    }
}
