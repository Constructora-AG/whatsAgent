import Image from 'next/image';
import { LanguageSwitcher } from '@/components/language-switcher';
import { LoginFeed } from './login/login-feed';

const COPY = {
    es: {
        headline: 'La bandeja de WhatsApp de AG Constructora',
        body: 'La asesora virtual responde con la información de los proyectos: ubicación, áreas, precios y subsidios. Cuando algo necesita criterio, le pasa la conversación a tu equipo.',
    },
    en: {
        headline: 'The AG Constructora WhatsApp inbox',
        body: 'The virtual assistant answers with the project information: location, areas, prices and subsidies. When something needs judgment, it hands the conversation to your team.',
    },
};

/**
 * Marco de las pantallas de acceso. El techo a dos aguas que forman la «a» y la «G» del logo de
 * AG Constructora, hecho volumen sobre el campo grafito: el formulario vive dentro del volumen
 * blanco; a la derecha, cómo llegan y se resuelven las conversaciones.
 *
 * Geometría: --w es el ancho del volumen y --r la altura del techo. La cumbrera está al centro y
 * los aleros a 0,45·r, como en el logo; el anexo lima es la «a».
 */
export function AuthShell({
    lang = 'es',
    title,
    subtitle,
    children,
    footer,
}: {
    lang?: string;
    title: string;
    subtitle?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
}) {
    const t = lang === 'en' ? COPY.en : COPY.es;

    return (
        <div className="auth-campo relative min-h-dvh overflow-x-hidden bg-[#2A2D2B] [--r:112px] [--w:100%] lg:[--r:min(300px,28vh)] lg:[--w:clamp(440px,40vw,600px)]">
            <div className="absolute right-5 top-5 z-20">
                <LanguageSwitcher variant="dark" />
            </div>

            <div className="flex min-h-dvh flex-col lg:flex-row lg:items-end">
                {/* Escena: anexo + casa */}
                <div className="relative flex items-end lg:pl-[6vw] xl:pl-[calc(4vw+var(--w)*0.47)]">
                    {/* Mobile: titular sobre el grafito, encima del volumen */}
                    <div className="absolute inset-x-0 top-0 px-6 pt-20 lg:hidden">
                        <h2 className="max-w-[16ch] text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-white">
                            {t.headline}
                        </h2>
                    </div>

                    {/* Volumen blanco con el techo del logo */}
                    <div className="casa-sube relative mt-[240px] w-full drop-shadow-[0_32px_48px_rgba(18,20,18,0.35)] lg:mt-0 lg:w-[var(--w)]">
                        {/* Anexo lima: la «a» del logo junto al volumen */}
                        <div
                            aria-hidden="true"
                            className="absolute inset-y-0 hidden xl:block"
                            style={{
                                left: 'calc(var(--w) * -0.47)',
                                width: 'calc(var(--w) * 0.47)',
                                background: '#CAD30E',
                                clipPath: 'polygon(0 var(--r), 100% calc(var(--r) * 0.55), 100% 100%, 0 100%)',
                            }}
                        />
                        <div
                            className="flex min-h-[calc(100dvh-240px)] flex-col bg-white px-6 pb-10 sm:px-10 [@media(max-height:760px)]:pb-7 lg:min-h-[calc(100dvh-24px)] lg:pl-[10%] lg:pr-[12%]"
                            style={{
                                clipPath: 'polygon(0 calc(var(--r) * 0.45), 50% 0, 100% calc(var(--r) * 0.45), 100% 100%, 0 100%)',
                                paddingTop: 'calc(var(--r) * 0.45 + 116px)',
                            }}
                        >
                            <Image
                                src="/logo.png"
                                alt="AG Constructora"
                                width={96}
                                height={60}
                                priority
                                className="absolute left-6 sm:left-10 lg:left-[10%]"
                                style={{ top: 'calc(var(--r) * 0.45 + 22px)' }}
                            />

                            <div className="flex w-full max-w-[400px] flex-1 flex-col justify-center pb-4">
                                <div>
                                <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#1C1F1D]">{title}</h1>
                                {subtitle && <div className="mt-2 text-[15px] leading-relaxed text-[#5E625B]">{subtitle}</div>}
                                <div className="mt-8">{children}</div>
                                </div>
                            </div>

                            {footer && (
                                <div className="max-w-[400px] pt-10 text-[13px] [@media(max-height:760px)]:pt-5 leading-relaxed text-[#5E625B]">{footer}</div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Lado derecho: titular y conversaciones de ejemplo */}
                <section className="hidden min-w-0 flex-1 self-stretch px-[5vw] pb-12 pt-[13vh] lg:block [@media(max-height:820px)]:pt-[9vh]">
                    <div className="max-w-[460px]">
                        <h2 className="text-balance text-[clamp(32px,2.9vw,44px)] font-bold leading-[1.08] tracking-[-0.025em] text-white">
                            {t.headline}
                        </h2>
                        <p className="mt-4 max-w-[42ch] text-[16px] leading-relaxed text-white">{t.body}</p>
                        <div className="mt-10 [@media(max-height:700px)]:hidden">
                            <LoginFeed lang={lang} />
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
