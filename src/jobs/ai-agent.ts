import { prisma } from '@/lib/prisma';
import { getOpenAIForCompany } from '@/lib/openai';
import { callAIProvider, detectProvider, getAnthropicForCompany, getGeminiKeyForCompany } from '@/lib/ai-provider';
import type { NormalizedMessage, NormalizedTool } from '@/lib/ai-provider';
import { sendChannelMessage, sendWhatsAppTypingIndicator } from '@/lib/channel-sender';
import { checkCreditBalance, deductCredits, logUsageOnly } from '@/lib/credits';
import { findLeastBusyAgent } from '@/lib/assign-agent';
import { transcribeMedia } from '@/lib/vision-ocr';
import { readChannelSecret } from '@/lib/channel-config';
import { transcribeMessageSafe } from '@/lib/transcribe';
import { aiPausedByPhone } from '@/lib/whatsapp-coexistence';

interface AiAgentResult {
    handled: boolean;
    transferredToHuman?: boolean;
    /** Diagnostic reason code when handled=false (used by the playground UI). */
    error?: string;
    /** Short, redacted error detail for debugging (never contains secrets). */
    errorDetail?: string;
}

/** Strip anything that looks like an API key/token before surfacing a message. */
function redactSecrets(text: string): string {
    return text
        .replace(/sk-[A-Za-z0-9_\-]{6,}/g, 'sk-***')
        .replace(/AIza[A-Za-z0-9_\-]{6,}/g, 'AIza***')
        .replace(/\b[A-Za-z0-9_\-]{40,}\b/g, '***');
}

/** Classify an engine error into a stable code for the playground. */
function classifyAiError(error: unknown): { code: string; detail: string } {
    const msg = error instanceof Error ? error.message : String(error);
    const detail = redactSecrets(msg).slice(0, 200);
    if (/decrypt|unable to authenticate data|invalid encrypted/i.test(msg)) return { code: 'decrypt_failed', detail };
    if (/credit balance|insufficient credits|insufficient_quota|exceeded your current quota|plans & billing/i.test(msg)) return { code: 'provider_credits', detail };
    // The agent produced a reply but the channel rejected the send. Surface the
    // real cause instead of a generic engine_error (e.g. expired 24h window).
    if (/window_expired|ventana de 24|24 horas/i.test(msg)) return { code: 'window_expired', detail };
    if (/whatsapp api error|messenger api error|instagram api error|channel not configured|no se pudo enviar/i.test(msg)) return { code: 'send_failed', detail };
    if (/api[\s_-]?key|authentication|x-api-key|401|credential|missing/i.test(msg)) return { code: 'provider_auth', detail };
    if (/429|rate[\s_-]?limit|overloaded|\b529\b/i.test(msg)) return { code: 'rate_limited', detail };
    if (/model|not[\s_-]?found|404|does not exist/i.test(msg)) return { code: 'model_error', detail };
    return { code: 'engine_error', detail };
}

const MAX_TOOL_ITERATIONS = 20;

// ── Main handler ────────────────────────────────────────────────────

