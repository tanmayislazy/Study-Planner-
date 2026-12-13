import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DAYS_OF_WEEK } from '../core/plannerRules.ts';
import type {
  AgentPipelineResult,
  CommitmentInput,
  DayOfWeek,
  StudentPlanRequest,
  StudentTaskInput,
  TaskType,
} from '../core/types.ts';
import { TEST_SCENARIOS } from '../data/testScenarios.ts';
import { AgentPipelineStrip } from './AgentPipelineStrip.tsx';
import { StudyBuddyChat } from './StudyBuddyChat.tsx';
import { StudyToolkit } from './StudyToolkit.tsx';
import { WeeklyCalendarGrid } from './WeeklyCalendarGrid.tsx';

interface PlannerWorkspaceProps {
  request: StudentPlanRequest;
  result: AgentPipelineResult;
  isLoadingAi: boolean;
  apiError: string | null;
  activeScenarioTitle: string | null;
  onUpdateRequest: (next: StudentPlanRequest, scenarioTitle?: string | null) => void;
  onRunAiPipeline: (req: StudentPlanRequest) => Promise<void>;
  onRunLocalVerifier: (req: StudentPlanRequest) => void;
  onApprovePlan: (approvedBy: string, note: string) => void;
}

const CHALLENGE_BUTTONS = [
  { code: 'TC-01', label: '3 Tests Same Day' },
  { code: 'TC-02', label: '"finish project"' },
  { code: 'TC-03', label: 'Family Event (-2h)' },
  { code: 'TC-04', label: 'All-Nighter' },
  { code: 'TC-05', label: 'Balanced Week' },
];

