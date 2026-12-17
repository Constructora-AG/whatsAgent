'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { FileText, Download, Play, Pause, AlertCircle, X } from 'lucide-react';
import { useDictionary } from '@/lib/i18n-context';

interface Message {
    id: string;
    content: string;
    direction: string;
    createdAt: string | Date;
    mediaUrl?: string | null;
    mediaType?: string | null;
    mimeType?: string | null;
    fileName?: string | null;
    transcription?: string | null;
    /** 'phone' = lo escribió el equipo desde la app del celular (coexistencia). */
    origin?: string | null;
}

// Links dentro del texto de un mensaje: http(s)://… o www.…
const URL_PATTERN = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)/gi;
// Puntuación que suele cerrar la frase y no forma parte del link.
const TRAILING_PUNCTUATION = /[.,;:!?¡¿)\]}'"»]+$/;

/** Texto del mensaje con los links convertidos en enlaces que abren en otra pestaña. */
function LinkifiedText({ text, isOutbound }: { text: string; isOutbound: boolean }) {
    const parts: ReactNode[] = [];
    let last = 0;
    for (const match of text.matchAll(URL_PATTERN)) {
        const start = match.index ?? 0;
        let url = match[0];
        const trailing = url.match(TRAILING_PUNCTUATION)?.[0] ?? '';
        if (trailing) url = url.slice(0, -trailing.length);
        if (!url) continue;
        if (start > last) parts.push(text.slice(last, start));
        const href = url.toLowerCase().startsWith('www.') ? `https://${url}` : url;
        parts.push(
            <a
                key={start}
                href={href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={cn(
                    'underline underline-offset-2',
                    isOutbound ? 'text-primary-foreground decoration-primary-foreground/50' : 'text-primary decoration-primary/40',
                )}
            >
                {url}
            </a>,
        );
        last = start + url.length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return <>{parts}</>;
}

/**
 * Resolve the display URL for a message's media.
 * - "data:..." → use directly (outbound uploads before save)
 * - Everything else → proxy through /api/media to avoid CORS/auth issues
 */
function resolveMediaSrc(msg: Message): string | null {
    if (!msg.mediaUrl) return null;
    if (msg.mediaUrl.startsWith('data:')) {
        return msg.mediaUrl;
    }
    return `/api/media?messageId=${msg.id}`;
}

/**
 * Encode an AudioBuffer to a WAV Blob (universally playable).
 */
function audioBufferToWav(buffer: AudioBuffer): Blob {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const length = buffer.length * numChannels * 2; // 16-bit PCM
    const arrayBuffer = new ArrayBuffer(44 + length);
    const view = new DataView(arrayBuffer);

    // WAV header
    const writeStr = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + length, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // chunk size
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true); // bits per sample
    writeStr(36, 'data');
    view.setUint32(40, length, true);

    // Interleave channels and write 16-bit PCM
    const channels = [];
    for (let ch = 0; ch < numChannels; ch++) {
        channels.push(buffer.getChannelData(ch));
    }
    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
            const sample = Math.max(-1, Math.min(1, channels[ch][i]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
            offset += 2;
        }
    }

    return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function AudioPlayer({ src, mimeType, isOutbound, audioUnsupportedLabel }: { src: string; mimeType?: string | null; isOutbound: boolean; audioUnsupportedLabel: string }) {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [error, setError] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Use the src URL directly - let the browser's <audio> element handle format support
        // The media proxy (/api/media) serves with correct Content-Type headers
        setBlobUrl(src);
        setLoading(false);
    }, [src]);

    function formatTime(s: number) {
        if (!s || !isFinite(s)) return '0:00';
        const m = Math.floor(s / 60);
        const sec = Math.floor(s % 60);
        return `${m}:${sec.toString().padStart(2, '0')}`;
    }

    function togglePlay() {
        const a = audioRef.current;
        if (!a) return;
        if (a.paused) {
            a.play().catch(() => setError(true));
        } else {
            a.pause();
        }
    }

    function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
        const a = audioRef.current;
        if (!a || !duration) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        a.currentTime = pct * duration;
    }

    if (error) {
        return (
            <a
                href={src}
                download
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                    "flex items-center gap-2 p-2 rounded-lg border text-xs",
                    isOutbound
                        ? "border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/10"
                        : "border-border hover:bg-muted"
                )}
            >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{audioUnsupportedLabel}</span>
                <Download className="h-4 w-4 shrink-0" />
            </a>
        );
    }

    if (loading || !blobUrl) {
        return (
            <div className="flex items-center gap-2 min-w-[220px]">
                <div className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                    isOutbound ? "bg-primary-foreground/20" : "bg-primary/10"
                )}>
                    <div className="h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                </div>
                <div className="flex-1">
                    <div className="h-1.5 rounded-full bg-muted/50" />
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2 min-w-[220px]">
            <audio
                ref={audioRef}
                src={blobUrl}
                preload="metadata"
                onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
                onTimeUpdate={() => setProgress(audioRef.current?.currentTime || 0)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => { setPlaying(false); setProgress(0); }}
                onError={() => setError(true)}
            />
            <button
                onClick={togglePlay}
                className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors",
                    isOutbound
                        ? "bg-primary-foreground/20 hover:bg-primary-foreground/30 text-primary-foreground"
                        : "bg-primary/10 hover:bg-primary/20 text-primary"
                )}
            >
                {playing
                    ? <Pause className="h-3.5 w-3.5" />
                    : <Play className="h-3.5 w-3.5 ml-0.5" />
                }
            </button>
            <div className="flex-1 flex flex-col gap-0.5">
                <div
                    className="h-1.5 rounded-full bg-muted/50 cursor-pointer relative overflow-hidden"
                    onClick={handleSeek}
                >
                    <div
                        className={cn(
                            "h-full rounded-full transition-all",
                            isOutbound ? "bg-primary-foreground/60" : "bg-primary/60"
                        )}
                        style={{ width: duration ? `${(progress / duration) * 100}%` : '0%' }}
                    />
                </div>
                <span className={cn(
                    "text-[10px]",
                    isOutbound ? "text-primary-foreground/60" : "text-muted-foreground"
                )}>
                    {playing ? formatTime(progress) : formatTime(duration)}
                </span>
            </div>
        </div>
    );
}