export async function handleAiAgentResponse(
    conversationId: string,
    inboundMessage: string,
    opts?: { ignoreActiveCheck?: boolean; skipBuffer?: boolean; regenerateLast?: boolean },
): Promise<AiAgentResult> {
    try {
        const conversation = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                handledByAiAgent: {
                    include: { channels: true },
                },
                assignedAgents: { select: { id: true } },
                channel: true,
                contact: true,
                messages: {
                    // Most recent messages, not the oldest — otherwise once a
                    // conversation passes the limit the agent is frozen in the past
                    // and keeps repeating itself. Reversed to chronological below.
                    orderBy: { createdAt: 'desc' },
                    take: 30,
                },
            },
        });

        if (!conversation) {
            return { handled: false };
        }

        // Coexistencia: alguien del equipo contestó hace poco desde la app del
        // celular. La IA no se mete en una conversación que lleva una persona.
        if (aiPausedByPhone(conversation.phoneReplyAt)) {
            return { handled: false };
        }

        // If there are human agents assigned, the conversation was transferred — don't use AI
        if (conversation.assignedAgents.length > 0 && !conversation.handledByAiAgent) {
            return { handled: false };
        }

        // If the conversation is not handled by an AI agent, check if there's one for this channel
        let aiAgent = conversation.handledByAiAgent;

        if (!aiAgent) {
            // Find an active AI agent assigned to this channel
            aiAgent = await prisma.aiAgent.findFirst({
                where: {
                    companyId: conversation.companyId,
                    active: true,
                    channels: {
                        some: { id: conversation.channelId },
                    },
                },
                include: { channels: true },
            });

            if (!aiAgent) {
                return { handled: false };
            }

            // Assign the AI agent to the conversation
            await prisma.conversation.update({
                where: { id: conversationId },
                data: { handledByAiAgentId: aiAgent.id },
            });
        }

        if (!aiAgent.active && !opts?.ignoreActiveCheck) {
            return { handled: false };
        }

        console.log(`[AI Agent] ${aiAgent.name} | model: ${aiAgent.model}`);

        // Message buffering (debounce): wait for the customer to finish a burst of
        // rapid messages before replying, so the agent answers the full thought
        // instead of firing one (often duplicate) reply per fragment.
        const bufferSeconds = Math.min(30, Math.max(0, aiAgent.bufferSeconds ?? 0));
        if (bufferSeconds > 0 && !opts?.skipBuffer) {
            const triggerLatestId = conversation.messages.find(m => m.direction === 'INBOUND')?.id;
            await new Promise(r => setTimeout(r, bufferSeconds * 1000));
            const latestInbound = await prisma.message.findFirst({
                where: { conversationId, direction: 'INBOUND' },
                orderBy: { createdAt: 'desc' },
                select: { id: true },
            });
            // A newer message arrived during the wait → let that message's run reply
            // (it will do its own wait and pick up the full, latest context).
            if (latestInbound && latestInbound.id !== triggerLatestId) {
                return { handled: true };
            }
            // Reload history so the reply includes everything sent during the wait.
            const refreshed = await prisma.message.findMany({
                where: { conversationId },
                orderBy: { createdAt: 'desc' },
                take: 30,
            });
            conversation.messages = refreshed as typeof conversation.messages;
        }

        // Check for transfer keywords
        const lowerMessage = inboundMessage.toLowerCase().trim();
        const shouldTransfer = aiAgent.transferKeywords.some(keyword =>
            lowerMessage.includes(keyword.toLowerCase())
        );

        if (shouldTransfer) {
            await transferToHuman(conversationId, conversation.companyId);
            await sendChannelMessage({
                conversationId,
                companyId: conversation.companyId,
                content: 'Te estoy transfiriendo con un agente humano. Un momento por favor.',
                fromName: aiAgent.name,
            });
            return { handled: true, transferredToHuman: true };
        }

        // Fire-and-forget typing indicator (don't block on it)
        if (conversation.channel?.type === 'WHATSAPP') {
            const config = conversation.channel.configJson as { phoneNumberId?: string; accessToken?: string } | null;
            const waToken = readChannelSecret(config?.accessToken);
            // messages are newest-first, so the first INBOUND is the most recent one
            const lastInbound = conversation.messages.find(m => m.direction === 'INBOUND');
            if (config?.phoneNumberId && waToken && lastInbound?.providerMessageId) {
                sendWhatsAppTypingIndicator(
                    config.phoneNumberId,
                    waToken,
                    conversation.contact?.phone || '',
                    lastInbound.providerMessageId,
                ).catch(() => {});
            }
        }

        // Detect provider from model and run independent checks in parallel
        const provider = detectProvider(aiAgent.model);
        // AG Constructora: el agente responde con sus instrucciones y la base de
        // conocimiento de los proyectos (contextInfo); no usa herramientas externas.
        const creditResult = await checkCreditBalance(conversation.companyId, provider);

        // Credit check: if not using own key, must have credits
        if (!creditResult.usesOwnKey && !creditResult.hasCredits) {
            console.log(`[AI Agent] Company ${conversation.companyId} has no credits, skipping AI`);
            return { handled: false, error: 'no_credits_or_key' };
        }

        // Build chat history
        const messages: NormalizedMessage[] = [
            {
                role: 'system',
                content: buildSystemPrompt({
                    systemPrompt: aiAgent.systemPrompt,
                    contextInfo: aiAgent.contextInfo,
                    leadContext: conversation.leadContextJson as Record<string, unknown> | null,
                }),
            },
        ];

        // Manual "resume": tell the agent to catch up on everything the customer
        // sent while it was inactive and continue from there, without repeating
        // questions the customer already answered.
        if (opts?.regenerateLast) {
            messages.push({
                role: 'system',
                content: 'Estás retomando esta conversación tras una pausa. Lee TODO el historial (lo que escribió el cliente y lo que respondió el equipo) y continúa el proceso desde donde se quedó, según tu rol y tu objetivo. SIEMPRE debes escribir un mensaje útil para avanzar: si hay algo del cliente sin responder, respóndelo; si ya tienes lo necesario, da el siguiente paso (confirma, resume, agenda o pregunta lo que falte). NO te quedes sin responder ni dejes el turno vacío. No repitas preguntas ya respondidas ni vuelvas a empezar; responde de forma natural integrando todo el contexto.',
            });
        }

        // Messages were fetched newest-first; restore chronological order.
        const history = [...conversation.messages].reverse();
        // Manual "resume": drop trailing agent messages so the context ends on the
        // customer's last message and the model produces a fresh reply to it
        // (instead of seeing its own last turn and having nothing to answer).
        if (opts?.regenerateLast && history.some(m => m.direction === 'INBOUND')) {
            while (history.length && history[history.length - 1].direction !== 'INBOUND') {
                history.pop();
            }
        }

        // Transcribe inbound voice notes so the agent can "hear" them. Whisper
        // result is cached on the Message, so this is a no-op once transcribed
        // (and the UI's on-demand button reuses the same cached text).
        const untranscribedAudio = history.filter(
            m => m.direction === 'INBOUND' && m.mediaType === 'audio' && m.mediaUrl && !m.transcription,
        );
        if (untranscribedAudio.length) {
            await Promise.all(
                untranscribedAudio.map(async msg => {
                    const text = await transcribeMessageSafe(msg.id, conversation.companyId);
                    if (text) msg.transcription = text;
                }),
            );
        }

        // Transcribe inbound images/PDFs so ANY model (including text-only ones like
        // DeepSeek) can read them, and auto-segment the data into the contact. OCR is
        // done by a cheap vision provider behind the scenes; cached on the Message.
        const untranscribedDocs = history.filter(
            m => m.direction === 'INBOUND' && m.mediaUrl && !m.transcription &&
                (m.mediaType === 'image' || (m.mimeType || '').includes('pdf') || (m.fileName || '').toLowerCase().endsWith('.pdf')),
        );
        if (untranscribedDocs.length) {
            // Only the most recent docs: an old conversation can hold many, and the
            // function has a hard time budget. A failed OCR must NOT kill the reply —
            // the message just falls back to its "no se pudo leer" label below.
            const docsToTranscribe = untranscribedDocs.slice(-3);
            await Promise.all(docsToTranscribe.map(async msg => {
                try {
                    const { text } = await transcribeMedia(
                        { mediaUrl: msg.mediaUrl!, mimeType: msg.mimeType, fileName: msg.fileName, mediaType: msg.mediaType },
                        { companyId: conversation.companyId, usesOwnKey: creditResult.usesOwnKey, conversationId },
                    );
                    if (text.trim()) {
                        msg.transcription = text;
                        await prisma.message.update({ where: { id: msg.id }, data: { transcription: text } }).catch(() => {});
                    }
                } catch (err) {
                    console.error(`[AI Agent] OCR failed for message ${msg.id}:`, err instanceof Error ? err.message : err);
                }
            }));
        }

        for (const msg of history) {
            const role = msg.direction === 'INBOUND' ? 'user' : 'assistant';

            // For inbound media messages, replace content with a placeholder so the
            // agent is forced to call analyze_file (which uses detail:high) instead of
            // attempting OCR from a low-res inline image and hallucinating failures.
            if (msg.direction === 'INBOUND' && msg.mediaUrl) {
                const isPdfMsg = (msg.mimeType || '').includes('pdf') || (msg.fileName || '').toLowerCase().endsWith('.pdf');
                let label: string;
                if (msg.mediaType === 'image' || isPdfMsg) {
                    // Auto-transcribed above, so any model (incl. DeepSeek) can read it.
                    const transcript = (msg.transcription || '').trim();
                    label = transcript
                        ? `[${isPdfMsg ? 'PDF' : 'Imagen'} del cliente, transcrito] ${transcript}`
                        : `[${isPdfMsg ? 'PDF' : 'imagen'} recibido — no se pudo leer; pide al cliente que lo reenvíe más nítido o lo escriba]`;
                } else if (msg.mediaType === 'audio') {
                    // Voice note: feed its transcription so the agent answers what was
                    // actually said. The caption (msg.content) is just "[audio]".
                    const transcript = (msg.transcription || '').trim();
                    label = transcript
                        ? `[Nota de voz del cliente, transcrita] ${transcript}`
                        : '[nota de voz recibida — no se pudo transcribir; pide al cliente que la escriba o la repita]';
                } else {
                    label = `[archivo recibido: ${msg.mediaType || 'documento'} — no puedes abrirlo; si es importante, pide al cliente que lo describa]`;
                }
                messages.push({ role: 'user', content: label });
            } else {
                messages.push({ role, content: msg.content || '' });
            }
        }

        // Build tools array (conditional based on agent config)
        const tools: NormalizedTool[] = [];
        console.log(`[AI Agent] Tools loaded: ${tools.map(t => t.name).join(', ')}`);

        // Function calling loop
        let totalPromptTokens = 0;
        let totalCompletionTokens = 0;
        let totalTokens = 0;
        let replyContent: string | null = null;
        let usesOwnKey = creditResult.usesOwnKey;

        for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
            const completion = await callAIProvider({
                model: aiAgent.model,
                temperature: aiAgent.temperature,
                messages,
                tools,
                companyId: conversation.companyId,
            });

            // Update usesOwnKey from actual provider response (more accurate)
            usesOwnKey = completion.usesOwnKey;

            totalPromptTokens += completion.usage.promptTokens;
            totalCompletionTokens += completion.usage.completionTokens;
            totalTokens += completion.usage.totalTokens;

            if (completion.toolCalls.length > 0) {
                // Add assistant message with tool calls to history
                messages.push({
                    role: 'assistant',
                    content: completion.content,
                    toolCalls: completion.toolCalls,
                });

                for (const toolCall of completion.toolCalls) {
                    const args = toolCall.arguments as Record<string, string>;
                    let result: string;
                    console.log(`[AI Agent] Tool called: ${toolCall.name}`, JSON.stringify(args).slice(0, 200));

                    try {
                    void args;
                    result = JSON.stringify({ success: false, message: `La herramienta ${toolCall.name} no está disponible.` });
                    } catch (toolErr) {
                        // A crashed tool must not kill the whole reply — feed the error
                        // back so the model can recover or apologize.
                        console.error(`[AI Agent] Tool ${toolCall.name} threw:`, toolErr instanceof Error ? toolErr.message : toolErr);
                        result = JSON.stringify({ success: false, message: `La herramienta ${toolCall.name} falló temporalmente. Continúa la conversación sin ella o inténtalo de nuevo.` });
                    }

                    messages.push({
                        role: 'tool',
                        toolCallId: toolCall.id,
                        toolName: toolCall.name,
                        content: result,
                    });
                }

                continue;
            }

            // No tool calls — final text response
            replyContent = completion.content;
            break;
        }
        // Nudge: if the agent ran tools (or hit the iteration cap) but never
        // produced a user-facing message, ask once more WITHOUT tools so it
        // doesn't stay silent. This converts most "empty response" cases into
        // a real reply.
        if (!replyContent) {
            console.warn(`[AI Agent] No final text after loop — nudging for ${conversationId}`);
            try {
                const nudge = await callAIProvider({
                    model: aiAgent.model,
                    temperature: aiAgent.temperature,
                    messages,
                    tools: [],
                    companyId: conversation.companyId,
                });
                totalPromptTokens += nudge.usage.promptTokens;
                totalCompletionTokens += nudge.usage.completionTokens;
                totalTokens += nudge.usage.totalTokens;
                usesOwnKey = nudge.usesOwnKey;
                if (nudge.content && nudge.content.trim()) {
                    replyContent = nudge.content;
                }
            } catch (err) {
                console.error('[AI Agent] Nudge call failed:', err);
            }
        }

        // Track usage (accumulated across all iterations)
        if (totalTokens > 0) {
            if (usesOwnKey) {
                await logUsageOnly({
                    companyId: conversation.companyId,
                    conversationId: conversation.id,
                    model: aiAgent.model,
                    promptTokens: totalPromptTokens,
                    completionTokens: totalCompletionTokens,
                    totalTokens,
                });
            } else {
                await deductCredits({
                    companyId: conversation.companyId,
                    conversationId: conversation.id,
                    model: aiAgent.model,
                    promptTokens: totalPromptTokens,
                    completionTokens: totalCompletionTokens,
                    totalTokens,
                });
            }
        }

        if (!replyContent) {
            return { handled: false, error: 'empty_response' };
        }

        // Check if AI wants to transfer
        if (replyContent.includes('[TRANSFER_TO_HUMAN]')) {
            replyContent = replyContent.replace('[TRANSFER_TO_HUMAN]', '').trim();
            const transferMessage = replyContent || 'Te estoy transfiriendo con un agente humano. Un momento por favor.';
            await sendChannelMessage({
                conversationId,
                companyId: conversation.companyId,
                content: transferMessage,
                fromName: aiAgent.name,
            });
            await transferToHuman(conversationId, conversation.companyId);
            return { handled: true, transferredToHuman: true };
        }

        // Check if AI wants to end the conversation
        if (replyContent.includes('[END_CONVERSATION]')) {
            replyContent = replyContent.replace('[END_CONVERSATION]', '').trim();
            if (replyContent) {
                await sendChannelMessage({
                    conversationId,
                    companyId: conversation.companyId,
                    content: replyContent,
                    fromName: aiAgent.name,
                });
            }
            await prisma.conversation.update({
                where: { id: conversationId },
                data: { status: 'RESOLVED' },
            });
            return { handled: true };
        }

        // Send the AI response
        await sendChannelMessage({
            conversationId,
            companyId: conversation.companyId,
            content: replyContent,
            fromName: aiAgent.name,
        });

        return { handled: true };
    } catch (error) {
        console.error(`[AI Agent] Error handling conversation ${conversationId}:`, error);
        const { code, detail } = classifyAiError(error);
        return { handled: false, error: code, errorDetail: detail };
    }
}

