import LoginForm from './login-form';
import { getDictionary, Locale } from '@/lib/dictionary';
import { AuthShell } from '../auth-shell';

export default async function LoginPage({ params }: { params: Promise<{ lang: Locale }> }) {
    const { lang } = await params;
    const dict = await getDictionary(lang);
    const d = dict.auth.login;

    return (
        <AuthShell
            lang={lang}
            title={d.title}
            subtitle={d.subtitle}
            footer={lang === 'es' ? '¿Necesitas acceso? Pídeselo al administrador de AG Constructora.' : 'Need access? Ask your AG Constructora administrator.'}
        >
            <LoginForm dict={d} lang={lang} />
        </AuthShell>
    );
}
