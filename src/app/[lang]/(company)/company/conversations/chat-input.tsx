'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    Send, Paperclip, X, FileText, Image as ImageIcon,
    AlertTriangle, Loader2, ChevronLeft, Mic, Square,
} from "lucide-react";
import { sendMessage, sendMediaMessage } from './actions';
import { useRealtimeData } from './realtime-context';
import { getWhatsAppTemplates, sendTemplateMessage } from '@/lib/template-actions';
import { cn } from '@/lib/utils';
import { Mp3Encoder } from '@breezystack/lamejs';
import { useDictionary } from '@/lib/i18n-context';

const MAX_FILE_SIZE = 16 * 1024 * 1024; // 16MB (WhatsApp limit)
const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_RECORDING_MS = 120_000; // 2 minutes max

const ACCEPTED_TYPES: Record<string, string[]> = {
    image: ['image/jpeg', 'image/png', 'image/webp'],
    video: ['video/mp4', 'video/3gpp'],
    audio: ['audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/amr', 'audio/ogg'],
    document: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain',
        'application/zip',
    ],
};

function getMediaType(mimeType: string): string {
    for (const [type, mimes] of Object.entries(ACCEPTED_TYPES)) {
        if (mimes.includes(mimeType)) return type;
    }
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType.startsWith('audio/')) return 'audio';
    return 'document';
}

function getAllAcceptedTypes(): string {
    return Object.values(ACCEPTED_TYPES).flat().join(',');
}

function formatDuration(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Convert a Blob/File to a base64 data URL using browser-native FileReader */
function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

/** Convert recorded audio blob to MP3 using lamejs (WhatsApp requires mp3/ogg/aac) */
async function convertToMp3(blob: Blob): Promise<Blob> {
    // Decode the recording with AudioContext
    const arrayBuffer = await blob.arrayBuffer();
    const audioCtx = new AudioContext();
    let audioBuffer: AudioBuffer;
    try {
        audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    } finally {
        await audioCtx.close();
    }

    const sampleRate = audioBuffer.sampleRate;
    const channels = 1; // Mono for voice notes
    const kbps = 128;

    // Get mono audio data (mix down if stereo)
    let samples: Float32Array;
    if (audioBuffer.numberOfChannels > 1) {
        const left = audioBuffer.getChannelData(0);
        const right = audioBuffer.getChannelData(1);
        samples = new Float32Array(left.length);
        for (let i = 0; i < left.length; i++) {
            samples[i] = (left[i] + right[i]) / 2;
        }
    } else {
        samples = audioBuffer.getChannelData(0);
    }

    // Convert Float32 [-1,1] to Int16
    const int16 = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }

    // Encode to MP3
    const encoder = new Mp3Encoder(channels, sampleRate, kbps);
    const mp3Parts: Uint8Array[] = [];
    const blockSize = 1152;

    for (let i = 0; i < int16.length; i += blockSize) {
        const chunk = int16.subarray(i, i + blockSize);
        const mp3buf = encoder.encodeBuffer(chunk);
        if (mp3buf.length > 0) mp3Parts.push(new Uint8Array(mp3buf));
    }
    const end = encoder.flush();
    if (end.length > 0) mp3Parts.push(new Uint8Array(end));

    return new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
}

/** Upload audio blob to server via FormData */
async function uploadVoiceNote(blob: Blob, fileName: string): Promise<{ url: string; mimeType: string } | null> {
    const formData = new FormData();
    formData.append('file', blob, fileName);

    const res = await fetch('/api/voice-upload', { method: 'POST', body: formData });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Upload failed' }));
        throw new Error(err.error || 'Upload failed');
    }
    return res.json();
}

interface TemplateComponent {
    type: string;
    text?: string;
    format?: string;
    parameters?: { type: string; text?: string }[];
    example?: { body_text?: string[][] };
}

interface Template {
    name: string;
    language: string;
    status: string;
    category: string;
    components: TemplateComponent[];
}

interface ChatInputProps {
    conversationId: string;
    channelType?: string;
    /** Channel of THIS conversation — templates are WABA-specific per number. */
    channelId?: string;
    contactId?: string;
}