// ── System prompt builder ───────────────────────────────────────────

interface SystemPromptOptions {
    systemPrompt: string;
    contextInfo: string | null;
    leadContext?: Record<string, unknown> | null;
}

function buildSystemPrompt(opts: SystemPromptOptions): string {
    const now = new Date();
    const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const dateStr = `${days[now.getDay()]} ${now.getDate()} de ${months[now.getMonth()]} de ${now.getFullYear()}`;
    const timeStr = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });

    let prompt = opts.systemPrompt;
    prompt += `\n\nFecha y hora actual: ${dateStr}, ${timeStr}.`;

    if (opts.contextInfo) {
        prompt += `\n\nInformación de contexto adicional:\n${opts.contextInfo}`;
    }

    if (opts.leadContext) {
        const lines = Object.entries(opts.leadContext)
            .filter(([, v]) => v !== null && v !== undefined && v !== '')
            .map(([k, v]) => `- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
            .join('\n');
        if (lines) {
            prompt += `\n\nDatos que YA tienes de este lead (origen y formulario). NO vuelvas a preguntar lo que ya está aquí; úsalo para personalizar:\n${lines}`;
        }
    }

    prompt += '\n\nSolo sabes lo que está en tus instrucciones y en la información de contexto. Nunca inventes precios, áreas, disponibilidad, fechas de entrega, montos de subsidio ni condiciones de crédito: si no están ahí, dilo con naturalidad y ofrece que un asesor lo confirme.';

    prompt += '\n\nSi el usuario insiste en hablar con un humano o si no puedes resolver su consulta, responde con [TRANSFER_TO_HUMAN] al inicio de tu mensaje seguido de un mensaje de despedida amable.';
    prompt += '\n\nCuando la conversación haya concluido (el cliente se despide, confirma que todo está resuelto, o no hay nada más por hacer), responde con [END_CONVERSATION] al inicio de tu mensaje seguido del mensaje de cierre. Esto marcará la conversación como resuelta automáticamente.';
    return prompt;
}

// ── Helpers ─────────────────────────────────────────────────────────

async function transferToHuman(conversationId: string, companyId: string) {
    const leastBusyId = await findLeastBusyAgent(companyId);

    await prisma.conversation.update({
        where: { id: conversationId },
        data: {
            handledByAiAgentId: null,
            ...(leastBusyId
                ? { assignedAgents: { connect: { id: leastBusyId } } }
                : {}),
        },
    });
}
