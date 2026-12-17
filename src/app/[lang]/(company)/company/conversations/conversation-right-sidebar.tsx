'use client';

import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ContactAvatar } from "@/components/contact-avatar";
import { Button } from "@/components/ui/button";
import { MessageSquare, Pin, Trash2, StickyNote, Phone, Building, RefreshCw, Loader2, Sparkles, TriangleAlert, CheckCircle2, Bot, RotateCcw, FileInput, UserRound } from "lucide-react";
import { AgentSelector } from "./agent-selector";
import { TagSelector } from "./tag-selector";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDictionary } from '@/lib/i18n-context';
import { toast } from 'sonner';

interface ConversationRightSidebarProps {
    conversation: any;
    companyTags: any[];
    companyAgents: any[];
    className?: string;
    isAgent?: boolean;
    insight?: any;
}

import { useRouter, useParams } from "next/navigation";
import { deleteConversation, closeConversation, reopenConversation, updatePriority, reanalyzeConversation, resumeAiAgent, transferToHumanAgent } from "./actions";

export function ConversationRightSidebar({ conversation, companyTags, companyAgents, className, isAgent, insight }: ConversationRightSidebarProps) {
    const contact = conversation.contact || {};
    const router = useRouter();
    const params = useParams();
    const lang = params.lang as string;
    const [analyzing, setAnalyzing] = React.useState(false);
    const dict = useDictionary();
    const t = dict.conversations || {};
    const ui = dict.ui || {};

    const handleReanalyze = async () => {
        setAnalyzing(true);
        try {
            await reanalyzeConversation(conversation.id);
            router.refresh();
        } catch (e) {
            console.error(e);
        } finally {
            setAnalyzing(false);
        }
    };

    const [reopening, setReopening] = React.useState(false);

    const handleReopen = async () => {
        setReopening(true);
        try {
            const result = await reopenConversation(conversation.id);
            if (result.success) {
                router.push(`/${lang}/company/conversations?filter=mine&conversationId=${conversation.id}`);
                router.refresh();
            } else {
                alert(result.message || t.errorReopening);
            }
        } catch (e) {
            alert(t.unexpectedErrorReopen);
        } finally {
            setReopening(false);
        }
    };

    const [closing, setClosing] = React.useState(false);

    const handleClose = async () => {
        setClosing(true);
        try {
            const result = await closeConversation(conversation.id);
            if (result.success) {
                router.push(`/${lang}/company/conversations`);
                router.refresh();
            } else {
                alert(result.message || t.errorClosing);
            }
        } catch (e) {
            alert(t.unexpectedErrorClose);
        } finally {
            setClosing(false);
        }
    };

    const handleDelete = async () => {
        try {
            const result = await deleteConversation(conversation.id);
            if (result.success) {
                router.push(`/${lang}/company/conversations`);
                router.refresh();
            } else {
                alert(t.errorDeleting);
            }
        } catch (e) {
            alert(t.unexpectedErrorDelete);
        }
    };

    const [resumingAi, setResumingAi] = React.useState(false);

    const handleResumeAi = async () => {
        setResumingAi(true);
        try {
            const result = await resumeAiAgent(conversation.id);
            router.refresh();
            if (result?.replied) {
                toast.success(t.resumeAiSuccess || 'La IA retomó la conversación.');
            } else {
                toast.info(result?.message || 'La IA quedó activa en la conversación.');
            }
        } catch (e) {
            toast.error(t.resumeAiError || 'No se pudo retomar con la IA.');
        } finally {
            setResumingAi(false);
        }
    };

    const [transferringHuman, setTransferringHuman] = React.useState(false);

    const handleTransferHuman = async () => {
        setTransferringHuman(true);
        try {
            const result = await transferToHumanAgent(conversation.id);
            router.refresh();
            if (result?.success) {
                toast.success(t.transferHumanSuccess || 'Conversación transferida a un agente humano. La IA dejó de responder.');
            } else {
                toast.error(result?.message || t.transferHumanError || 'No se pudo transferir.');
            }
        } catch (e) {
            toast.error(t.transferHumanError || 'No se pudo transferir.');
        } finally {
            setTransferringHuman(false);
        }
    };

    const handlePriorityChange = async (priority: 'LOW' | 'MEDIUM' | 'HIGH') => {
        try {
            await updatePriority(conversation.id, priority);
        } catch (e) {
            console.error(e);
        }
    }

    const currentPriority = conversation.priority || 'MEDIUM';

    return (
        <div className={cn("bg-muted/20 flex flex-col h-full min-h-0 border-l", className)}>
            <Tabs defaultValue="contact" className="w-full flex-1 flex flex-col min-h-0">
                {/* ... TabsList ... */}
                <TabsList className="grid w-full grid-cols-2 rounded-none border-b h-11 bg-transparent p-0">
                    <TabsTrigger
                        value="contact"
                        className="rounded-none border-0 border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none h-full"
                    >
                        {t.contact}
                    </TabsTrigger>
                    <TabsTrigger
                        value="copilot"
                        className="rounded-none border-0 border-b-2 border-transparent data-[state=active]:border-b-primary data-[state=active]:text-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none h-full"
                    >
                        {t.valeria}
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="contact" className="flex-1 overflow-y-auto p-0 m-0 min-h-0">
                    {/* Profile Header */}
                    <div className="p-6 flex flex-col items-center border-b bg-card">
                        <ContactAvatar
                            name={contact.name}
                            phone={contact.phone}
                            imageUrl={contact.imageUrl}
                            className="h-20 w-20 mb-3 border"
                            fallbackClassName="text-xl"
                        />
                        <h2 className="font-semibold text-lg text-foreground text-center leading-tight mb-1">{contact.name || t.unknown}</h2>
                        <p className="text-sm text-muted-foreground text-center">{t.client}</p>

                        {/* Info Rows */}
                        <div className="w-full mt-6 space-y-3 text-sm">
                            {contact.phone && (
                                <div className="flex items-center gap-3 text-muted-foreground">
                                    <Phone className="h-4 w-4 shrink-0 opacity-70" />
                                    <span>{contact.phone}</span>
                                </div>
                            )}
                            <div className="flex items-center gap-3 text-muted-foreground">
                                <Building className="h-4 w-4 shrink-0 opacity-70" />
                                <span>{contact.companyName || t.companyNA}</span>
                            </div>
                        </div>

                        {/* Action Buttons Row */}
                        <div className="flex gap-2 mt-6 w-full justify-center">
                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-primary hover:border-primary/50"><MessageSquare className="h-4 w-4" /></Button>
                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-primary hover:border-primary/50"><StickyNote className="h-4 w-4" /></Button>
                            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-primary hover:border-primary/50"><Pin className="h-4 w-4" /></Button>

                            {conversation.status === 'RESOLVED' ? (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-amber-600 hover:border-amber-500/50" disabled={reopening}>
                                            {reopening ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>{t.reopenConfirm}</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                {t.reopenConfirmDesc}
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>{ui.cancel}</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleReopen}>
                                                {reopening ? t.reopening : t.reopen}
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            ) : (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-green-600 hover:border-green-500/50" disabled={closing}>
                                            {closing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>{t.closeConfirm}</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                {t.closeConfirmDesc}
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>{ui.cancel}</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleClose} className="bg-green-600 text-white hover:bg-green-700">
                                                {t.finalize}
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}

                            {!isAgent && (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-muted border-[#DFE0DA] text-muted-foreground hover:text-destructive hover:border-destructive/50"><Trash2 className="h-4 w-4" /></Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>{t.deleteConfirm}</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                {t.deleteConfirmDescPermanent}
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>{ui.cancel}</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-white hover:bg-destructive/90">
                                                {ui.delete}
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}
                        </div>
                    </div>

                    {/* Accordions */}
                    <Accordion type="multiple" defaultValue={['actions', 'participants']} className="w-full bg-card">
                        <AccordionItem value="actions" className="border-b px-0">
                            <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted text-sm font-semibold text-foreground">
                                {t.actionsLabel}
                            </AccordionTrigger>
                            <AccordionContent className="px-4 pb-4 pt-1">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.tagsLabel}</label>
                                        <TagSelector
                                            conversationId={conversation.id}
                                            availableTags={companyTags}
                                            selectedTags={conversation.tags || []}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.assignedAgentsLabel}</label>
                                        <AgentSelector
                                            conversationId={conversation.id}
                                            availableAgents={companyAgents}
                                            selectedAgents={conversation.assignedAgents || []}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.priorityLabel}</label>
                                        <div className="flex gap-2">
                                            <Badge
                                                variant={currentPriority === 'LOW' ? 'default' : 'outline'}
                                                className={cn("cursor-pointer hover:bg-[#F2F2EF] font-normal", currentPriority === 'LOW' && "bg-green-100 text-green-700 hover:bg-green-200 border-green-200")}
                                                onClick={() => handlePriorityChange('LOW')}
                                            >
                                                {t.priorityLow}
                                            </Badge>
                                            <Badge
                                                variant={currentPriority === 'MEDIUM' ? 'default' : 'outline'}
                                                className={cn("cursor-pointer hover:bg-[#F2F2EF] font-normal", currentPriority === 'MEDIUM' && "bg-yellow-100 text-yellow-700 hover:bg-yellow-200 border-yellow-200")}
                                                onClick={() => handlePriorityChange('MEDIUM')}
                                            >
                                                {t.priorityMedium}
                                            </Badge>
                                            <Badge
                                                variant={currentPriority === 'HIGH' ? 'default' : 'outline'}
                                                className={cn("cursor-pointer hover:bg-[#F2F2EF] font-normal", currentPriority === 'HIGH' && "bg-red-100 text-red-700 hover:bg-red-200 border-red-200")}
                                                onClick={() => handlePriorityChange('HIGH')}
                                            >
                                                {t.priorityHigh}
                                            </Badge>
                                        </div>
                                    </div>
                                </div>
                            </AccordionContent>
                        </AccordionItem>

                        <AccordionItem value="participants" className="border-b px-0">
                            <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted text-sm font-semibold text-foreground">
                                {t.participants}
                            </AccordionTrigger>
                            <AccordionContent className="px-4 pb-4 pt-1">
                                <div className="flex flex-col gap-4">
                                    <div className="space-y-1">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.client}</label>
                                        <div className="flex items-center gap-2 text-sm p-2 bg-muted rounded-md border">
                                            <Avatar className="h-6 w-6"><AvatarFallback>C</AvatarFallback></Avatar>
                                            <span className="truncate">{contact.name || contact.phone || t.client}</span>
                                        </div>
                                    </div>

                                    {conversation.handledByAiAgent && (
                                        <div className="space-y-1">
                                            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.aiAgentLabel}</label>
                                            <div className="flex items-center gap-2 text-sm p-2 bg-[#F7F8E6] rounded-md border border-[#E2E79A]">
                                                <div className="h-6 w-6 rounded-full bg-[#EFF2C4] flex items-center justify-center">
                                                    <Bot className="h-3.5 w-3.5 text-primary" />
                                                </div>
                                                <span className="truncate text-[#5C6106] font-medium">{conversation.handledByAiAgent.name}</span>
                                            </div>
                                        </div>
                                    )}

                                    {conversation.assignedAgents && conversation.assignedAgents.length > 0 && (
                                        <div className="space-y-1">
                                            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.agentsLabel}</label>
                                            <div className="flex flex-col gap-2">
                                                {conversation.assignedAgents.map((agent: any) => (
                                                    <div key={agent.id} className="flex items-center gap-2 text-sm p-2 bg-primary/5 rounded-md border border-[#EFF2C4]">
                                                        <Avatar className="h-6 w-6">
                                                            <AvatarFallback className="bg-[#EFF2C4] text-[#5C6106] text-xs">
                                                                {agent.name?.[0]?.toUpperCase() || 'A'}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <span className="truncate text-foreground">{agent.name || agent.email}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {conversation.status === 'OPEN' && (
                                        <div className="flex flex-col gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={handleResumeAi}
                                                disabled={resumingAi || transferringHuman}
                                                className="w-full gap-2 border-[#E2E79A] text-[#5C6106] hover:bg-[#F7F8E6] hover:text-[#454905]"
                                            >
                                                {resumingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bot className="h-3.5 w-3.5" />}
                                                {t.resumeAiButton || 'Retomar con la IA'}
                                            </Button>
                                            {conversation.handledByAiAgent && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={handleTransferHuman}
                                                    disabled={transferringHuman || resumingAi}
                                                    className="w-full gap-2 border-[#E2E79A] text-[#5C6106] hover:bg-[#F7F8E6] hover:text-[#454905]"
                                                >
                                                    {transferringHuman ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserRound className="h-3.5 w-3.5" />}
                                                    {t.transferHumanButton || 'Transferir a agente humano'}
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </AccordionContent>
                        </AccordionItem>

                        {conversation.capturedData && conversation.capturedData.length > 0 && (
                            <AccordionItem value="captured" className="border-b px-0">
                                <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted text-sm font-semibold text-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <FileInput className="h-3.5 w-3.5" />
                                        {t.capturedData}
                                    </span>
                                </AccordionTrigger>
                                <AccordionContent className="px-4 pb-4 pt-1">
                                    <div className="space-y-2">
                                        {conversation.capturedData.map((item: any) => (
                                            <div key={item.id} className="flex flex-col gap-0.5 p-2 bg-muted/50 rounded-md border text-sm">
                                                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{item.fieldName}</span>
                                                <span className="text-foreground font-medium">{item.fieldValue}</span>
                                            </div>
                                        ))}
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        )}

                        <AccordionItem value="info" className="border-b px-0">
                            <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted text-sm font-semibold text-foreground">
                                {t.information}
                            </AccordionTrigger>
                            <AccordionContent className="px-4 pb-4 pt-1">
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <span className="text-muted-foreground">ID:</span>
                                    <span className="truncate font-mono">{conversation.id.substring(0, 8)}</span>
                                    <span className="text-muted-foreground">{t.created}</span>
                                    <span>{new Date(conversation.createdAt).toLocaleDateString()}</span>
                                    <span className="text-muted-foreground">{t.channelLabel}</span>
                                    <span>{conversation.channel?.type || t.unknownChannel}</span>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </TabsContent>

                <TabsContent value="copilot" className="flex-1 overflow-y-auto p-0 m-0 min-h-0">
                    <div className="p-4 space-y-4">
                        {/* Header */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Sparkles className="h-4 w-4 text-primary" />
                                <h3 className="font-semibold text-sm text-foreground">{t.aiAnalysis}</h3>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleReanalyze}
                                disabled={analyzing}
                                className="h-7 text-xs gap-1.5"
                            >
                                {analyzing ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                    <RefreshCw className="h-3 w-3" />
                                )}
                                {analyzing ? t.analyzing : t.reanalyze}
                            </Button>
                        </div>

                        {insight ? (() => {
                            const flags = insight.flagsJson as { sentiment?: string; topics?: string[]; urgency?: string } | null;
                            const sentiment = flags?.sentiment || 'neutral';
                            const topics = flags?.topics || [];
                            const urgency = flags?.urgency || 'medium';

                            const sentimentConfig: Record<string, { label: string; color: string }> = {
                                positive: { label: t.positive, color: 'bg-green-100 text-green-700 border-green-200' },
                                neutral: { label: t.neutral, color: 'bg-[#F2F2EF] text-foreground border-[#DFE0DA]' },
                                negative: { label: t.negative, color: 'bg-red-100 text-red-700 border-red-200' },
                            };

                            const urgencyConfig: Record<string, { label: string; color: string }> = {
                                low: { label: t.urgencyLow, color: 'bg-green-100 text-green-700 border-green-200' },
                                medium: { label: t.urgencyMedium, color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
                                high: { label: t.urgencyHigh, color: 'bg-red-100 text-red-700 border-red-200' },
                            };

                            const getScoreColor = (score: number) => {
                                if (score >= 70) return 'bg-green-500';
                                if (score >= 40) return 'bg-yellow-500';
                                return 'bg-red-500';
                            };

                            return (
                                <div className="space-y-4">
                                    {/* Summary */}
                                    <div className="bg-card rounded-lg border p-3 space-y-1">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.summary}</label>
                                        <p className="text-sm text-foreground leading-relaxed">{insight.summary}</p>
                                    </div>

                                    {/* Scores */}
                                    <div className="bg-card rounded-lg border p-3 space-y-3">
                                        <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.scores}</label>
                                        <div className="space-y-2">
                                            <div>
                                                <div className="flex justify-between text-xs mb-1">
                                                    <span className="text-muted-foreground">{t.tone}</span>
                                                    <span className="font-medium">{insight.toneScore}/100</span>
                                                </div>
                                                <div className="h-2 bg-[#F2F2EF] rounded-full overflow-hidden">
                                                    <div
                                                        className={cn("h-full rounded-full transition-all", getScoreColor(insight.toneScore))}
                                                        style={{ width: `${insight.toneScore}%` }}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <div className="flex justify-between text-xs mb-1">
                                                    <span className="text-muted-foreground">{t.clarity}</span>
                                                    <span className="font-medium">{insight.clarityScore}/100</span>
                                                </div>
                                                <div className="h-2 bg-[#F2F2EF] rounded-full overflow-hidden">
                                                    <div
                                                        className={cn("h-full rounded-full transition-all", getScoreColor(insight.clarityScore))}
                                                        style={{ width: `${insight.clarityScore}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Sentiment & Urgency */}
                                    <div className="flex gap-2">
                                        <div className="flex-1 bg-card rounded-lg border p-3 space-y-1.5">
                                            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.sentiment}</label>
                                            <div>
                                                <Badge variant="outline" className={cn("text-xs font-normal", sentimentConfig[sentiment]?.color)}>
                                                    {sentimentConfig[sentiment]?.label || sentiment}
                                                </Badge>
                                            </div>
                                        </div>
                                        <div className="flex-1 bg-card rounded-lg border p-3 space-y-1.5">
                                            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.urgency}</label>
                                            <div>
                                                <Badge variant="outline" className={cn("text-xs font-normal", urgencyConfig[urgency]?.color)}>
                                                    {urgency === 'high' && <TriangleAlert className="h-3 w-3 mr-1" />}
                                                    {urgencyConfig[urgency]?.label || urgency}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Topics */}
                                    {topics.length > 0 && (
                                        <div className="bg-card rounded-lg border p-3 space-y-2">
                                            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{t.topics}</label>
                                            <div className="flex flex-wrap gap-1.5">
                                                {topics.map((topic: string, i: number) => (
                                                    <Badge key={i} variant="secondary" className="text-xs font-normal bg-[#F7F8E6] text-[#5C6106] border border-[#E2E79A]">
                                                        {topic}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Timestamp */}
                                    <p className="text-[10px] text-muted-foreground text-center">
                                        {t.analyzedAt} {new Date(insight.createdAt).toLocaleString()}
                                    </p>
                                </div>
                            );
                        })() : (
                            <div className="flex flex-col items-center justify-center py-8 space-y-3 text-center">
                                <div className="bg-[#F7F8E6] p-3 rounded-full">
                                    <Sparkles className="h-6 w-6 text-[#B5BD12]" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-foreground">{t.noAnalysis}</p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        {t.noAnalysisDesc}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    )
}
