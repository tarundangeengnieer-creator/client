import React, { useState, useEffect, useRef } from 'react';
import { apiClient } from '../../../api/client.ts';
import { ENDPOINTS } from '../../../api/endpoints.ts';
import type { ReasoningResult } from '../../../contracts/backend.ts';
import { AIMessage } from './AIMessage.tsx';
import { AIInput } from './AIInput.tsx';
import { AIContext } from './AIContext.tsx';
import { AISuggestedPrompts } from './AISuggestedPrompts.tsx';
import { EvidenceReference } from '../../../components/ui/EvidenceReference.tsx';
import { Sparkles, Trash2 } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: React.ReactNode;
  timestamp: string;
}

export const AIChat: React.FC<{ caseId: string | null }> = ({ caseId }) => {
  
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), [messages]);

  const handleSend = async (text: string) => {
    if (!caseId || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const id = String(Date.now());
    setMessages(current => [...current, { id, role: 'user', content: text, timestamp }]);
    setIsProcessing(true);

    let content: React.ReactNode;
    try {
      const response = await apiClient.post<
        { reasoning_status: 'available'; reasoning_result: ReasoningResult } |
        { reasoning_status: 'unavailable'; reason: string }
      >(ENDPOINTS.INVESTIGATION_REASON(caseId), { user_query: text.slice(0, 1000) }, {
        signal: controller.signal, timeoutMs: 45000,
      });
      if (response.reasoning_status === 'available') {
        const result = response.reasoning_result;
        content = (
          <div className="space-y-2 whitespace-pre-wrap">
            <p className="font-semibold">{result.summary}</p>
            {result.explanation && <p>{result.explanation}</p>}
            <div className="flex flex-wrap gap-2">
              {result.supporting_evidence_ids.map(evidenceId => (
                <EvidenceReference key={evidenceId} evidenceId={evidenceId} title={evidenceId} size="sm" />
              ))}
            </div>
          </div>
        );
      } else {
        content = response.reason || 'Case reasoning is unavailable.';
      }
    } catch (failure) {
      content = failure instanceof Error ? failure.message : 'Could not analyze this case.';
    }
    if (controller.signal.aborted) return;
    request.current = null;
    setMessages(current => [...current, { id: id + '-answer', role: 'assistant', content, timestamp }]);
    setIsProcessing(false);
  };

  const handleClear = () => {
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#070b14]">
      {/* Context Banner */}
      <AIContext type={caseId ? 'workspace' : 'global'} caseId={caseId || undefined} />

      {/* Header Actions */}
      <div className="flex justify-between items-center px-4 py-2 border-b border-slate-200 dark:border-slate-800">
        <span className="text-[11px] font-mono text-slate-500 uppercase">Chat History</span>
        <button
          onClick={handleClear}
          disabled={isProcessing}
          aria-label="Clear conversation"
          className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors"
          title="Clear Conversation"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {messages.map((msg) => (
          <AIMessage key={msg.id} role={msg.role} content={msg.content} timestamp={msg.timestamp} />
        ))}
        {isProcessing && (
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm font-mono p-4">
            <Sparkles className="w-4 h-4 animate-pulse text-[#08B4ED]" />
            Analyzing evidence...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white dark:bg-[#0b1329] border-t border-slate-200 dark:border-slate-800">
        {caseId ? (
          <>
            {!isProcessing && <AISuggestedPrompts prompts={['Summarize this case', 'Explain the strongest evidence']} onSelect={handleSend} />}
            <AIInput onSend={handleSend} isProcessing={isProcessing} />
          </>
        ) : <p className="text-sm text-slate-600 dark:text-slate-400">Open an investigation to ask about its evidence.</p>}
      </div>
    </div>
  );
};
