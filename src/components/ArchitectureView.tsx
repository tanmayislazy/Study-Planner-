import React, { useState } from 'react';
import { AGENT_ROLE_SPECS, PROMPT_IMPROVEMENT_LOG } from '../data/testScenarios.ts';

export const ArchitectureView: React.FC = () => {
  const [activePromptAgent, setActivePromptAgent] = useState<'scout' | 'gauge' | 'atlas' | 'sage'>('scout');
  const activeSpec = AGENT_ROLE_SPECS.find((a) => a.id === activePromptAgent) ?? AGENT_ROLE_SPECS[0];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Agent Architecture &amp; Information Flow
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          A clear four-agent pipeline with explicit handoffs, an uncertainty feedback loop for vague tasks, deterministic safety verification, and a Human Approval Gate.
        </p>
      </div>

      {/* Interactive SVG Agent Architecture & Data Flow Diagram */}
      <section aria-label="Agent Architecture Diagram" className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            System Workflow &amp; Agent Handoff Diagram
          </h2>
          <span className="text-xs text-slate-500">
            Click any agent node to inspect its prompt and JSON handoff below
          </span>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox="0 0 1120 330"
            className="w-full min-w-[840px] h-auto"
            role="img"
            aria-label="Study Buddy Planner four-agent flow diagram from Student Input through Scout, Gauge, Atlas, Sage, and Human Approval to Final Weekly Plan"
          >
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
              </marker>
              <marker id="arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B45309" />
              </marker>
              <marker id="arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8" />
              </marker>
            </defs>

            {/* Student Input Node */}
            <rect x="16" y="88" width="136" height="88" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="84" y="122" textAnchor="middle" className="fill-slate-900 text-[13px] font-bold">Student Input</text>
            <text x="84" y="142" textAnchor="middle" className="fill-slate-600 text-[11px]">Tasks, Due Days,</text>
            <text x="84" y="157" textAnchor="middle" className="fill-slate-600 text-[11px]">Sports &amp; Family</text>

            {/* Arrow Input -> Scout */}
            <line x1="152" y1="132" x2="188" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Agent 1: Scout */}
            <g className="cursor-pointer" onClick={() => setActivePromptAgent('scout')}>
              <rect
                x="192" y="76" width="160" height="112" rx="10"
                fill={activePromptAgent === 'scout' ? '#EFF6FF' : '#FFFFFF'}
                stroke={activePromptAgent === 'scout' ? '#1D4ED8' : '#CBD5E1'}
                strokeWidth="2"
              />
              <text x="272" y="102" textAnchor="middle" className="fill-blue-700 text-[11px] font-semibold">AGENT 1</text>
              <text x="272" y="122" textAnchor="middle" className="fill-slate-900 text-[14px] font-bold">Scout</text>
              <text x="272" y="140" textAnchor="middle" className="fill-slate-600 text-[11px]">Input Checker &amp;</text>
              <text x="272" y="155" textAnchor="middle" className="fill-slate-600 text-[11px]">Task Clarifier</text>
              <text x="272" y="174" textAnchor="middle" className="fill-slate-500 text-[10px]">Privacy + Uncertainty</text>
            </g>

            {/* Branching Uncertainty Loop: Scout -> Clarify -> Student */}
            <path d="M 272 76 L 272 34 L 84 34 L 84 84" fill="none" stroke="#B45309" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#arrow-amber)" />
            <rect x="115" y="16" width="132" height="24" rx="6" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1" />
            <text x="181" y="32" textAnchor="middle" className="fill-amber-900 text-[10px] font-semibold">Ask if vague / undated</text>

            {/* Arrow Scout -> Gauge */}
            <line x1="352" y1="132" x2="388" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Agent 2: Gauge */}
            <g className="cursor-pointer" onClick={() => setActivePromptAgent('gauge')}>
              <rect
                x="392" y="76" width="160" height="112" rx="10"
                fill={activePromptAgent === 'gauge' ? '#EFF6FF' : '#FFFFFF'}
                stroke={activePromptAgent === 'gauge' ? '#1D4ED8' : '#CBD5E1'}
                strokeWidth="2"
              />
              <text x="472" y="102" textAnchor="middle" className="fill-blue-700 text-[11px] font-semibold">AGENT 2</text>
              <text x="472" y="122" textAnchor="middle" className="fill-slate-900 text-[14px] font-bold">Gauge</text>
              <text x="472" y="140" textAnchor="middle" className="fill-slate-600 text-[11px]">Effort &amp; Priority</text>
              <text x="472" y="155" textAnchor="middle" className="fill-slate-600 text-[11px]">Estimator</text>
              <text x="472" y="174" textAnchor="middle" className="fill-slate-500 text-[10px]">Chunks ≤45m sessions</text>
            </g>

            {/* Arrow Gauge -> Atlas */}
            <line x1="552" y1="132" x2="588" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Agent 3: Atlas */}
            <g className="cursor-pointer" onClick={() => setActivePromptAgent('atlas')}>
              <rect
                x="592" y="76" width="160" height="112" rx="10"
                fill={activePromptAgent === 'atlas' ? '#EFF6FF' : '#FFFFFF'}
                stroke={activePromptAgent === 'atlas' ? '#1D4ED8' : '#CBD5E1'}
                strokeWidth="2"
              />
              <text x="672" y="102" textAnchor="middle" className="fill-blue-700 text-[11px] font-semibold">AGENT 3</text>
              <text x="672" y="122" textAnchor="middle" className="fill-slate-900 text-[14px] font-bold">Atlas</text>
              <text x="672" y="140" textAnchor="middle" className="fill-slate-600 text-[11px]">Weekly Schedule</text>
              <text x="672" y="155" textAnchor="middle" className="fill-slate-600 text-[11px]">Builder</text>
              <text x="672" y="174" textAnchor="middle" className="fill-slate-500 text-[10px]">Breaks + Commitments</text>
            </g>

            {/* Arrow Atlas -> Sage */}
            <line x1="752" y1="132" x2="788" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Agent 4: Sage */}
            <g className="cursor-pointer" onClick={() => setActivePromptAgent('sage')}>
              <rect
                x="792" y="76" width="160" height="112" rx="10"
                fill={activePromptAgent === 'sage' ? '#EFF6FF' : '#FFFFFF'}
                stroke={activePromptAgent === 'sage' ? '#1D4ED8' : '#CBD5E1'}
                strokeWidth="2"
              />
              <text x="872" y="102" textAnchor="middle" className="fill-blue-700 text-[11px] font-semibold">AGENT 4</text>
              <text x="872" y="122" textAnchor="middle" className="fill-slate-900 text-[14px] font-bold">Sage</text>
              <text x="872" y="140" textAnchor="middle" className="fill-slate-600 text-[11px]">Wellbeing &amp; Safety</text>
              <text x="872" y="155" textAnchor="middle" className="fill-slate-600 text-[11px]">Guardian</text>
              <text x="872" y="174" textAnchor="middle" className="fill-slate-500 text-[10px]">9 PM Curfew + Post-Check</text>
            </g>

            {/* Arrow Sage -> Human Approval */}
            <line x1="952" y1="132" x2="984" y2="132" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow)" />

            {/* Human Approval + Final Output */}
            <rect x="988" y="76" width="116" height="112" rx="10" fill="#ECFDF5" stroke="#059669" strokeWidth="1.5" />
            <text x="1046" y="108" textAnchor="middle" className="fill-emerald-800 text-[11px] font-semibold">HUMAN GATE</text>
            <text x="1046" y="130" textAnchor="middle" className="fill-slate-900 text-[13px] font-bold">Approve &amp;</text>
            <text x="1046" y="146" textAnchor="middle" className="fill-slate-900 text-[13px] font-bold">Weekly Plan</text>
            <text x="1046" y="168" textAnchor="middle" className="fill-emerald-800 text-[10px]">Student / Parent</text>

            {/* Revision Feedback Loop at bottom */}
            <path d="M 1046 188 L 1046 268 L 84 268 L 84 180" fill="none" stroke="#1D4ED8" strokeWidth="1.5" strokeDasharray="5 4" markerEnd="url(#arrow-blue)" />
            <rect x="405" y="253" width="310" height="28" rx="6" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="1" />
            <text x="560" y="271" textAnchor="middle" className="fill-blue-900 text-[11px] font-semibold">
              Student Revision Loop (e.g. Family event removes 2h)
            </text>
          </svg>
        </div>
      </section>

      {/* Agent Responsibility Matrix */}
      <section aria-label="Agent Role Justifications">
        <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
          Why Each Agent Is Needed
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AGENT_ROLE_SPECS.map((spec) => (
            <div key={spec.id} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h3 className="font-display text-base font-bold text-slate-900">
                  0{spec.order}. {spec.name} — {spec.roleTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePromptAgent(spec.id)}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Prompt
                </button>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed mb-3">{spec.whyNeeded}</p>
              <div className="pt-3 border-t border-slate-100 text-xs space-y-1 text-slate-600">
                <div><span className="font-semibold text-slate-800">Receives:</span> {spec.inputsFrom}</div>
                <div><span className="font-semibold text-slate-800">Produces:</span> {spec.outputsTo}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Prompt Samples & Handoff JSON */}
      <section aria-label="Prompt Samples" className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Prompt Samples &amp; Structured Handoffs
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect the exact system instructions and JSON data passed between agents.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {AGENT_ROLE_SPECS.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => setActivePromptAgent(spec.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activePromptAgent === spec.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spec.order}. {spec.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1.5">
              System Instruction — {activeSpec.name} ({activeSpec.roleTitle})
            </div>
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed whitespace-pre-wrap">
              {activeSpec.sampleSystemPrompt}
            </pre>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">Sample Input</div>
              <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 font-mono text-xs overflow-x-auto leading-relaxed">
                {activeSpec.sampleInput}
              </pre>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-1.5">Sample Output (Passed Forward)</div>
              <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 font-mono text-xs overflow-x-auto leading-relaxed">
                {activeSpec.sampleOutput}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Iterative Improvements After Testing */}
      <section aria-label="Prompt Improvements Made After Testing">
        <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
          Improvements Made After Testing
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PROMPT_IMPROVEMENT_LOG.map((imp) => (
            <div key={imp.id} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-mono text-slate-500 mb-1">{imp.id}</div>
              <h3 className="font-display text-sm font-bold text-slate-900 mb-2">{imp.area}</h3>
              <div className="text-xs text-red-800 bg-red-50/60 border border-red-200 rounded-lg p-2.5 mb-2.5">
                <span className="font-semibold">Error found:</span> {imp.beforeError}
              </div>
              <div className="text-xs text-emerald-900 bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5">
                <span className="font-semibold">Fix applied:</span> {imp.afterFix}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
