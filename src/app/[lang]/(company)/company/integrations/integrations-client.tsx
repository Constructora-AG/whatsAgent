'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { CARD } from '@/lib/ui-surface';
import { OpenAIKeyForm } from '../settings/openai-form';
import { AnthropicKeyForm } from '../settings/anthropic-form';
import { GeminiKeyForm } from '../settings/gemini-form';
import { useDictionary } from '@/lib/i18n-context';

type IntegrationsClientProps = {
    openai: {
        hasApiKey: boolean;
        updatedAt: string | null;
    };
    anthropic: {
        hasApiKey: boolean;
        updatedAt: string | null;
    };
    gemini: {
        hasApiKey: boolean;
        updatedAt: string | null;
    };
};

export function IntegrationsClient({ openai, anthropic, gemini }: IntegrationsClientProps) {
    const [activeView, setActiveView] = useState<string | null>(null);
    const dict = useDictionary();
    const t = dict.settingsUI?.integrationsClient || {};

    // Drill-down views
    if (activeView === 'openai') {
        return (
            <div className="max-w-3xl space-y-6 pb-6">
                <Button variant="ghost" size="sm" onClick={() => setActiveView(null)} className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" /> {t.backToIntegrations || 'Volver a integraciones'}
                </Button>
                <OpenAIKeyForm hasApiKey={openai.hasApiKey} updatedAt={openai.updatedAt} />
            </div>
        );
    }

    if (activeView === 'anthropic') {
        return (
            <div className="max-w-3xl space-y-6 pb-6">
                <Button variant="ghost" size="sm" onClick={() => setActiveView(null)} className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" /> {t.backToIntegrations || 'Volver a integraciones'}
                </Button>
                <AnthropicKeyForm hasApiKey={anthropic.hasApiKey} updatedAt={anthropic.updatedAt} />
            </div>
        );
    }

    if (activeView === 'gemini') {
        return (
            <div className="max-w-3xl space-y-6 pb-6">
                <Button variant="ghost" size="sm" onClick={() => setActiveView(null)} className="gap-2 -ml-2 text-muted-foreground hover:bg-white hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" /> {t.backToIntegrations || 'Volver a integraciones'}
                </Button>
                <GeminiKeyForm hasApiKey={gemini.hasApiKey} updatedAt={gemini.updatedAt} />
            </div>
        );
    }

    const providers = [
        { key: 'openai', name: 'OpenAI', connected: openai.hasApiKey, desc: t.openaiDesc || 'Modelos GPT para tus agentes.', tile: 'bg-[#F4F4F5]', logo: (
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="#000000">
                            <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"/>
                        </svg>
        ) },
        { key: 'anthropic', name: 'Anthropic Claude', connected: anthropic.hasApiKey, desc: 'Modelos Claude para tus agentes.', tile: 'bg-[#FBF3EE]', logo: (
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="#D97757">
                            <path d="M17.304 3.541 12.836 16H10.16l4.469-12.459h2.675ZM13.421 16 8.953 3.541H6.277L10.745 16h2.676Z"/>
                        </svg>
        ) },
        { key: 'gemini', name: 'Google Gemini', connected: gemini.hasApiKey, desc: 'Modelos Gemini de Google AI Studio.', tile: 'bg-[#F7F8E6]', logo: (
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                            <path d="M12 24A14.304 14.304 0 0 0 0 12 14.304 14.304 0 0 0 12 0a14.304 14.304 0 0 0 12 12 14.304 14.304 0 0 0-12 12z" fill="url(#geminiGrad)"/>
                            <defs>
                                <linearGradient id="geminiGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                                    <stop stopColor="#4285F4"/>
                                    <stop offset="1" stopColor="#0F9D58"/>
                                </linearGradient>
                            </defs>
                        </svg>
        ) },
    ];
    return (
        <div className="space-y-8 pb-6">
            <div>
                <h1 className="text-[26px] font-bold tracking-[-0.01em] text-foreground">Proveedor de IA</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    La clave del proveedor de IA que hace funcionar a los agentes.
                </p>
            </div>

            <div className="max-w-2xl">
                {/* Proveedor de IA */}
                <section className={`${CARD} p-7`}>
                    <p className="text-sm text-muted-foreground">Basta con una clave. El modelo de cada agente se elige al editarlo.</p>
                    <ul className="mt-5 divide-y divide-[#EFEFEB]">
                        {providers.map((pv) => (
                            <li key={pv.key} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${pv.tile}`}>{pv.logo}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[15px] font-medium text-foreground">{pv.name}</span>
                                    <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                                        <span className={`h-1.5 w-1.5 rounded-full ${pv.connected ? 'bg-[#16A34A]' : 'bg-[#C8CAC2]'}`} aria-hidden="true" />
                                        {pv.connected ? 'Clave guardada' : 'Sin clave'}
                                    </span>
                                </span>
                                <Button variant="outline" size="sm" onClick={() => setActiveView(pv.key)} className="shrink-0">
                                    {pv.connected ? 'Gestionar' : 'Conectar'}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </div>
    );
}