function AudioTranscription({
    messageId,
    initial,
    isOutbound,
    t,
}: {
    messageId: string;
    initial?: string | null;
    isOutbound: boolean;
    t: Record<string, string>;
}) {
    const [text, setText] = useState<string | null>(initial ?? null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);

    async function transcribe() {
        setLoading(true);
        setError(false);
        try {
            const res = await fetch('/api/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messageId }),
            });
            const data = await res.json();
            if (res.ok && typeof data.transcription === 'string') {
                setText(data.transcription);
            } else {
                setError(true);
            }
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }

    const subtle = isOutbound ? 'text-primary-foreground/70' : 'text-muted-foreground';

    if (text) {
        return (
            <div className={cn('mt-1.5 border-t pt-1.5 text-sm', isOutbound ? 'border-primary-foreground/20' : 'border-border')}>
                <span className={cn('text-[10px] font-medium uppercase tracking-wide', subtle)}>{t.transcriptionLabel}</span>
                <p className="whitespace-pre-wrap">{text}</p>
            </div>
        );
    }

    return (
        <div className="mt-1.5">
            <button
                type="button"
                onClick={transcribe}
                disabled={loading}
                className={cn(
                    'flex items-center gap-1.5 text-[11px] font-medium transition-colors disabled:opacity-60',
                    isOutbound ? 'text-primary-foreground/80 hover:text-primary-foreground' : 'text-primary hover:text-primary/80'
                )}
            >
                {loading ? (
                    <>
                        <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        {t.transcribing}
                    </>
                ) : (
                    <>
                        <FileText className="h-3 w-3" />
                        {t.transcribe}
                    </>
                )}
            </button>
            {error && <p className={cn('text-[10px] mt-0.5', subtle)}>{t.transcriptionError}</p>}
        </div>
    );
}

function ImageThumbnail({ src, alt, fileName, isSticker }: { src: string; alt: string; fileName?: string | null; isSticker: boolean }) {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('keydown', onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open]);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="block p-0 border-0 bg-transparent cursor-zoom-in"
                aria-label="Ver imagen en grande"
            >
                <img
                    src={src}
                    alt={alt}
                    className={cn(
                        "rounded-lg max-w-full max-h-64 object-contain",
                        isSticker && "max-h-32"
                    )}
                    loading="lazy"
                />
            </button>
            {open && (
                <div
                    className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setOpen(false)}
                    role="dialog"
                    aria-modal="true"
                >
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setOpen(false); }}
                        className="absolute top-4 right-4 rounded-full bg-white/10 hover:bg-white/20 text-white p-2 backdrop-blur"
                        aria-label="Cerrar"
                    >
                        <X className="h-5 w-5" />
                    </button>
                    <a
                        href={src}
                        download={fileName || 'imagen'}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-4 right-16 rounded-full bg-white/10 hover:bg-white/20 text-white p-2 backdrop-blur"
                        aria-label="Descargar"
                    >
                        <Download className="h-5 w-5" />
                    </a>
                    <img
                        src={src}
                        alt={alt}
                        onClick={(e) => e.stopPropagation()}
                        className="max-w-[95vw] max-h-[95vh] object-contain rounded-md"
                    />
                </div>
            )}
        </>
    );
}

