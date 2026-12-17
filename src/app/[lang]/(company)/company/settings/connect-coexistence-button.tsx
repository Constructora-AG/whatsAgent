'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { WhatsAppLogo } from '@/components/channel-logos';

// Embedded Signup de Meta (v4) con coexistencia: si el número ya está en la app
// WhatsApp Business, sigue viviendo en el celular; si es un número nuevo, se
// registra en la Cloud API. El resultado llega por dos
// vías y hacen falta las dos: un postMessage del iframe con la cuenta (y a veces
// el número) y el callback de FB.login con un código de un solo uso.

// Tiempo máximo con la ventana de Meta abierta. Ahí se elige la empresa, se
// escanea el QR desde el celular y se decide el historial: puede tardar.
const POPUP_TIMEOUT_MS = 15 * 60_000;

type FBLoginResponse = { authResponse?: { code?: string } };

declare global {
    interface Window {
        FB?: {
            init: (params: Record<string, unknown>) => void;
            // `undefined` y no `void`: el SDK rechaza un callback async sin abrir
            // la ventana ni dar error visible. Así el compilador no lo deja pasar.
            login: (callback: (response: FBLoginResponse) => undefined, options: Record<string, unknown>) => void;
        };
        fbAsyncInit?: () => void;
    }
}

// Versión del SDK de Meta. Con v21.0 Meta ignoraba la coexistencia.
const GRAPH_VERSION = 'v26.0';

type SignupSession = { wabaId?: string; phoneNumberId?: string; onBizApp?: boolean };

// Diagnóstico: cada aviso de la ventana de Meta (paso donde se cortó, código
// de error, ID de sesión) queda en la consola y en los registros del servidor.
// Sin IDs de cuenta ni tokens: solo lo que sirve para soporte de Meta.
function reportSignupEvent(data: { event?: string; data?: Record<string, unknown> }) {
    const d = data.data ?? {};
    const payload = {
        event: data.event,
        current_step: d.current_step,
        error_code: d.error_code,
        error_message: d.error_message,
        session_id: d.session_id,
        is_on_biz_app: d.is_on_biz_app,
    };
    console.info('[WhatsApp signup]', payload);
    void fetch('/api/whatsapp/signup-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
    }).catch(() => undefined);
}

