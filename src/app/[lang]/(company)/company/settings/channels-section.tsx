'use client';

import { MessageSquare } from 'lucide-react';
import { WhatsAppConnectionForm } from './whatsapp-form';

const WHATSAPP_NUMBER_LIMIT = 10;

type WhatsAppNumber = {
    channelId: string;
    phoneNumberId?: string;
    verifyToken?: string;
    wabaId?: string;
    hasAccessToken: boolean;
    automationPriority: string;
    phoneDisplay?: string;
    connectionMode?: 'oauth' | 'manual' | 'coexistence' | 'embedded';
    historyProgress?: number | null;
    tokenStatus?: string | null;
    tokenExpiresAt?: string | null;
    label?: string;
};

type ChannelsSectionProps = {
    whatsappNumbers: WhatsAppNumber[];
    webhookUrl?: string;
    coexistence?: { appId: string; configId: string } | null;
};

export function ChannelsSection({ whatsappNumbers, webhookUrl, coexistence }: ChannelsSectionProps) {
    const canAddWhatsApp = whatsappNumbers.length < WHATSAPP_NUMBER_LIMIT;

    return (
        <div className="max-w-4xl space-y-8">
            {/* WhatsApp numbers (up to 10) */}
            <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F7F8E6] text-primary">
                            <MessageSquare className="h-4 w-4" strokeWidth={1.7} fill="currentColor" fillOpacity={0.12} />
                        </span>
                        Números de WhatsApp
                    </h2>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-medium tabular-nums text-muted-foreground">
                        {whatsappNumbers.length} de {WHATSAPP_NUMBER_LIMIT}
                    </span>
                </div>
                <p className="text-sm text-muted-foreground">
                    Los números de AG Constructora en la Cloud API de Meta. Cada número tiene su propia bandeja de conversaciones.
                </p>

                {/* Connected numbers — compact, collapsible rows in a single column */}
                {whatsappNumbers.length > 0 && (
                    <div className="space-y-3">
                        {whatsappNumbers.map((wa) => (
                            <WhatsAppConnectionForm
                                key={wa.channelId}
                                initialPhoneNumberId={wa.phoneNumberId}
                                initialVerifyToken={wa.verifyToken}
                                initialWabaId={wa.wabaId}
                                hasAccessToken={wa.hasAccessToken}
                                channelId={wa.channelId}
                                automationPriority={wa.automationPriority}
                                phoneDisplay={wa.phoneDisplay}
                                connectionMode={wa.connectionMode}
                                tokenStatus={wa.tokenStatus}
                                tokenExpiresAt={wa.tokenExpiresAt}
                                initialLabel={wa.label}
                                webhookUrl={webhookUrl}
                                historyProgress={wa.historyProgress}
                            />
                        ))}
                    </div>
                )}

                {/* Add a new number (empty channelId → create on save) */}
                {canAddWhatsApp ? (
                    <WhatsAppConnectionForm
                        key="__add__"
                        channelId={null}
                        hasAccessToken={false}
                        isAdditional={whatsappNumbers.length > 0}
                        webhookUrl={webhookUrl}
                        coexistence={coexistence}
                    />
                ) : (
                    <p className="text-[12px] text-[#8F938B]">
                        Alcanzaste el límite de {WHATSAPP_NUMBER_LIMIT} números. Desconecta uno para agregar otro.
                    </p>
                )}
            </div>

        </div>
    );
}