function MediaContent({ msg, t }: { msg: Message; t: Record<string, string> }) {
    const isOutbound = msg.direction === 'OUTBOUND';
    const src = resolveMediaSrc(msg);

    if (!src || !msg.mediaType) return null;

    switch (msg.mediaType) {
        case 'image':
        case 'sticker':
            return (
                <ImageThumbnail
                    src={src}
                    alt={msg.fileName || 'Imagen'}
                    fileName={msg.fileName}
                    isSticker={msg.mediaType === 'sticker'}
                />
            );

        case 'video':
            return (
                <video
                    src={src}
                    controls
                    className="rounded-lg max-w-full max-h-64"
                    preload="metadata"
                />
            );

        case 'audio':
            return <AudioPlayer src={src} mimeType={msg.mimeType} isOutbound={isOutbound} audioUnsupportedLabel={t.audioUnsupported} />;

        case 'document':
            return (
                <a
                    href={src}
                    download={msg.fileName || 'documento'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                        "flex items-center gap-2 p-2 rounded-lg border text-sm",
                        isOutbound
                            ? "border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/10"
                            : "border-border hover:bg-muted"
                    )}
                >
                    <FileText className="h-8 w-8 shrink-0" />
                    <div className="flex-1 min-w-0">
                        <p className="truncate font-medium">{msg.fileName || t.documentLabel}</p>
                        <p className="text-xs opacity-70">{msg.mimeType || t.fileLabel}</p>
                    </div>
                    <Download className="h-4 w-4 shrink-0" />
                </a>
            );

        default:
            return null;
    }
}

function formatDateDivider(date: Date, t: Record<string, string>): string {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffDays = Math.round((today.getTime() - msgDay.getTime()) / (24 * 60 * 60 * 1000));

    if (diffDays === 0) return t.today;
    if (diffDays === 1) return t.yesterday;
    if (diffDays < 7) {
        return date.toLocaleDateString(undefined, { weekday: 'long' });
    }
    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

function getDateKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function MessageList({ messages }: { messages: Message[] }) {
    const dict = useDictionary();
    const t = dict.conversations || {};
    const bottomRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Scroll to bottom when messages change
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages.length]);

    // Scroll to bottom on initial mount (instant, no animation)
    useEffect(() => {
        bottomRef.current?.scrollIntoView();
    }, []);

    let lastDateKey = '';

    return (
        <div ref={containerRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-3 bg-[#F6F6F3] dark:bg-background">
            {messages.map((msg) => {
                const isOutbound = msg.direction === 'OUTBOUND';
                const hasMedia = msg.mediaUrl && msg.mediaType;
                const isTemplate = msg.content.startsWith('[Plantilla:') && msg.content.endsWith(']');
                const isPlaceholder = !isTemplate && msg.content.startsWith('[') && msg.content.endsWith(']');

                const msgDate = new Date(msg.createdAt);
                const dateKey = getDateKey(msgDate);
                const showDivider = dateKey !== lastDateKey;
                lastDateKey = dateKey;

                return (
                    <div key={msg.id}>
                        {showDivider && (
                            <div className="flex items-center justify-center my-5">
                                <span className="bg-white dark:bg-zinc-800 text-muted-foreground text-[11px] font-medium px-3.5 py-1 rounded-full capitalize">
                                    {formatDateDivider(msgDate, t)}
                                </span>
                            </div>
                        )}
                        <div
                            className={cn(
                                "flex w-full",
                                isOutbound ? "justify-end" : "justify-start"
                            )}
                        >
                            <div
                                className={cn(
                                    // wrap-anywhere: un link o palabra larga se parte dentro del globo en vez de empujarlo a la derecha.
                                    "min-w-0 max-w-[72%] rounded-[18px] px-4 py-2.5 text-sm leading-relaxed wrap-anywhere",
                                    isOutbound
                                        ? "bg-primary text-primary-foreground rounded-tr-md"
                                        : "bg-white rounded-tl-md text-foreground shadow-[0_1px_2px_rgba(28,31,29,0.06)]"
                                )}
                            >
                                {hasMedia && <MediaContent msg={msg} t={t} />}
                                {msg.mediaType === 'audio' && (
                                    <AudioTranscription
                                        messageId={msg.id}
                                        initial={msg.transcription}
                                        isOutbound={isOutbound}
                                        t={t}
                                    />
                                )}
                                {isTemplate && (
                                    <p className={cn("whitespace-pre-wrap italic opacity-90", hasMedia && "mt-1.5")}>
                                        {msg.content.slice(1, -1)}
                                    </p>
                                )}
                                {msg.content && !isPlaceholder && !isTemplate && (
                                    <p className={cn("whitespace-pre-wrap", hasMedia && "mt-1.5")}>
                                        <LinkifiedText text={msg.content} isOutbound={isOutbound} />
                                    </p>
                                )}
                                <p className={cn(
                                    "text-[10px] mt-1 text-right opacity-80",
                                    isOutbound ? "text-primary-foreground/70" : "text-muted-foreground"
                                )}>
                                    {msg.origin === 'phone' && <span className="mr-1.5">{t.fromPhone || 'Desde el celular'} ·</span>}
                                    {msgDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </p>
                            </div>
                        </div>
                    </div>
                );
            })}
            <div ref={bottomRef} />
        </div>
    );
}
