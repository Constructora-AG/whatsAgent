import { handleAiAgentResponse } from '@/jobs/ai-agent';
import { analyzeConversation } from '@/jobs/ai';

/**
 * Flujo de cada mensaje entrante de WhatsApp: responde el agente de IA asignado al
 * número. Si no lo atiende (no hay agente activo o la conversación está en manos de
 * un asesor), solo se analiza la conversación para el resumen interno.
 */
export async function runAutomationPipeline(conversationId: string, text: string) {
    try {
        const aiResult = await handleAiAgentResponse(conversationId, text);
        if (aiResult.handled) return;
        await analyzeConversation(conversationId);
    } catch (err) {
        console.error('[Pipeline] Processing error:', err);
    }
}
