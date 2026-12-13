import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Calendar, CheckCircle2, ChevronDown, ClipboardCheck, Gauge, ShieldCheck } from 'lucide-react';
import type { AgentPipelineResult } from '../core/types.ts';

interface AgentPipelineStripProps {
  result: AgentPipelineResult;
  isLoadingAi?: boolean;
}

type AgentId = 'scout' | 'gauge' | 'atlas' | 'sage';

export const AgentPipelineStrip: React.FC<AgentPipelineStripProps> = ({
  result,
  isLoadingAi = false,
}) => {
  const [selectedAgent, setSelectedAgent] = useState<AgentId | null>(null);

  const agents: Array<{
    id: AgentId;
    step: string;
    name: string;
    role: string;
    summary: string;
    icon: React.ReactNode;
    statusText: string;
    statusTone: 'nominal' | 'warning' | 'blocked';
  }> = [
    {
      id: 'scout',
      step: '1',
      name: 'Scout',
      role: 'Clarifier',
      summary: result.scout.summary,
      icon: <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />,
      statusText:
        result.scout.clarifyingQuestions.length > 0
          ? `${result.scout.clarifyingQuestions.length} Question`
          : result.scout.diagnosticBoundaryTriggered
            ? 'Guardrail'
            : 'Clear',
      statusTone: result.scout.diagnosticBoundaryTriggered
        ? 'blocked'
        : result.scout.clarifyingQuestions.length > 0
          ? 'warning'
          : 'nominal',
    },
    {
      id: 'gauge',
      step: '2',
      name: 'Gauge',
      role: 'Estimator',
      summary: result.gauge.summary,
      icon: <Gauge className="w-3.5 h-3.5" aria-hidden="true" />,
      statusText: `${result.gauge.totalStudyMinutes}m`,
      statusTone: result.gauge.overloadWarning ? 'warning' : 'nominal',
    },
    {
      id: 'atlas',
      step: '3',
      name: 'Atlas',
      role: 'Scheduler',
      summary: result.atlas.summary,
      icon: <Calendar className="w-3.5 h-3.5" aria-hidden="true" />,
      statusText:
        result.atlas.unscheduledTasks.length > 0
          ? `${result.atlas.unscheduledTasks.length} Overflow`
          : `${result.atlas.blocks.filter((b) => b.kind === 'study').length} Blocks`,
      statusTone: result.atlas.unscheduledTasks.length > 0 ? 'warning' : 'nominal',
    },
    {
      id: 'sage',
      step: '4',
      name: 'Sage',
      role: 'Safety',
      summary: result.sage.summary,
      icon: <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />,
      statusText:
        result.sage.wellbeingStatus === 'balanced'
          ? 'Balanced'
          : result.sage.wellbeingStatus === 'clarification_needed'
            ? 'Needs Info'
            : 'Review Req.',
      statusTone:
        result.sage.wellbeingStatus === 'balanced'
          ? 'nominal'
          : result.sage.wellbeingStatus === 'clarification_needed'
            ? 'warning'
            : 'blocked',
    },
  ];

  const toneClass = (tone: 'nominal' | 'warning' | 'blocked') => {
    if (tone === 'nominal') return 'text-emerald-700';
    if (tone === 'warning') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <section aria-label="Agent Team Pipeline" className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="text-xs text-slate-600">
          <span className="font-display font-bold text-slate-900 text-sm mr-2">Agent Team</span>
          <span>
            {isLoadingAi
              ? 'Coordinating Scout → Gauge → Atlas → Sage...'
              : result.source === 'gemini-ai-verified'
                ? `Verified ${result.modelUsed} plan`
                : 'Local rule check'}
          </span>
        </div>
        <span className="text-[11px] text-slate-500">
          Click an agent to inspect handoff
        </span>
      </div>

      {/* Compact 4-Agent Horizontal Flow */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {agents.map((agent, idx) => {
          const isSelected = selectedAgent === agent.id;
          return (
            <div key={agent.id} className="flex items-center gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelectedAgent(isSelected ? null : agent.id)}
                aria-expanded={isSelected}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isSelected
                    ? 'bg-blue-50/70 border-blue-600'
                    : isLoadingAi
                      ? 'bg-slate-50 border-blue-200 animate-pulse'
                      : 'bg-slate-50/60 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                    {agent.icon}
                    {agent.name}
                  </span>
                  <span className={`text-[11px] font-semibold tabular-nums ${toneClass(agent.statusTone)}`}>
                    {agent.statusText}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                  <span>{agent.role}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${isSelected ? 'rotate-180 text-blue-700' : ''}`}
                    aria-hidden="true"
                  />
                </div>
              </motion.button>
              {idx < agents.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0 hidden sm:block" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </div>

      {/* Expandable Handoff Inspector */}
      <AnimatePresence initial={false}>
        {selectedAgent && (
          <motion.div
            key={selectedAgent}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="mt-3 pt-3 border-t border-slate-200 text-xs"
          >
            {selectedAgent === 'scout' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Input Checked by Scout</div>
                  <ul className="space-y-1 text-slate-600">
                    {result.scout.parsedTasks.length === 0 ? (
                      <li>No tasks supplied yet.</li>
                    ) : (
                      result.scout.parsedTasks.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800">{t.cleanedTitle}</span>
                          <span className="shrink-0 font-mono text-slate-500">{t.clarityStatus} · {t.dueDay}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Passed to Gauge</div>
                  <p className="text-slate-600 leading-relaxed">{result.scout.summary}</p>
                </div>
              </div>
            )}

            {selectedAgent === 'gauge' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Chunked Estimates (≤45m)</div>
                  <ul className="space-y-1 text-slate-600">
                    {result.gauge.estimates.map((e) => (
                      <li key={e.taskId} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-800">{e.title}</span>
                        <span className="shrink-0 font-mono tabular-nums text-slate-600">
                          {e.totalMinutes}m ({e.sessions}×{e.sessionLengthMinutes}m)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Passed to Atlas</div>
                  <p className="text-slate-600 leading-relaxed">{result.gauge.summary}</p>
                </div>
              </div>
            )}

            {selectedAgent === 'atlas' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid grid-cols-7 gap-1 font-mono tabular-nums text-center">
                  {(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map((day) => (
                    <div key={day} className="p-1.5 rounded bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">{day}</div>
                      <div className="font-semibold text-slate-900">{result.atlas.dailyStudyMinutes[day]}m</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Passed to Sage</div>
                  <p className="text-slate-600 leading-relaxed">{result.atlas.summary}</p>
                </div>
              </div>
            )}

            {selectedAgent === 'sage' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ul className="space-y-1 text-slate-600">
                  {result.sage.checks.map((chk) => (
                    <li key={chk.id} className="flex items-start gap-2">
                      <span
                        className={`font-mono font-semibold shrink-0 ${
                          chk.status === 'pass'
                            ? 'text-emerald-700'
                            : chk.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        [{chk.status.toUpperCase()}]
                      </span>
                      <span>{chk.label}</span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-1.5 text-slate-600">
                  <p className="leading-relaxed">{result.sage.summary}</p>
                  {result.aiPostCheckNotes.map((note, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-slate-500">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
