'use client';

import Image from 'next/image';
import { useEffect, useState, useSyncExternalStore } from 'react';

type Scenario = { name: string; message: string; reply: string; action: string };

// Conversaciones de ejemplo (sin datos reales): qué hace la asesora virtual con los proyectos.
const SCENARIOS: Record<'es' | 'en', Scenario[]> = {
    es: [
        {
            name: 'Laura',
            message: 'Hola, ¿tienen apartamentos que apliquen a Mi Casa Ya?',
            reply: 'Sí. Cuéntame los ingresos de tu hogar y te digo qué proyectos te sirven y cuánto subsidio podrías recibir.',
            action: 'Respondió con la información de los proyectos',
        },
        {
            name: 'Andrés',
            message: '¿Dónde queda la sala de ventas y a qué hora abren?',
            reply: 'Te comparto la ubicación y el horario. ¿Quieres que un asesor te espere para la visita?',
            action: 'Dio la ubicación y el horario de la sala',
        },
        {
            name: 'Camila',
            message: 'Ya separé mi apartamento, ¿cómo va la escrituración?',
            reply: 'Te paso con una asesora para revisar tu caso.',
            action: 'Pasó la conversación a una asesora',
        },
    ],
    en: [
        {
            name: 'Laura',
            message: 'Hi, do you have apartments that qualify for Mi Casa Ya?',
            reply: 'Yes. Tell me your household income and I will tell you which projects fit and how much subsidy you could get.',
            action: 'Answered with the project information',
        },
        {
            name: 'Andrés',
            message: 'Where is the sales room and what time do you open?',
            reply: 'Here are the location and hours. Would you like an advisor to meet you for the visit?',
            action: 'Shared the sales room location and hours',
        },
        {
            name: 'Camila',
            message: 'I already reserved my apartment, how is the deed going?',
            reply: 'Let me pass you to an advisor to review your case.',
            action: 'Handed the chat to an advisor',
        },
    ],
};

type Phase = 'message' | 'typing' | 'reply' | 'done';

// Tiempos de cada conversación (ms desde que llega el mensaje).
const T_TYPING = 900;
const T_REPLY = 2300;
const T_DONE = 2900;
const T_NEXT = 5400;
const T_RESTART = 3600;

const REDUCE = '(prefers-reduced-motion: reduce)';
function subscribeReduce(cb: () => void) {
    const mq = window.matchMedia(REDUCE);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
}

export function LoginFeed({ lang }: { lang: string }) {
    const scenarios = lang === 'en' ? SCENARIOS.en : SCENARIOS.es;
    const [running, setRunning] = useState(1); // conversaciones visibles
    const [livePhase, setPhase] = useState<Phase>('message');
    const [cycle, setCycle] = useState(0);
    // Con movimiento reducido se muestra el estado final, quieto.
    const still = useSyncExternalStore(subscribeReduce, () => window.matchMedia(REDUCE).matches, () => false);
    const count = still ? scenarios.length : running;
    const phase: Phase = still ? 'done' : livePhase;

    useEffect(() => {
        if (still) return;
        const timers = [
            setTimeout(() => setPhase('typing'), T_TYPING),
            setTimeout(() => setPhase('reply'), T_REPLY),
            setTimeout(() => setPhase('done'), T_DONE),
            setTimeout(
                () => {
                    if (count < scenarios.length) {
                        setRunning((c) => c + 1);
                    } else {
                        setRunning(1);
                        setCycle((c) => c + 1);
                    }
                    setPhase('message');
                },
                count < scenarios.length ? T_NEXT : T_NEXT + T_RESTART,
            ),
        ];
        return () => timers.forEach(clearTimeout);
    }, [count, cycle, still, scenarios.length]);

    // La más reciente arriba, abierta; las anteriores, compactas debajo.
    const visible = scenarios.slice(0, count).map((s, i) => ({ s, i })).reverse();

    return (
        <figure>
            <ol aria-hidden="true" className="space-y-2.5 [@media(max-height:820px)]:[&>li:nth-child(n+3)]:hidden">
                {visible.map(({ s, i }, pos) =>
                    pos === 0 ? (
                        <li key={`${cycle}-${i}`} className="aviso-entra rounded-[22px] bg-white p-5 shadow-[0_24px_48px_-20px_rgba(18,20,18,0.5)]">
                            <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF2C4] text-sm font-semibold text-[#5C6106]">
                                    {s.name[0]}
                                </span>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold leading-tight text-[#1C1F1D]">{s.name}</p>
                                    <p className="text-xs text-[#5E625B]">WhatsApp · {lang === 'en' ? 'now' : 'ahora'}</p>
                                </div>
                            </div>
                            <p className="mt-3 text-[15px] leading-snug text-[#1C1F1D]">{s.message}</p>

                            <div className="mt-4 border-t border-[#EFEFEB] pt-4">
                                <div className="flex items-center gap-2">
                                    <Image src="/favicon.png" alt="" width={18} height={18} className="rounded-[5px]" />
                                    <span className="text-xs font-medium text-[#5E625B]">
                                        {lang === 'en' ? 'Virtual assistant' : 'Asesora virtual'}
                                    </span>
                                </div>
                                <div className="mt-2">
                                    {phase === 'message' || phase === 'typing' ? (
                                        <span className="inline-flex gap-1 py-1.5">
                                            <span className="h-1.5 w-1.5 escribe rounded-full bg-[#C2C6B4] [animation-delay:-0.3s]" />
                                            <span className="h-1.5 w-1.5 escribe rounded-full bg-[#C2C6B4] [animation-delay:-0.15s]" />
                                            <span className="h-1.5 w-1.5 escribe rounded-full bg-[#C2C6B4]" />
                                        </span>
                                    ) : (
                                        <p className="aviso-texto text-sm leading-relaxed text-[#34466B]">{s.reply}</p>
                                    )}
                                </div>
                                <div
                                    className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                        phase === 'done' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                                    }`}
                                >
                                <div className="overflow-hidden">
                                <p className="mt-3 inline-flex items-center gap-2 text-[13px] font-medium text-[#15803D]">
                                    <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#DCFCE7]">
                                        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none">
                                            <path
                                                d="M2.5 6.2 5 8.6 9.5 3.6"
                                                stroke="currentColor"
                                                strokeWidth="1.8"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                className={phase === 'done' && !still ? 'check-dibuja' : undefined}
                                            />
                                        </svg>
                                    </span>
                                    {s.action}
                                </p>
                                </div>
                                </div>
                            </div>
                        </li>
                    ) : (
                        <li
                            key={`${cycle}-${i}`}
                            className="flex items-center gap-3 rounded-2xl bg-[#5C6106] px-4 py-3 text-sm text-white"
                        >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-semibold">
                                {s.name[0]}
                            </span>
                            <span className="font-medium">{s.name}</span>
                            <span className="min-w-0 truncate text-[#EFF2C4]">{s.action}</span>
                            <svg viewBox="0 0 12 12" className="ml-auto h-3 w-3 shrink-0" fill="none" aria-hidden="true">
                                <path d="M2.5 6.2 5 8.6 9.5 3.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </li>
                    ),
                )}
            </ol>
            <figcaption className="mt-4 text-[13px] font-medium text-white">
                {lang === 'en' ? 'Sample conversations' : 'Conversaciones de ejemplo'}
            </figcaption>
        </figure>
    );
}
