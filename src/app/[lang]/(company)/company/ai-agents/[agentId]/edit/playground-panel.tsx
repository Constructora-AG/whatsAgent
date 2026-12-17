'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, RotateCcw, Loader2, MessageCircle, Info, Paperclip, X, FileText } from 'lucide-react';
import { CARD } from '@/lib/ui-surface';

type Attachment = { dataUrl: string; fileName: string; mimeType: string; isImage: boolean };
type MsgAttachment = { name: string; isImage: boolean; previewUrl?: string };
type ChatMessage = { id: string; role: 'user' | 'agent'; content: string; attachment?: MsgAttachment };

const MAX_FILE_BYTES = 3 * 1024 * 1024;

interface PlaygroundPanelProps {
    agentId: string;
}

export function PlaygroundPanel({ agentId }: PlaygroundPanelProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [attachment, setAttachment] = useState<Attachment | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const conversationIdRef = useRef<string | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, [messages, loading]);

    function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = ''; // allow re-selecting the same file
        if (!file) return;
        if (file.size > MAX_FILE_BYTES) {
            setError('El archivo es muy grande para la prueba (máx. 3 MB).');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const mimeType = file.type || 'application/octet-stream';
            setError(null);
            setAttachment({
                dataUrl: String(reader.result),
                fileName: file.name,
                mimeType,
                isImage: mimeType.startsWith('image/'),
            });
        };
        reader.readAsDataURL(file);
    }

    async function send() {
        const content = input.trim();
        if ((!content && !attachment) || loading) return;

        setError(null);
        const localId = `u-${messages.length}-${content.length}`;
        const sentAttachment = attachment;
        setMessages(prev => [...prev, {
            id: localId,
            role: 'user',
            content,
            attachment: sentAttachment
                ? { name: sentAttachment.fileName, isImage: sentAttachment.isImage, previewUrl: sentAttachment.isImage ? sentAttachment.dataUrl : undefined }
                : undefined,
        }]);
        setInput('');
        setAttachment(null);
        setLoading(true);

        try {
            const res = await fetch(`/api/ai-agents/${agentId}/playground`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    conversationId: conversationIdRef.current,
                    content,
                    media: sentAttachment
                        ? { dataUrl: sentAttachment.dataUrl, fileName: sentAttachment.fileName, mimeType: sentAttachment.mimeType }
                        : undefined,
                }),
            });
            const data = await res.json();

            if (!res.ok) {
                setError(data.error || 'No se pudo enviar el mensaje.');
                return;
            }

            conversationIdRef.current = data.conversationId;

            if (data.error) setError(data.error);

            const replies: ChatMessage[] = (data.responses || [])
                .filter((m: { direction: string }) => m.direction === 'OUTBOUND')
                .map((m: { id: string; content: string }) => ({ id: m.id, role: 'agent' as const, content: m.content }));

            if (replies.length === 0 && !data.error) {
                setError('El agente no generó respuesta. Verifica el prompt, los créditos o las API keys.');
            }

            setMessages(prev => [...prev, ...replies]);
        } catch {
            setError('Error de red. Inténtalo de nuevo.');
        } finally {
            setLoading(false);
        }
    }

    function reset() {
        conversationIdRef.current = null;
        setMessages([]);
        setError(null);
        setInput('');
        setAttachment(null);
    }

    const canSend = !loading && (!!input.trim() || !!attachment);

    return (
        <div id="probar" className={`${CARD} overflow-hidden scroll-mt-6`}>
            <div className="px-6 pt-6 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFEFEF] text-[#6A6969]">
                        <MessageCircle className="h-5 w-5" strokeWidth={1.6} fill="currentColor" fillOpacity={0.12} />
                    </span>
                    <h2 className="text-base font-semibold text-foreground">Probar agente</h2>
                </div>
                <button
                    type="button"
                    onClick={reset}
                    disabled={messages.length === 0 && !error && !attachment}
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground hover:bg-[#F6F6F3] hover:text-foreground disabled:opacity-40 transition-colors"
                >
                    <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
                </button>
            </div>

            {/* Warning banner */}
            <div className="mx-6 mb-4 flex items-start gap-2 rounded-2xl bg-[#F6F6F3] px-4 py-3 text-[12px] leading-relaxed text-muted-foreground">
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                <p>
                    Responde con la <strong className="font-medium text-foreground">versión guardada</strong> del agente.
                    Las conversaciones de prueba no aparecen en la bandeja ni en las estadísticas.
                </p>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="h-[420px] overflow-y-auto mx-3 rounded-[22px] px-4 py-4 space-y-3 bg-[#F6F6F3]">
                {messages.length === 0 && !loading && (
                    <div className="h-full flex flex-col items-center justify-center text-center text-[#8F938B]">
                        <MessageCircle className="h-8 w-8 mb-2 text-[#C8CAC2]" strokeWidth={1.6} />
                        <p className="text-[13px]">Escribe un mensaje o adjunta un archivo</p>
                        <p className="text-[12px] mt-0.5">como si fueras un cliente, y mira cómo responde el agente.</p>
                    </div>
                )}

                {messages.map(m => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                            className={`max-w-[85%] rounded-[18px] px-3.5 py-2 text-[14px] whitespace-pre-wrap break-words ${
                                m.role === 'user'
                                    ? 'bg-[#6F7508] text-white rounded-br-sm'
                                    : 'bg-white text-[#1C1F1D] rounded-bl-sm shadow-[0_1px_2px_rgba(28,31,29,0.06)]'
                            }`}
                        >
                            {m.attachment && (
                                <div className="mb-1.5">
                                    {m.attachment.isImage && m.attachment.previewUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={m.attachment.previewUrl} alt={m.attachment.name} className="max-h-40 rounded-lg" />
                                    ) : (
                                        <div className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] ${m.role === 'user' ? 'bg-white/20' : 'bg-[#EEEEEA]'}`}>
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                            <span className="truncate">{m.attachment.name}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                            {m.content}
                        </div>
                    </div>
                ))}

                {loading && (
                    <div className="flex justify-start">
                        <div className="bg-white rounded-[18px] rounded-bl-sm px-3.5 py-2.5 shadow-[0_1px_2px_rgba(28,31,29,0.06)]">
                            <Loader2 className="h-4 w-4 animate-spin text-[#8F938B]" />
                        </div>
                    </div>
                )}
            </div>

            {error && (
                <div className="px-4 py-2 bg-[#FEF2F2] border-t border-[#FECACA] text-[12px] text-[#DC2626]">
                    {error}
                </div>
            )}

            {/* Selected attachment chip */}
            {attachment && (
                <div className="flex items-center gap-2 px-4 pt-3 -mb-1">
                    <div className="flex items-center gap-2 rounded-lg border border-[#DFE0DA] bg-[#F6F6F3] px-2.5 py-1.5 text-[12px] text-[#373A35] max-w-full">
                        {attachment.isImage
                            ? <img src={attachment.dataUrl} alt="" className="h-6 w-6 rounded object-cover" />
                            : <FileText className="h-4 w-4 text-[#5E625B] shrink-0" />}
                        <span className="truncate max-w-[200px]">{attachment.fileName}</span>
                        <button type="button" onClick={() => setAttachment(null)} className="text-[#8F938B] hover:text-[#EF4444]">
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}

            {/* Input */}
            <div className="flex items-center gap-2 p-4">
                <input ref={fileInputRef} type="file" className="hidden" onChange={onPickFile}
                    accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt,.csv" />
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={loading}
                    title="Adjuntar archivo"
                    className="h-11 w-11 p-0 rounded-full border-[#DFE0DA] text-[#5E625B] shrink-0"
                >
                    <Paperclip className="h-4 w-4" />
                </Button>
                <Input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            send();
                        }
                    }}
                    placeholder="Escribe un mensaje de prueba..."
                    disabled={loading}
                    className="h-11 rounded-full border-[#DFE0DA] bg-[#F6F6F3] px-4 text-[14px] flex-1"
                />
                <Button
                    type="button"
                    onClick={send}
                    disabled={!canSend}
                    className="h-11 w-11 p-0 rounded-full bg-[#6F7508] hover:bg-[#5C6106] text-white shrink-0"
                >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
            </div>
        </div>
    );
}
