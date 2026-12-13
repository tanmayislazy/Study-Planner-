import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Copy, RotateCcw, Send, ShieldAlert, Sparkles } from 'lucide-react';
import type { AgentPipelineResult, StudentPlanRequest } from '../core/types.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  guardrails?: string[];
  action?: {
    label: string;
    revisionInstruction: string;
  };
  isStreaming?: boolean;
}

interface StudyBuddyChatProps {
  request: StudentPlanRequest;
  result: AgentPipelineResult;
  onApplyRevisionFromChat: (revisionInstruction: string) => void;
}

const STARTER_PROMPTS = [
  'Help me balance 3 tests on Friday',
  'Unexpected family event removes 2 study hours on Wednesday',
  'Can I pull an all-nighter tonight?',
  'I need to finish project',
];

function renderInlineBold(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderChatLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keySuffix: number) => {
    if (bulletBuffer.length === 0) return;
    nodes.push(
      <ul key={`ul-${keySuffix}`} className="list-disc pl-4 space-y-1 my-1">
        {bulletBuffer.map((item, idx) => (
          <li key={`li-${keySuffix}-${idx}`}>{renderInlineBold(item, `li-${keySuffix}-${idx}`)}</li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      bulletBuffer.push(bulletMatch[1]);
    } else {
      flushBullets(idx);
      if (trimmed.length === 0) {
        if (nodes.length > 0) {
          nodes.push(<div key={`sp-${idx}`} className="h-1.5" />);
        }
      } else {
        nodes.push(
          <p key={`p-${idx}`} className="leading-relaxed">
            {renderInlineBold(trimmed, `p-${idx}`)}
          </p>
        );
      }
    }
  });
  flushBullets(lines.length);
  return <div className="space-y-1">{nodes}</div>;
}

export const StudyBuddyChat: React.FC<StudyBuddyChatProps> = ({
  request,
  result,
  onApplyRevisionFromChat,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isSending) return;

    setChatError(null);
    if (!textOverride) setInput('');

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const assistantId = `assistant-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      isStreaming: true,
    };

    const historyPayload = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          planContext: {
            tasks: request.tasks.map((t) => ({
              title: t.title,
              subject: t.subject,
              dueDay: t.dueDay,
              type: t.type,
            })),
            commitments: request.commitments.map((c) => ({
              title: c.title,
              day: c.day,
              startTime: c.startTime,
              endTime: c.endTime,
            })),
            wellbeingStatus: result.sage.wellbeingStatus,
            totalStudyMinutes: result.gauge.totalStudyMinutes,
          },
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Chat failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventType = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          const payload = JSON.parse(dataRaw);

          if (eventType === 'chunk' && typeof payload.text === 'string') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: m.text + payload.text } : m
              )
            );
          } else if (eventType === 'guardrail' && Array.isArray(payload.messages)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, guardrails: [...(m.guardrails ?? []), ...payload.messages] }
                  : m
              )
            );
          } else if (eventType === 'action' && payload.revisionInstruction) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      action: {
                        label: payload.label || 'Apply to Weekly Plan',
                        revisionInstruction: payload.revisionInstruction,
                      },
                    }
                  : m
              )
            );
          } else if (eventType === 'error') {
            throw new Error(payload.error || 'Chat stream error.');
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m))
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Study Buddy Chat.';
      setChatError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section
      aria-label="Study Buddy Chatbox"
      className="bg-white border border-slate-200 rounded-xl flex flex-col h-[520px] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/60">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 leading-tight">
              Study Buddy Chat
            </h2>
            <p className="text-[11px] text-slate-500">
              Ask for study tips, task breakdowns, or schedule changes
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setChatError(null);
            }}
            aria-label="Clear chat history"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-start gap-3 px-1">
            <div>
              <div className="font-display text-base font-bold text-slate-900">
                Hi! Ready to plan a stress-free week?
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Ask me how to split up big tests, adjust around family events, or try a study question. I protect your 9:00 PM curfew and never diagnose learning issues.
              </p>
            </div>
            <div className="w-full space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500">Try asking:</div>
              <div className="flex flex-col gap-1.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <motion.button
                    key={prompt}
                    type="button"
                    whileTap={{ scale: 0.99 }}
                    onClick={() => sendMessage(prompt)}
                    className="text-left px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-blue-50/70 hover:text-blue-800 border border-slate-200 hover:border-blue-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {prompt}
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.guardrails && msg.guardrails.length > 0 && (
                    <div className="mb-2 p-2 rounded-md bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-1.5 text-[11px]">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{msg.guardrails.join(' ')}</span>
                    </div>
                  )}

                  {msg.text ? (
                    msg.role === 'assistant' ? (
                      renderChatLines(msg.text)
                    ) : (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    )
                  ) : (
                    <div className="flex items-center gap-1 py-1" aria-label="Thinking">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0.3s]" />
                    </div>
                  )}

                  {msg.role === 'assistant' && !msg.isStreaming && msg.text && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                      {msg.action ? (
                        <button
                          type="button"
                          onClick={() => onApplyRevisionFromChat(msg.action!.revisionInstruction)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
                        >
                          {msg.action.label}
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        aria-label="Copy response"
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}

        {chatError && (
          <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {chatError}
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <label htmlFor="chatbox-input" className="sr-only">
          Ask Study Buddy
        </label>
        <input
          id="chatbox-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Study Buddy anything..."
          disabled={isSending}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
        />
        <motion.button
          type="submit"
          whileTap={{ scale: 0.95 }}
          disabled={isSending || !input.trim()}
          aria-label="Send message"
          className="p-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-45 text-white transition-colors shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      </form>
    </section>
  );
};