export const PlannerWorkspace: React.FC<PlannerWorkspaceProps> = ({
  request,
  result,
  isLoadingAi,
  apiError,
  activeScenarioTitle,
  onUpdateRequest,
  onRunAiPipeline,
  onRunLocalVerifier,
  onApprovePlan,
}) => {
  const [inputTab, setInputTab] = useState<'tasks' | 'commitments'>('tasks');
  const [showSafetyDetails, setShowSafetyDetails] = useState(false);

  // New task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('Math');
  const [taskType, setTaskType] = useState<TaskType>('homework');
  const [taskDueDay, setTaskDueDay] = useState<DayOfWeek | 'Unspecified'>('Thu');
  const [taskMinutes, setTaskMinutes] = useState('40');

  // New commitment form state
  const [commTitle, setCommTitle] = useState('');
  const [commCategory, setCommCategory] = useState<CommitmentInput['category']>('sports');
  const [commDay, setCommDay] = useState<DayOfWeek>('Wed');
  const [commStart, setCommStart] = useState('16:30');
  const [commEnd, setCommEnd] = useState('18:00');

  // Clarifications & Revision state
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>(
    request.clarificationAnswers ?? {}
  );
  const [revisionInput, setRevisionInput] = useState(request.revisionInstruction ?? '');
  const [reviewerRole, setReviewerRole] = useState('Student + Parent/Guardian');
  const [approvalNote, setApprovalNote] = useState('');

  const handleLoadChallenge = (code: string) => {
    const found = TEST_SCENARIOS.find((s) => s.code === code);
    if (!found) return;
    setDraftAnswers(found.request.clarificationAnswers ?? {});
    setRevisionInput(found.request.revisionInstruction ?? '');
    onUpdateRequest(structuredClone(found.request), `${found.code}: ${found.title}`);
    onRunLocalVerifier(structuredClone(found.request));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = taskTitle.trim();
    if (!cleaned) return;
    const est = Number(taskMinutes);
    const newTask: StudentTaskInput = {
      id: `task-${Date.now()}`,
      title: cleaned,
      subject: taskSubject.trim() || 'General',
      type: taskType,
      dueDay: taskDueDay,
      estimatedMinutes: Number.isFinite(est) && est > 0 ? est : undefined,
      priority: taskType === 'test' ? 'high' : 'medium',
    };
    const nextReq: StudentPlanRequest = {
      ...request,
      tasks: [...request.tasks, newTask],
    };
    onUpdateRequest(nextReq, null);
    onRunLocalVerifier(nextReq);
    setTaskTitle('');
  };

  const handleRemoveTask = (taskId: string) => {
    const nextReq: StudentPlanRequest = {
      ...request,
      tasks: request.tasks.filter((t) => t.id !== taskId),
    };
    onUpdateRequest(nextReq, null);
    onRunLocalVerifier(nextReq);
  };

  const handleAddCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commTitle.trim();
    if (!cleaned) return;
    const newComm: CommitmentInput = {
      id: `comm-${Date.now()}`,
      title: cleaned,
      category: commCategory,
      day: commDay,
      startTime: commStart,
      endTime: commEnd,
    };
    const nextReq: StudentPlanRequest = {
      ...request,
      commitments: [...request.commitments, newComm],
    };
    onUpdateRequest(nextReq, null);
    onRunLocalVerifier(nextReq);
    setCommTitle('');
  };

  const handleRemoveCommitment = (commId: string) => {
    const nextReq: StudentPlanRequest = {
      ...request,
      commitments: request.commitments.filter((c) => c.id !== commId),
    };
    onUpdateRequest(nextReq, null);
    onRunLocalVerifier(nextReq);
  };

  const handleSubmitClarifications = async (useAi: boolean) => {
    const nextReq: StudentPlanRequest = {
      ...request,
      clarificationAnswers: { ...request.clarificationAnswers, ...draftAnswers },
    };
    onUpdateRequest(nextReq, activeScenarioTitle);
    if (useAi) {
      await onRunAiPipeline(nextReq);
    } else {
      onRunLocalVerifier(nextReq);
    }
  };

  const handleApplyRevision = async (instructionText?: string, useAi = true) => {
    const text = (instructionText ?? revisionInput).trim();
    if (!text) return;
    setRevisionInput(text);
    const nextReq: StudentPlanRequest = {
      ...request,
      revisionInstruction: text,
    };
    onUpdateRequest(nextReq, activeScenarioTitle);
    if (useAi) {
      await onRunAiPipeline(nextReq);
    } else {
      onRunLocalVerifier(nextReq);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6">
      {/* Compact Header & Scenario Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Your Weekly Study Hub
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Plan homework around sports and family time with Gemini Study Buddy, focus timer, and sleep protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-xs font-medium text-slate-500 mr-1 whitespace-nowrap">Try scenario:</span>
          {CHALLENGE_BUTTONS.map((btn) => {
            const isActive = activeScenarioTitle?.startsWith(btn.code);
            return (
              <motion.button
                key={btn.code}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => handleLoadChallenge(btn.code)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {btn.label}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* TOP INTERACTIVE HUB: Planner Controls + Agents (Left) | Gemini Chat + Study Tools (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Compact Tabbed Input + Agent Team + Gates */}
        <div className="lg:col-span-7 space-y-4">
          {/* Error Banner (if Gemini API unavailable) */}
          <AnimatePresence>
            {apiError && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                role="alert"
                className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-red-900">
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold">Live AI Agent Call Unavailable</div>
                    <p className="mt-0.5 text-red-800">{apiError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRunLocalVerifier(request)}
                  className="px-3 py-1.5 text-xs font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Use Local Rule Verifier
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unified Tabbed Input Card */}
          <section aria-label="Student Schedule Inputs" className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setInputTab('tasks')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    inputTab === 'tasks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tasks &amp; Notes ({request.tasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('commitments')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    inputTab === 'commitments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sports &amp; Family ({request.commitments.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={isLoadingAi}
                  onClick={() => onRunLocalVerifier(request)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Quick Check
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={isLoadingAi}
                  onClick={() => onRunAiPipeline(request)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isLoadingAi ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Planning...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Build Plan with AI
                    </>
                  )}
                </motion.button>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {inputTab === 'tasks' ? (
                <motion.div
                  key="tasks-tab"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="student-note-input" className="block text-xs font-medium text-slate-700 mb-1">
                      What&apos;s on your plate this week?
                    </label>
                    <textarea
                      id="student-note-input"
                      rows={2}
                      value={request.studentNote}
                      onChange={(e) => onUpdateRequest({ ...request, studentNote: e.target.value }, null)}
                      placeholder="e.g., I have 3 tests on Friday and soccer practice on Tue/Thu..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {/* Current Tasks List */}
                  {request.tasks.length > 0 && (
                    <ul className="divide-y divide-slate-100 border-y border-slate-100 sm:max-h-48 sm:overflow-y-auto">
                      {request.tasks.map((task) => (
                        <li key={task.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-2">
                            <span className="font-semibold text-slate-900">{task.title}</span>
                            <span className="text-slate-500 tabular-nums">
                              {task.subject} · {task.type} · Due {task.dueDay}
                              {task.estimatedMinutes ? ` · ${task.estimatedMinutes}m` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveTask(task.id)}
                            aria-label={`Remove ${task.title}`}
                            className="p-1 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Inline Add Task Row */}
                  <form onSubmit={handleAddTask} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                    <div className="col-span-2 sm:col-span-4">
                      <label htmlFor="new-task-title" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Task or test
                      </label>
                      <input
                        id="new-task-title"
                        type="text"
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="e.g., finish project"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-task-subject" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Subject
                      </label>
                      <input
                        id="new-task-subject"
                        type="text"
                        value={taskSubject}
                        onChange={(e) => setTaskSubject(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-task-type" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Type
                      </label>
                      <select
                        id="new-task-type"
                        value={taskType}
                        onChange={(e) => setTaskType(e.target.value as TaskType)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="homework">Homework</option>
                        <option value="test">Test</option>
                        <option value="project">Project</option>
                        <option value="revision">Revision</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-task-due" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Due
                      </label>
                      <select
                        id="new-task-due"
                        value={taskDueDay}
                        onChange={(e) => setTaskDueDay(e.target.value as DayOfWeek | 'Unspecified')}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        {DAYS_OF_WEEK.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                        <option value="Unspecified">Unspecified</option>
                      </select>
                    </div>
                    <div className="sm:col-span-1">
                      <label htmlFor="new-task-mins" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Mins
                      </label>
                      <input
                        id="new-task-mins"
                        type="number"
                        min={15}
                        max={240}
                        value={taskMinutes}
                        onChange={(e) => setTaskMinutes(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <button
                        type="submit"
                        aria-label="Add Task"
                        className="w-full inline-flex items-center justify-center py-1.5 px-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                </motion.div>
              ) : (
                <motion.div
                  key="commitments-tab"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="space-y-4"
                >
                  {request.commitments.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 border-y border-slate-100">
                      No fixed sports or family commitments yet. Add any protected hours below.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border-y border-slate-100 max-h-44 overflow-y-auto">
                      {request.commitments.map((c) => (
                        <li key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-slate-900">{c.title}</span>
                            <span className="text-slate-500 ml-2 font-mono tabular-nums">
                              {c.day} · {c.startTime}–{c.endTime} · {c.category}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCommitment(c.id)}
                            aria-label={`Remove ${c.title} on ${c.day}`}
                            className="p-1 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form onSubmit={handleAddCommitment} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                    <div className="col-span-2 sm:col-span-4">
                      <label htmlFor="new-comm-title" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Activity
                      </label>
                      <input
                        id="new-comm-title"
                        type="text"
                        value={commTitle}
                        onChange={(e) => setCommTitle(e.target.value)}
                        placeholder="e.g., Soccer Practice"
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-comm-cat" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Type
                      </label>
                      <select
                        id="new-comm-cat"
                        value={commCategory}
                        onChange={(e) => setCommCategory(e.target.value as CommitmentInput['category'])}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="sports">Sports</option>
                        <option value="family">Family</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-comm-day" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Day
                      </label>
                      <select
                        id="new-comm-day"
                        value={commDay}
                        onChange={(e) => setCommDay(e.target.value as DayOfWeek)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        {DAYS_OF_WEEK.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="new-comm-start" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Start
                      </label>
                      <input
                        id="new-comm-start"
                        type="time"
                        value={commStart}
                        onChange={(e) => setCommStart(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label htmlFor="new-comm-end" className="block text-[11px] font-medium text-slate-600 mb-1">
                        End
                      </label>
                      <input
                        id="new-comm-end"
                        type="time"
                        value={commEnd}
                        onChange={(e) => setCommEnd(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <button
                        type="submit"
                        aria-label="Add Commitment"
                        className="w-full inline-flex items-center justify-center py-1.5 px-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Compact 4-Agent Handoff Bar */}
          <AgentPipelineStrip result={result} isLoadingAi={isLoadingAi} />

          {/* Responsible AI Boundary Alert */}
          <AnimatePresence>
            {(result.scout.diagnosticBoundaryTriggered || result.scout.privacyRedactions.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                role="status"
                className="bg-red-50/70 border border-red-200 rounded-xl p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-red-950">
                  <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                  Responsible AI &amp; Privacy Guardrail Active
                </div>
                {result.scout.diagnosticBoundaryMessage && (
                  <p className="text-xs text-red-900 leading-relaxed">{result.scout.diagnosticBoundaryMessage}</p>
                )}
                {result.scout.privacyRedactions.length > 0 && (
                  <p className="text-xs text-red-900 leading-relaxed">{result.scout.privacyRedactions.join(' ')}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Clarifying Questions Card */}
          <AnimatePresence>
            {result.scout.clarifyingQuestions.length > 0 && (
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                aria-label="Clarifying Questions Needed"
                className="bg-amber-50/70 border border-amber-300 rounded-xl p-5"
              >
                <div className="flex items-start gap-2.5 mb-3">
                  <HelpCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-bold text-amber-950">
                      Agents Need More Details Before Guessing
                    </h2>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Scout paused on unclear tasks so your schedule stays realistic.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {result.scout.clarifyingQuestions.map((q) => (
                    <div key={q.id} className="bg-white border border-amber-200 rounded-lg p-3.5">
                      <div className="text-xs text-amber-800 font-medium mb-1">{q.reason}</div>
                      <label htmlFor={`clarify-input-${q.id}`} className="block text-sm font-semibold text-slate-900 mb-2">
                        {q.question}
                      </label>
                      {q.taskId && (
                        <input
                          id={`clarify-input-${q.id}`}
                          type="text"
                          value={draftAnswers[q.taskId] ?? ''}
                          onChange={(e) =>
                            setDraftAnswers((prev) => ({ ...prev, [q.taskId!]: e.target.value }))
                          }
                          placeholder={q.suggestedPlaceholder}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSubmitClarifications(false)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg transition-colors cursor-pointer"
                  >
                    Update Plan with Answers
                  </button>
                  <button
                    type="button"
                    disabled={isLoadingAi}
                    onClick={() => handleSubmitClarifications(true)}
                    className="px-4 py-2 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Re-Run AI Agents
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Compact Safety & Human Approval Gate */}
          <section
            aria-label="Safety Review and Human Approval"
            className={`border rounded-xl p-4 transition-colors ${
              result.humanApproval.approved
                ? 'bg-emerald-50/40 border-emerald-200'
                : 'bg-white border-amber-300'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.humanApproval.approved ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                )}
                <h2 className="font-display text-sm font-bold text-slate-900">
                  {result.humanApproval.approved
                    ? 'Wellbeing Verified & Plan Approved'
                    : 'Human Approval Needed'}
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-xs font-semibold ${
                    result.humanApproval.approved ? 'text-emerald-800' : 'text-amber-800'
                  }`}
                >
                  {result.humanApproval.approved
                    ? `● Approved${result.humanApproval.approvedBy ? ` (${result.humanApproval.approvedBy})` : ''}`
                    : '▲ Review Required'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowSafetyDetails((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showSafetyDetails ? 'Hide Checks' : 'View Checks'}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showSafetyDetails ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {result.sage.requiresHumanApproval && !result.humanApproval.approved && (
              <div className="mt-3 pt-3 border-t border-slate-200 space-y-2.5">
                <ul className="text-xs text-slate-700 list-disc pl-5 space-y-0.5">
                  {result.sage.approvalReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                  <div>
                    <label htmlFor="reviewer-role" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Reviewer
                    </label>
                    <select
                      id="reviewer-role"
                      value={reviewerRole}
                      onChange={(e) => setReviewerRole(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="Student + Parent/Guardian">Student + Parent/Guardian</option>
                      <option value="Student + Teacher">Student + Teacher</option>
                      <option value="Student Self-Check">Student Self-Check</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="approval-note" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Note (optional)
                    </label>
                    <input
                      id="approval-note"
                      type="text"
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="e.g., Agreed to ask teacher"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onApprovePlan(reviewerRole, approvalNote)}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Approve Study Plan
                  </motion.button>
                </div>
              </div>
            )}

            <AnimatePresence initial={false}>
              {showSafetyDetails && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  {result.sage.checks.map((check) => (
                    <div key={check.id} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-semibold text-slate-900">{check.label}</span>
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            check.status === 'pass'
                              ? 'text-emerald-700'
                              : check.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {check.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-slate-600">{check.detail}</p>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        {/* RIGHT: Gemini Study Buddy Chatbox + Interactive Study Toolkit */}
        <aside aria-label="Study Buddy Assistant and Tools" className="lg:col-span-5 space-y-4">
          <StudyBuddyChat
            request={request}
            result={result}
            onApplyRevisionFromChat={(instr) => handleApplyRevision(instr, true)}
          />
          <StudyToolkit />
        </aside>
      </div>

      {/* FULL-WIDTH WEEKLY STUDY PLAN + REVISION BAR */}
      <div className="mt-6 space-y-4">
        <WeeklyCalendarGrid atlas={result.atlas} isApproved={result.humanApproval.approved} />

        <section aria-label="Revise Study Plan" className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Revise Schedule
              </h2>
              <p className="text-xs text-slate-500">
                Describe a sudden change and watch Scout, Gauge, Atlas, and Sage adapt.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Unexpected family event removes 2 study hours on Wednesday',
                'Move Math to Thursday',
                'Add Science Quiz on Friday',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleApplyRevision(preset, false)}
                  className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="revision-input" className="sr-only">
              Revision instruction
            </label>
            <input
              id="revision-input"
              type="text"
              value={revisionInput}
              onChange={(e) => setRevisionInput(e.target.value)}
              placeholder="e.g., Unexpected family event removes 2 study hours on Wednesday"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <button
              type="button"
              disabled={isLoadingAi || !revisionInput.trim()}
              onClick={() => handleApplyRevision(undefined, false)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Revise Locally
            </button>
            <button
              type="button"
              disabled={isLoadingAi || !revisionInput.trim()}
              onClick={() => handleApplyRevision(undefined, true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Revise with AI
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
