'use client';

import { useActionState, useState } from 'react';
import { saveWhatsAppCredentials } from './actions';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, Check, CheckCircle2, ChevronDown, ChevronUp, Copy, Loader2, RefreshCw } from "lucide-react";
import { WhatsAppLogo } from "@/components/channel-logos";
import { ConnectCoexistenceButton } from './connect-coexistence-button';

type TokenStatus = 'ACTIVE' | 'WARNING' | 'EXPIRED';

function daysUntil(iso: string | null | undefined): number | null {
    if (!iso) return null;
    const ms = new Date(iso).getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export function WhatsAppConnectionForm({
    initialPhoneNumberId,
    initialVerifyToken,
    initialWabaId,
    hasAccessToken,
    channelId,
    automationPriority,
    phoneDisplay,
    connectionMode,
    tokenStatus,
    tokenExpiresAt,
    initialLabel,
    isAdditional,
    webhookUrl,
    coexistence,
    historyProgress,
}: {
    initialPhoneNumberId?: string,
    initialVerifyToken?: string,
    initialWabaId?: string,
    hasAccessToken?: boolean,
    channelId?: string | null,
    automationPriority?: string,
    phoneDisplay?: string,
    connectionMode?: 'oauth' | 'manual' | 'coexistence' | 'embedded',
    tokenStatus?: string | null,
    tokenExpiresAt?: string | null,
    initialLabel?: string,
    isAdditional?: boolean,
    webhookUrl?: string,
    /** App de Meta para el Embedded Signup en coexistencia; sin ella solo queda el formulario manual. */
    coexistence?: { appId: string; configId: string } | null,
    historyProgress?: number | null,
}) {
    const [copied, setCopied] = useState(false);

    const [state, action, isPending] = useActionState(saveWhatsAppCredentials, undefined);
    const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
    const [isTesting, setIsTesting] = useState(false);
    const [isDisconnecting, setIsDisconnecting] = useState(false);
    const [priority, setPriority] = useState(automationPriority || 'CHATBOT_FIRST');
    const [isSavingPriority, setIsSavingPriority] = useState(false);
    const [verifyOpen, setVerifyOpen] = useState(false);
    const [verifyCode, setVerifyCode] = useState('');
    const [verifyMsg, setVerifyMsg] = useState<{ success: boolean; message: string } | null>(null);
    const [verifyLoading, setVerifyLoading] = useState<'request' | 'confirm' | null>(null);

    const [label, setLabel] = useState(initialLabel || '');
    const [savingLabel, setSavingLabel] = useState(false);
    const [labelSaved, setLabelSaved] = useState(false);
    const [expanded, setExpanded] = useState(false);

    const handleRequestVerification = async (method: 'SMS' | 'VOICE') => {
        setVerifyLoading('request');
        setVerifyMsg(null);
        try {
            const { requestWhatsAppVerification } = await import('./actions');
            const result = await requestWhatsAppVerification(channelId || undefined, method);
            setVerifyMsg(result);
        } catch {
            setVerifyMsg({ success: false, message: 'Error al solicitar código' });
        } finally {
            setVerifyLoading(null);
        }
    };

    const handleVerifyCode = async () => {
        setVerifyLoading('confirm');
        setVerifyMsg(null);
        try {
            const { verifyWhatsAppCode } = await import('./actions');
            const result = await verifyWhatsAppCode(channelId || undefined, verifyCode);
            setVerifyMsg(result);
            if (result.success) setVerifyCode('');
        } catch {
            setVerifyMsg({ success: false, message: 'Error al confirmar código' });
        } finally {
            setVerifyLoading(null);
        }
    };

    const handleSaveLabel = async () => {
        if (!channelId) return;
        setSavingLabel(true);
        setLabelSaved(false);
        try {
            const { updateWhatsAppLabel } = await import('./actions');
            await updateWhatsAppLabel(channelId, label.trim());
            setLabelSaved(true);
            setTimeout(() => setLabelSaved(false), 2000);
        } catch {
            /* noop */
        } finally {
            setSavingLabel(false);
        }
    };

    const isSuccess = state?.startsWith('Success');
    const isError = state?.startsWith('Error');
    const isConnected = hasAccessToken || isSuccess;
    const isOauth = connectionMode === 'oauth';
    const isCoexistence = connectionMode === 'coexistence';
    const status = (tokenStatus as TokenStatus | null) || null;
    const daysLeft = daysUntil(tokenExpiresAt);

    const handleTestConnection = async () => {
        setIsTesting(true);
        setTestResult(null);
        try {
            const { testWhatsAppConnection } = await import('./actions');
            const result = await testWhatsAppConnection(channelId || undefined);
            setTestResult(result);
        } catch {
            setTestResult({ success: false, message: 'Failed to run test.' });
        } finally {
            setIsTesting(false);
        }
    };

    const handlePriorityChange = async (newPriority: string) => {
        if (!channelId) return;
        setPriority(newPriority);
        setIsSavingPriority(true);
        try {
            const { updateChannelPriority } = await import('./actions');
            await updateChannelPriority(channelId, newPriority as 'CHATBOT_FIRST' | 'AI_FIRST');
        } catch {
            setPriority(priority);
        } finally {
            setIsSavingPriority(false);
        }
    };

    const handleDisconnect = async () => {
        if (!confirm('¿Estás seguro de que quieres desconectar WhatsApp? Dejarás de recibir mensajes.')) return;
        setIsDisconnecting(true);
        try {
            const { disconnectWhatsApp } = await import('./actions');
            await disconnectWhatsApp(channelId || undefined);
        } catch {
            alert('Error al desconectar.');
        } finally {
            setIsDisconnecting(false);
        }
    };

    // ----- Connected state -----
    if (isConnected) {
        const phoneText = phoneDisplay || initialPhoneNumberId || 'Cuenta conectada';
        const statusBadge = status === 'EXPIRED'
            ? { label: 'Conexión expirada', className: 'bg-[#FEF2F2] text-[#EF4444]' }
            : status === 'WARNING' && daysLeft !== null
                ? { label: `Expira en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`, className: 'bg-[#FFFBEB] text-[#D97706]' }
                : isOauth && status === 'ACTIVE' && daysLeft !== null
                    ? { label: `${daysLeft} día${daysLeft === 1 ? '' : 's'} restantes`, className: 'bg-[#EFF2C4] text-[#6F7508]' }
                    : null;

        const needsAttention = status === 'EXPIRED' || status === 'WARNING';
        const open = expanded || needsAttention;
        const titleText = label.trim() || 'WhatsApp Business';

        return (
            <div className="bg-white rounded-[28px] overflow-hidden shadow-[0_2px_2px_rgba(28,31,29,0.04)]">
                {/* Compact header row — click to expand settings */}
                <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="w-full flex items-center gap-4 px-6 py-5 text-left hover:bg-[#FAFAF8] transition-colors"
                >
                    <div className="h-11 w-11 rounded-2xl bg-[#ECFDF3] flex items-center justify-center shrink-0">
                        <WhatsAppLogo className="h-6 w-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h3 className="text-[15px] font-semibold text-[#1C1F1D] truncate">{titleText}</h3>
                            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                        </div>
                        <p className="text-[13px] text-[#5E625B] truncate">{phoneText}</p>
                    </div>
                    {isCoexistence && !statusBadge && (
                        <span className="hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap bg-[#EFF2C4] text-[#5C6106]">
                            También en el celular
                        </span>
                    )}
                    {statusBadge && (
                        <span className={`hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${statusBadge.className}`}>
                            {statusBadge.label}
                        </span>
                    )}
                    <ChevronDown className={`h-4 w-4 text-[#8F938B] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>

                {!open ? null : (
                <div className="px-6 pb-6 space-y-5 border-t border-[#EFEFEB] pt-5">

                {statusBadge && (
                    <div className={`text-[13px] px-3 py-2 rounded-lg ${statusBadge.className}`}>
                        {statusBadge.label}
                        {status === 'EXPIRED' && ' — reconecta para seguir enviando mensajes.'}
                        {status === 'WARNING' && ' — reconecta pronto para no perder el servicio.'}
                    </div>
                )}

                {isCoexistence && (
                    <div className="rounded-2xl bg-[#F6F6F3] px-4 py-3 text-[13px] leading-relaxed text-[#5E625B]">
                        <p>
                            Conectado en coexistencia: el número sigue en la app WhatsApp Business del celular. Lo que contesten desde ahí
                            aparece en la bandeja y la IA deja ese chat quieto por 12 horas.
                        </p>
                        {typeof historyProgress === 'number' && (
                            <p className="mt-1.5 font-medium text-[#1C1F1D]">
                                {historyProgress >= 100 ? 'Historial de chats traído.' : `Trayendo el historial de chats: ${historyProgress} %`}
                            </p>
                        )}
                    </div>
                )}

                {channelId && (
                    <div className="space-y-1.5">
                        <Label className="text-xs text-[#5E625B]">Nombre de la bandeja (etiqueta)</Label>
                        <div className="flex gap-2">
                            <Input
                                value={label}
                                onChange={(e) => setLabel(e.target.value)}
                                placeholder="Ej. Ventas, Soporte…"
                                maxLength={40}
                                className="flex-1"
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleSaveLabel}
                                disabled={savingLabel}
                                className="shrink-0"
                            >
                                {savingLabel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : labelSaved ? <CheckCircle2 className="h-3.5 w-3.5 text-[#6F7508]" /> : 'Guardar'}
                            </Button>
                        </div>
                        <p className="text-[11px] text-[#8F938B]">Se usa para separar la bandeja por número en el menú lateral.</p>
                    </div>
                )}

                {testResult && (
                    <div className={`flex items-center gap-2 text-sm p-3 rounded-lg ${testResult.success ? 'bg-[#EFF2C4] text-[#6F7508]' : 'bg-[#FEF2F2] text-[#EF4444]'}`}>
                        {testResult.success ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                        {testResult.message}
                    </div>
                )}

                {/* TEMPORAL: re-verificación del número */}
                {isOauth && (
                    <details
                        className="group rounded-2xl bg-[#F6F6F3] p-4"
                        open={verifyOpen}
                        onToggle={(e) => setVerifyOpen((e.target as HTMLDetailsElement).open)}
                    >
                        <summary className="cursor-pointer list-none flex items-center justify-between text-[13px] font-medium text-[#373A35]">
                            <span className="flex items-center gap-1.5">
                                <ChevronDown className="h-4 w-4 group-open:hidden" />
                                <ChevronUp className="h-4 w-4 hidden group-open:inline" />
                                Re-verificar número
                            </span>
                            <span className="text-[11px] text-[#8F938B]">si no envías mensajes</span>
                        </summary>

                        <div className="mt-3 space-y-3">
                            <p className="text-[12px] text-[#5E625B]">
                                Si Meta dice &ldquo;permisos insuficientes&rdquo; al enviar, el número está vencido y hay que re-verificarlo.
                            </p>

                            <div className="flex gap-2 flex-wrap">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={verifyLoading !== null}
                                    onClick={() => handleRequestVerification('SMS')}
                                    
                                >
                                    {verifyLoading === 'request' ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                                    Recibir código por SMS
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={verifyLoading !== null}
                                    onClick={() => handleRequestVerification('VOICE')}
                                    
                                >
                                    Recibir por llamada
                                </Button>
                            </div>

                            <div className="flex gap-2">
                                <Input
                                    inputMode="numeric"
                                    placeholder="Código de 6 dígitos"
                                    value={verifyCode}
                                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    className="flex-1"
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={verifyLoading !== null || verifyCode.length !== 6}
                                    onClick={handleVerifyCode}
                                    
                                >
                                    {verifyLoading === 'confirm' ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                                    Confirmar
                                </Button>
                            </div>

                            {verifyMsg && (
                                <div className={`flex items-start gap-2 text-[12px] p-2.5 rounded-lg ${verifyMsg.success ? 'bg-[#EFF2C4] text-[#1C1F1D]' : 'bg-[#FEF2F2] text-[#991B1B]'}`}>
                                    {verifyMsg.success ? <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" /> : <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />}
                                    <span>{verifyMsg.message}</span>
                                </div>
                            )}
                        </div>
                    </details>
                )}

                <div className="flex gap-3 pt-2 flex-wrap">
                    {isOauth && (status === 'WARNING' || status === 'EXPIRED') && (
                        <a
                            href="/api/auth/meta/whatsapp/redirect"
                            className="flex items-center justify-center gap-2 rounded-full bg-[#6F7508] hover:bg-[#5C6106] text-white font-semibold text-[14px] py-2 px-4 transition-colors"
                        >
                            <RefreshCw className="h-4 w-4" />
                            Reconectar
                        </a>
                    )}
                    <Button
                        variant="outline"
                        onClick={handleTestConnection}
                        disabled={isTesting || isDisconnecting}
                        
                    >
                        {isTesting ? <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Probando...</> : 'Probar conexión'}
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={handleDisconnect}
                        disabled={isDisconnecting || isTesting}
                        
                    >
                        {isDisconnecting ? 'Desconectando...' : 'Desconectar'}
                    </Button>
                </div>
                </div>
                )}
            </div>
        );
    }

    // ----- Not connected -----
    // When adding an extra number (there's already at least one), collapse the
    // whole connect card behind a compact dashed button so the list stays clean.
    if (isAdditional && !expanded) {
        return (
            <button
                type="button"
                onClick={() => setExpanded(true)}
                className="w-full flex items-center justify-center gap-2 rounded-[28px] border-2 border-dashed border-[#D5DEEB] bg-transparent py-5 text-[14px] font-medium text-[#373A35] hover:border-[#6F7508] hover:text-[#6F7508] transition-colors"
            >
                <WhatsAppLogo className="h-4 w-4" />
                Agregar otro número
            </button>
        );
    }

    return (
        <div className="bg-white rounded-[28px] p-7 space-y-6 shadow-[0_2px_2px_rgba(28,31,29,0.04)]">
            <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#ECFDF3] flex items-center justify-center">
                    <WhatsAppLogo className="h-6 w-6" />
                </div>
                <div>
                    <h3 className="text-[15px] font-semibold text-[#1C1F1D]">Conectar WhatsApp Business</h3>
                    <p className="text-[13px] text-[#5E625B]">
                        {coexistence
                            ? 'El número que ya usan en la app WhatsApp Business, sin dejar de usarlo en el celular'
                            : 'Con los datos del número y de la app de Meta (Cloud API)'}
                    </p>
                </div>
            </div>

            {coexistence && <ConnectCoexistenceButton appId={coexistence.appId} configId={coexistence.configId} />}

            {coexistence ? (
                <details className="group rounded-2xl bg-[#F6F6F3] p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-medium text-[#373A35]">
                        Conectar con los datos de una app de Meta propia (avanzado)
                        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-5 space-y-6">{manualSection()}</div>
                </details>
            ) : (
                manualSection()
            )}
        </div>
    );

    function manualSection() {
        return (
            <>
            {webhookUrl && (
                <div className="space-y-3 rounded-2xl bg-[#F6F6F3] p-5">
                    <p className="text-[13px] font-medium text-[#1C1F1D]">En la app de Meta → WhatsApp → Configuración → Webhook</p>
                    <div className="space-y-1">
                        <p className="text-xs text-[#5E625B]">URL de devolución de llamada</p>
                        <div className="flex items-center gap-2">
                            <code className="min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 text-[13px] text-[#1C1F1D]">{webhookUrl}</code>
                            <button
                                type="button"
                                onClick={() => {
                                    navigator.clipboard.writeText(webhookUrl).then(() => {
                                        setCopied(true);
                                        setTimeout(() => setCopied(false), 1800);
                                    });
                                }}
                                className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-medium text-[#6F7508] hover:bg-[#F7F8E6]"
                            >
                                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                {copied ? 'Copiada' : 'Copiar'}
                            </button>
                        </div>
                    </div>
                    <p className="text-xs leading-relaxed text-[#5E625B]">
                        Usa como token de verificación el mismo Verify Token que pongas abajo, y suscribe el campo <span className="font-medium text-[#1C1F1D]">messages</span>.
                    </p>
                </div>
            )}

                <form action={action} className="flex flex-col gap-4">
                    <input type="hidden" name="channelId" value={channelId || ''} />
                    <div className="space-y-1.5">
                        <Label htmlFor="label" className="text-xs text-[#5E625B]">Nombre de la bandeja (opcional)</Label>
                        <Input
                            id="label"
                            name="label"
                            placeholder="Ej. Ventas, Soporte…"
                            defaultValue={initialLabel}
                            maxLength={40}
                            
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="phoneNumberId" className="text-xs text-[#5E625B]">Phone Number ID</Label>
                        <Input
                            id="phoneNumberId"
                            name="phoneNumberId"
                            placeholder="Ej. 10456..."
                            defaultValue={initialPhoneNumberId}
                            
                            required
                        />
                        <p className="text-[12px] leading-relaxed text-[#5E625B]">En la app de Meta → WhatsApp → Configuración de la API, debajo del número.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="accessToken" className="text-xs text-[#5E625B]">Access Token</Label>
                        <Input
                            id="accessToken"
                            name="accessToken"
                            type="password"
                            placeholder="EAAG..."
                            
                            required
                        />
                        <p className="text-[12px] leading-relaxed text-[#5E625B]">Token permanente de un usuario del sistema (Business Manager → Usuarios del sistema), con permisos whatsapp_business_messaging y whatsapp_business_management. El token temporal vence en 24 horas.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="appSecret" className="text-xs text-[#5E625B]">App Secret</Label>
                        <Input
                            id="appSecret"
                            name="appSecret"
                            type="password"
                            placeholder="Tu App Secret de Meta"
                            
                            required
                        />
                        <p className="text-[12px] leading-relaxed text-[#5E625B]">En la app de Meta → Configuración de la app → Básica → Clave secreta.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="verifyToken" className="text-xs text-[#5E625B]">Verify Token (Webhook)</Label>
                        <Input
                            id="verifyToken"
                            name="verifyToken"
                            placeholder="MiTokenSecreto"
                            defaultValue={initialVerifyToken}
                            
                            required
                        />
                        <p className="text-[12px] leading-relaxed text-[#5E625B]">Una palabra secreta que tú inventas; pon la misma en el webhook de Meta.</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="wabaId" className="text-xs text-[#5E625B]">WhatsApp Business Account ID</Label>
                        <Input
                            id="wabaId"
                            name="wabaId"
                            placeholder="Ej. 10234..."
                            defaultValue={initialWabaId}
                            
                        />
                        <p className="text-[12px] leading-relaxed text-[#5E625B]">En la misma pantalla de Configuración de la API. Hace falta para las plantillas.</p>
                    </div>

                    {isError && (
                        <div className="flex items-center gap-2 text-sm p-3.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            {state}
                        </div>
                    )}

                    <Button type="submit" disabled={isPending} >
                        {isPending ? 'Guardando...' : 'Guardar credenciales'}
                    </Button>
                </form>
            </>
        );
    }
}
