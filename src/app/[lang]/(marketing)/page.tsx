import { redirect } from 'next/navigation';
import { Locale } from '@/lib/dictionary';

// App interna de AG Constructora: sin landing pública, la raíz lleva al login.
export default async function RootPage({ params }: { params: Promise<{ lang: Locale }> }) {
    const { lang } = await params;
    redirect(`/${lang}/login`);
}