export default function ChatInput({ conversationId, channelType, channelId, contactId }: ChatInputProps) {
    const [message, setMessage] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [filePreview, setFilePreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const router = useRouter();
    const { markAsRead, conversations } = useRealtimeData();
    const markedRef = useRef(false);
    // Synchronous send lock: isSending state updates on the next render, so two
    // rapid Enter presses could both pass the guard and double-send. A ref flips
    // immediately.
    const sendingLockRef = useRef(false);
    const dict = useDictionary();
    const t = dict.conversations || {};
    const ui = dict.ui || {};

    // Voice recording state
    const [isRecording, setIsRecording] = useState(false);
    const [recordingDuration, setRecordingDuration] = useState(0);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // Template state
    const [showTemplateSelector, setShowTemplateSelector] = useState(false);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [loadingTemplates, setLoadingTemplates] = useState(false);
    const [templateError, setTemplateError] = useState('');
    const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
    const [paramValues, setParamValues] = useState<Record<string, string>>({});
    const [sendingTemplate, setSendingTemplate] = useState(false);
    const [templateStep, setTemplateStep] = useState<'list' | 'params'>('list');

    // Compute window expired status
    const isWhatsApp = channelType === 'WHATSAPP';
    const conv = conversations.find(c => c.id === conversationId);
    const lastInboundAt = conv?.lastInboundAt;

    const isWindowExpired = isWhatsApp && (
        !lastInboundAt ||
        (Date.now() - new Date(lastInboundAt).getTime()) > WINDOW_MS
    );

    // Reset state when switching conversations
    useEffect(() => {
        markedRef.current = false;
        setSelectedFile(null);
        setFilePreview(null);
        setShowTemplateSelector(false);
        setSelectedTemplate(null);
        setParamValues({});
        setTemplateStep('list');
        stopRecording();
    }, [conversationId]);

    // Cleanup
    useEffect(() => {
        return () => {
            if (filePreview && filePreview.startsWith('blob:')) {
                URL.revokeObjectURL(filePreview);
            }
            stopRecording();
        };
    }, [filePreview]);

    const handleChange = (value: string) => {
        setMessage(value);
        if (!markedRef.current && value.length > 0) {
            markedRef.current = true;
            markAsRead(conversationId);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > MAX_FILE_SIZE) {
            alert(t.fileSizeExceeded);
            return;
        }

        setSelectedFile(file);

        if (file.type.startsWith('image/')) {
            setFilePreview(URL.createObjectURL(file));
        } else {
            setFilePreview(null);
        }
    };

    const removeFile = () => {
        setSelectedFile(null);
        if (filePreview && filePreview.startsWith('blob:')) {
            URL.revokeObjectURL(filePreview);
        }
        setFilePreview(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    // --- Voice Recording ---
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            // Use whatever format the browser supports - we convert to WAV before sending
            const mimeType = MediaRecorder.isTypeSupported('audio/webm; codecs=opus')
                ? 'audio/webm; codecs=opus'
                : MediaRecorder.isTypeSupported('audio/ogg; codecs=opus')
                    ? 'audio/ogg; codecs=opus'
                    : MediaRecorder.isTypeSupported('audio/mp4')
                        ? 'audio/mp4'
                        : '';

            const recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);
            mediaRecorderRef.current = recorder;
            audioChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    audioChunksRef.current.push(e.data);
                }
            };

            recorder.start(250);
            setIsRecording(true);
            setRecordingDuration(0);

            recordingTimerRef.current = setInterval(() => {
                setRecordingDuration(prev => {
                    if (prev >= MAX_RECORDING_MS / 1000) {
                        stopAndSendRecording();
                        return prev;
                    }
                    return prev + 1;
                });
            }, 1000);
        } catch {
            alert(t.micPermissionError);
        }
    };

    const stopRecording = () => {
        if (recordingTimerRef.current) {
            clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setIsRecording(false);
        setRecordingDuration(0);
    };

    const cancelRecording = () => {
        audioChunksRef.current = [];
        stopRecording();
    };

    const stopAndSendRecording = async () => {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;

        return new Promise<void>((resolve) => {
            const recorder = mediaRecorderRef.current!;

            recorder.onstop = async () => {
                stopRecording();

                const chunks = audioChunksRef.current;
                if (chunks.length === 0) { resolve(); return; }

                const rawBlob = new Blob(chunks, { type: recorder.mimeType });
                audioChunksRef.current = [];

                setIsSending(true);
                try {
                    // Convert to MP3 (WhatsApp requires mp3/ogg/aac, doesn't accept webm)
                    const mp3Blob = await convertToMp3(rawBlob);
                    const fileName = `voice-note-${Date.now()}.mp3`;
                    const upload = await uploadVoiceNote(mp3Blob, fileName);

                    if (!upload) throw new Error('Upload failed');

                    const result = await sendMediaMessage(
                        conversationId,
                        '',
                        upload.url,
                        'audio',
                        'audio/mpeg',
                        fileName
                    );

                    if (result.success) {
                        router.refresh();
                    } else if (result.windowExpired) {
                        setShowTemplateSelector(true);
                    } else {
                        alert(result.message || t.errorSendingVoice);
                    }
                } catch (error) {
                    console.error('Error sending voice note:', error);
                    alert(t.errorSendingVoiceRetry);
                } finally {
                    setIsSending(false);
                }
                resolve();
            };

            recorder.stop();
        });
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!message.trim() && !selectedFile) || isSending || sendingLockRef.current) return;

        sendingLockRef.current = true;
        setIsSending(true);
        try {
            let result: any;

            if (selectedFile) {
                const dataUrl = await blobToDataUrl(selectedFile);
                const mediaType = getMediaType(selectedFile.type);

                result = await sendMediaMessage(conversationId, message, dataUrl, mediaType, selectedFile.type, selectedFile.name);
                removeFile();
            } else {
                result = await sendMessage(conversationId, message);
            }

            if (result.success) {
                setMessage('');
                router.refresh();
            } else if (result.windowExpired) {
                setShowTemplateSelector(true);
            } else {
                alert(result.message || 'Failed to send message');
            }
        } catch (error) {
            console.error('Error sending message:', error);
            alert('An unexpected error occurred.');
        } finally {
            sendingLockRef.current = false;
            setIsSending(false);
        }
    };

    // Template functions
    const loadTemplates = useCallback(async () => {
        setLoadingTemplates(true);
        setTemplateError('');
        const result = await getWhatsAppTemplates('APPROVED', channelId);
        if (result.success && result.templates) {
            setTemplates(result.templates);
        } else {
            setTemplateError(result.error || ui.unknown);
        }
        setLoadingTemplates(false);
    }, [ui.unknown, channelId]);

    const handleOpenTemplateSelector = () => {
        setShowTemplateSelector(true);
        setTemplateStep('list');
        setSelectedTemplate(null);
        setParamValues({});
        if (templates.length === 0) {
            loadTemplates();
        }
    };

    const getBodyParams = (template: Template): string[] => {
        const bodyComponent = template.components.find((c) => c.type === 'BODY');
        if (!bodyComponent?.text) return [];
        const matches = bodyComponent.text.match(/\{\{(\d+)\}\}/g);
        if (!matches) return [];
        return [...new Set(matches)].sort();
    };

    const getHeaderParams = (template: Template): string[] => {
        const headerComponent = template.components.find((c) => c.type === 'HEADER');
        if (headerComponent?.format !== 'TEXT' || !headerComponent?.text) return [];
        const matches = headerComponent.text.match(/\{\{(\d+)\}\}/g);
        if (!matches) return [];
        return [...new Set(matches)].sort();
    };

    const templateNeedsParams = (template: Template): boolean =>
        getHeaderParams(template).length > 0 || getBodyParams(template).length > 0;

    const getHeaderPreviewText = (template: Template): string => {
        const headerComponent = template.components.find((c) => c.type === 'HEADER');
        if (headerComponent?.format !== 'TEXT' || !headerComponent?.text) return '';
        let text = headerComponent.text;
        getHeaderParams(template).forEach((p) => {
            const idx = p.replace(/[{}]/g, '');
            text = text.replace(p, paramValues[`h${idx}`] || p);
        });
        return text;
    };

    const getPreviewText = (template: Template): string => {
        const bodyComponent = template.components.find((c) => c.type === 'BODY');
        if (!bodyComponent?.text) return '';
        let text = bodyComponent.text;
        const params = getBodyParams(template);
        params.forEach((p) => {
            const idx = p.replace(/[{}]/g, '');
            const value = paramValues[idx] || p;
            text = text.replace(p, value);
        });
        return text;
    };

    const handleSelectTemplate = (tmpl: Template) => {
        setSelectedTemplate(tmpl);
        setParamValues({});
        if (templateNeedsParams(tmpl)) {
            setTemplateStep('params');
        }
    };

    const handleSendTemplate = async () => {
        if (!selectedTemplate || !contactId) return;

        setSendingTemplate(true);

        const components: any[] = [];
        const headerParams = getHeaderParams(selectedTemplate);
        if (headerParams.length > 0) {
            components.push({
                type: 'header',
                parameters: headerParams.map((p) => ({
                    type: 'text',
                    text: paramValues[`h${p.replace(/[{}]/g, '')}`] || '',
                })),
            });
        }
        const bodyParams = getBodyParams(selectedTemplate);
        if (bodyParams.length > 0) {
            components.push({
                type: 'body',
                parameters: bodyParams.map((p) => ({
                    type: 'text',
                    text: paramValues[p.replace(/[{}]/g, '')] || '',
                })),
            });
        }

        const result = await sendTemplateMessage({
            contactId,
            channelId,
            templateName: selectedTemplate.name,
            templateLanguage: selectedTemplate.language,
            templateComponents: components,
            templateBody: [getHeaderPreviewText(selectedTemplate), getPreviewText(selectedTemplate)]
                .filter(Boolean)
                .join('\n\n'),
        });

        setSendingTemplate(false);

        if (result.success) {
            setShowTemplateSelector(false);
            setSelectedTemplate(null);
            setParamValues({});
            setTemplateStep('list');
            router.refresh();
        } else {
            alert(result.error || t.errorSendingTemplate);
        }
    };

    // Show expired window banner + template selector for WhatsApp
    if (isWindowExpired) {
        return (
            <div className="p-4 border-t bg-background">
                {!showTemplateSelector ? (
                    <div className="flex flex-col items-center gap-3 py-2">
                        <div className="flex items-center gap-2 text-amber-700 bg-amber-50 px-4 py-2.5 rounded-lg w-full">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <div className="text-sm">
                                <p>{t.windowExpiredMsg}</p>
                                {lastInboundAt && (
                                    <p className="text-xs text-amber-600 mt-1">
                                        {t.lastClientMessage} {new Date(lastInboundAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })} a las {new Date(lastInboundAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                )}
                            </div>
                        </div>
                        <Button onClick={handleOpenTemplateSelector} className="w-full" variant="default">
                            <Send className="h-4 w-4 mr-2" />
                            {t.sendTemplate}
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h4 className="text-sm font-medium">
                                {templateStep === 'list' ? t.selectTemplateTitle : t.completeParams}
                            </h4>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    if (templateStep === 'params') {
                                        setTemplateStep('list');
                                        setSelectedTemplate(null);
                                    } else {
                                        setShowTemplateSelector(false);
                                    }
                                }}
                            >
                                {templateStep === 'params' ? (
                                    <><ChevronLeft className="h-4 w-4 mr-1" /> {ui.back}</>
                                ) : (
                                    <><X className="h-4 w-4 mr-1" /> {ui.close}</>
                                )}
                            </Button>
                        </div>

                        {templateStep === 'list' && (
                            <>
                                {loadingTemplates ? (
                                    <div className="flex items-center justify-center py-6">
                                        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                                        <span className="ml-2 text-sm text-muted-foreground">{t.loadingTemplates}</span>
                                    </div>
                                ) : templateError ? (
                                    <div className="text-center py-4">
                                        <p className="text-sm text-destructive">{templateError}</p>
                                        <Button variant="outline" size="sm" className="mt-2" onClick={loadTemplates}>
                                            {ui.retry}
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="max-h-48 overflow-y-auto border rounded-md divide-y">
                                        {templates.map((tmpl) => {
                                            const body = tmpl.components.find((c) => c.type === 'BODY');
                                            const isSelected = selectedTemplate?.name === tmpl.name && selectedTemplate?.language === tmpl.language;
                                            return (
                                                <button
                                                    key={`${tmpl.name}-${tmpl.language}`}
                                                    className={cn(
                                                        'w-full text-left px-3 py-2.5 hover:bg-muted/50 transition-colors',
                                                        isSelected && 'bg-primary/5 border-l-2 border-primary'
                                                    )}
                                                    onClick={() => handleSelectTemplate(tmpl)}
                                                >
                                                    <div className="flex items-center gap-2 mb-0.5">
                                                        <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                        <span className="font-medium text-sm">{tmpl.name}</span>
                                                        <Badge variant="outline" className="text-[10px] px-1 h-4">
                                                            {tmpl.language}
                                                        </Badge>
                                                    </div>
                                                    {body?.text && (
                                                        <p className="text-xs text-muted-foreground line-clamp-2 pl-5">
                                                            {body.text}
                                                        </p>
                                                    )}
                                                </button>
                                            );
                                        })}
                                        {templates.length === 0 && (
                                            <p className="text-xs text-muted-foreground p-3 text-center">
                                                {t.noApprovedTemplates}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {selectedTemplate && !templateNeedsParams(selectedTemplate) && (
                                    <Button onClick={handleSendTemplate} disabled={sendingTemplate} className="w-full">
                                        {sendingTemplate ? (
                                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                        ) : (
                                            <Send className="h-4 w-4 mr-2" />
                                        )}
                                        {sendingTemplate ? ui.sending : t.sendTemplate}
                                    </Button>
                                )}
                            </>
                        )}

                        {templateStep === 'params' && selectedTemplate && (
                            <>
                                <div className="space-y-2">
                                    {getHeaderParams(selectedTemplate).map((p) => {
                                        const idx = p.replace(/[{}]/g, '');
                                        const key = `h${idx}`;
                                        return (
                                            <div key={key} className="space-y-1">
                                                <Label className="text-xs">{t.header || 'Encabezado'} · {t.parameter} {idx}</Label>
                                                <Input
                                                    placeholder={`${t.valueFor} ${p}`}
                                                    value={paramValues[key] || ''}
                                                    onChange={(e) =>
                                                        setParamValues((prev) => ({ ...prev, [key]: e.target.value }))
                                                    }
                                                    className="h-8 text-sm"
                                                />
                                            </div>
                                        );
                                    })}
                                    {getBodyParams(selectedTemplate).map((p) => {
                                        const idx = p.replace(/[{}]/g, '');
                                        return (
                                            <div key={idx} className="space-y-1">
                                                <Label className="text-xs">{t.parameter} {idx}</Label>
                                                <Input
                                                    placeholder={`${t.valueFor} ${p}`}
                                                    value={paramValues[idx] || ''}
                                                    onChange={(e) =>
                                                        setParamValues((prev) => ({ ...prev, [idx]: e.target.value }))
                                                    }
                                                    className="h-8 text-sm"
                                                />
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="border rounded-md p-2.5 bg-muted/50">
                                    <p className="text-xs text-muted-foreground mb-1">{t.preview}</p>
                                    {getHeaderPreviewText(selectedTemplate) && (
                                        <p className="text-sm font-semibold whitespace-pre-wrap mb-1">{getHeaderPreviewText(selectedTemplate)}</p>
                                    )}
                                    <p className="text-sm whitespace-pre-wrap">{getPreviewText(selectedTemplate)}</p>
                                </div>

                                <Button onClick={handleSendTemplate} disabled={sendingTemplate} className="w-full">
                                    {sendingTemplate ? (
                                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                    ) : (
                                        <Send className="h-4 w-4 mr-2" />
                                    )}
                                    {sendingTemplate ? ui.sending : t.sendTemplate}
                                </Button>
                            </>
                        )}
                    </div>
                )}
            </div>
        );
    }

    // Normal chat input
    return (
        <div className="bg-white py-3 px-5">
            {/* File preview */}
            {selectedFile && (
                <div className="mb-3 flex items-center gap-2 p-2 rounded-lg bg-[#EEEEEA] text-sm">
                    {filePreview ? (
                        <img src={filePreview} alt="Preview" className="h-12 w-12 rounded object-cover" />
                    ) : selectedFile.type.startsWith('image/') ? (
                        <ImageIcon className="h-8 w-8 text-[#5E625B]" />
                    ) : (
                        <FileText className="h-8 w-8 text-[#5E625B]" />
                    )}
                    <div className="flex-1 min-w-0">
                        <p className="truncate font-medium text-[#1C1F1D]">{selectedFile.name}</p>
                        <p className="text-xs text-[#5E625B]">
                            {(selectedFile.size / 1024).toFixed(0)} KB
                        </p>
                    </div>
                    <button type="button" onClick={removeFile} className="h-6 w-6 flex items-center justify-center rounded-full hover:bg-[#DFE0DA] transition-colors">
                        <X className="h-4 w-4 text-[#5E625B]" />
                    </button>
                </div>
            )}

            {/* Recording indicator */}
            {isRecording && (
                <div className="mb-3 flex items-center gap-3 p-3 rounded-lg bg-red-50 border border-red-200">
                    <span className="h-3 w-3 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-sm font-medium text-red-700 flex-1">
                        {t.recording} {formatDuration(recordingDuration)}
                    </span>
                    <button
                        type="button"
                        onClick={cancelRecording}
                        className="text-xs text-red-600 hover:text-red-700 font-medium px-2 py-1 rounded hover:bg-red-100"
                    >
                        {ui.cancel}
                    </button>
                    <button
                        type="button"
                        onClick={stopAndSendRecording}
                        disabled={isSending}
                        className="h-9 w-9 rounded-full bg-[#6F7508] hover:bg-[#5C6106] flex items-center justify-center transition-colors disabled:opacity-50"
                    >
                        {isSending ? (
                            <Loader2 className="h-[18px] w-[18px] animate-spin text-white" />
                        ) : (
                            <Send className="h-[18px] w-[18px] text-white" />
                        )}
                    </button>
                </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-3">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={getAllAcceptedTypes()}
                    onChange={handleFileSelect}
                    className="hidden"
                />

                {/* Attach button - circular, bg #EEEEEA */}
                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSending || isRecording}
                    className="h-9 w-9 shrink-0 rounded-full bg-[#EEEEEA] flex items-center justify-center hover:bg-[#DFE0DA] transition-colors disabled:opacity-50"
                >
                    <Paperclip className="h-[18px] w-[18px] text-[#5E625B]" />
                </button>

                {/* Input field - bg #F6F6F3, border #DFE0DA */}
                <input
                    value={message}
                    onChange={(e) => handleChange(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { handleSend(e); } }}
                    placeholder={selectedFile ? t.addOptionalMessage : t.typeMessage}
                    className="flex-1 bg-[#F7F7F7] border border-[#DFE0DA] rounded-xl py-2.5 px-3.5 text-[14px] text-[#1C1F1D] placeholder:text-[#8F938B] outline-none focus:border-[#6F7508] focus:bg-white focus:ring-1 focus:ring-[#6F7508]/20 transition-colors disabled:opacity-50"
                    disabled={isSending || isRecording}
                />

                {/* Mic button - circular, bg #EEEEEA, shows when empty */}
                {!message.trim() && !selectedFile && !isRecording && (
                    <button
                        type="button"
                        onClick={startRecording}
                        disabled={isSending}
                        className="h-9 w-9 shrink-0 rounded-full bg-[#EEEEEA] flex items-center justify-center hover:bg-[#DFE0DA] transition-colors disabled:opacity-50"
                        title={t.recordVoiceNote}
                    >
                        <Mic className="h-[18px] w-[18px] text-[#5E625B]" />
                    </button>
                )}

                {/* Send button - circular, green #6F7508, shows when there's content */}
                {(message.trim() || selectedFile) && (
                    <button
                        type="submit"
                        disabled={isSending || isRecording}
                        className="h-9 w-9 shrink-0 rounded-full bg-[#6F7508] hover:bg-[#5C6106] flex items-center justify-center transition-colors disabled:opacity-50"
                    >
                        <Send className="h-[18px] w-[18px] text-white" />
                    </button>
                )}
            </form>
        </div>
    );
}