export function ConnectCoexistenceButton({ appId, configId }: { appId: string; configId: string }) {
    const router = useRouter();
    const [sdkReady, setSdkReady] = useState(false);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null);
    // En un ref: el callback de FB.login se crea antes de que llegue el
    // postMessage con el WABA; un estado le llegaría vacío.
    const sessionRef = useRef<SignupSession>({});
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (window.FB) {
            // El SDK ya estaba cargado (se volvió a esta página sin recargar).
            const t = setTimeout(() => setSdkReady(true));
            return () => clearTimeout(t);
        }
        window.fbAsyncInit = () => {
            window.FB?.init({ appId, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
            setSdkReady(true);
        };
        const script = document.createElement('script');
        script.src = 'https://connect.facebook.net/es_LA/sdk.js';
        script.async = true;
        script.defer = true;
        script.crossOrigin = 'anonymous';
        script.onerror = () =>
            setError('No se pudo cargar el conector de Meta. Si tienes un bloqueador de anuncios, desactívalo en esta página y recarga.');
        document.body.appendChild(script);
    }, [appId]);

    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== 'https://www.facebook.com' && event.origin !== 'https://web.facebook.com') return;
            try {
                const data = JSON.parse(event.data);
                if (data.type !== 'WA_EMBEDDED_SIGNUP') return;
                reportSignupEvent(data);
                if (data.event === 'FINISH' || data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
                    const d = data.data ?? {};
                    sessionRef.current = {
                        // v5 manda messaging_account_ids; v4 mandaba waba_id.
                        wabaId: d.messaging_account_ids?.[0] ?? d.waba_id,
                        phoneNumberId: d.phone_number_id,
                        onBizApp:
                            typeof d.is_on_biz_app === 'boolean'
                                ? d.is_on_biz_app
                                : data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
                    };
                } else if (data.event === 'CANCEL') {
                    setWorking(false);
                    const step = data.data?.current_step;
                    setError(
                        `Cerraste la ventana de Meta antes de terminar. Puedes volver a intentarlo.${step ? ` (Paso: ${step})` : ''}`,
                    );
                } else if (data.event === 'ERROR') {
                    setWorking(false);
                    const d = data.data ?? {};
                    const detail = [d.error_code && `código ${d.error_code}`, d.session_id && `sesión ${d.session_id}`]
                        .filter(Boolean)
                        .join(' · ');
                    setError(`${d.error_message ?? 'Meta reportó un error durante la conexión.'}${detail ? ` (${detail})` : ''}`);
                }
            } catch {
                /* Meta publica otros mensajes que no son JSON por el mismo canal */
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    useEffect(() => () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
    }, []);

    const launch = useCallback(() => {
        if (!window.FB) return;
        setError(null);
        setWarning(null);
        setWorking(true);
        sessionRef.current = {};

        // Con la ventana emergente bloqueada, FB.login no llama de vuelta nunca.
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
            setWorking(false);
            setError('Meta no respondió. Si la ventana de Meta no se abrió, permite las ventanas emergentes para este sitio y vuelve a intentarlo.');
        }, POPUP_TIMEOUT_MS);

        const finish = (message?: string) => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
            setWorking(false);
            if (message) setError(message);
        };

        const handle = async (response: FBLoginResponse) => {
            const code = response.authResponse?.code;
            if (!code) return finish('Meta no devolvió la autorización. Si cerraste la ventana, vuelve a intentarlo.');
            const { wabaId, phoneNumberId, onBizApp } = sessionRef.current;
            if (!wabaId) return finish('Meta no devolvió la cuenta de WhatsApp. Vuelve a intentarlo y llega hasta el último paso.');
            try {
                const res = await fetch('/api/whatsapp/onboard', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        code,
                        wabaId,
                        ...(phoneNumberId ? { phoneNumberId } : {}),
                        ...(typeof onBizApp === 'boolean' ? { onBizApp } : {}),
                    }),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.error ?? 'No se pudo completar la conexión.');
                finish();
                if (json.warning) setWarning(json.warning);
                router.refresh();
            } catch (err) {
                finish(err instanceof Error ? err.message : 'Error inesperado.');
            }
        };

        window.FB.login(
            (response) => {
                void handle(response);
                return undefined;
            },
            {
                config_id: configId,
                response_type: 'code',
                override_default_response_type: true,
                extras: {
                    setup: {},
                    // Sin versión Meta sirve la v4. La v5 (coexistencia por defecto)
                    // falló con esta app: "Identificador de la app no válido" al
                    // pasar del número. En v4 la coexistencia se pide así:
                    featureType: 'whatsapp_business_app_onboarding',
                    sessionInfoVersion: '3',
                },
            },
        );
    }, [configId, router]);

    return (
        <div className="space-y-4">
            <button
                type="button"
                onClick={launch}
                disabled={!sdkReady || working}
                className="inline-flex items-center gap-2 rounded-full bg-[#6F7508] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5C6106] disabled:cursor-not-allowed disabled:opacity-60"
            >
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <WhatsAppLogo className="h-4 w-4" />}
                {working ? 'Conectando…' : 'Conectar con la app WhatsApp Business'}
            </button>

            {error && (
                <p role="alert" className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {error}
                </p>
            )}
            {warning && (
                <p role="alert" className="rounded-2xl bg-[#FEF3C7] px-4 py-3 text-sm text-[#B45309]">
                    {warning}
                </p>
            )}

            <ul className="space-y-1.5 text-[13px] leading-relaxed text-[#5E625B]">
                <li>El número sigue funcionando en el celular: lo que contesten desde ahí aparece en la bandeja y la IA no se mete en ese chat.</li>
                <li>Si en la ventana de Meta aceptan compartir el historial, se traen los chats de los últimos 6 meses.</li>
                <li>WhatsApp Web y el escritorio se desvinculan; hay que volver a vincularlos. La app de Windows deja de funcionar: usen WhatsApp Web.</li>
                <li>Abran la app del celular al menos una vez cada 13 días, o Meta corta la conexión.</li>
            </ul>
        </div>
    );
}
