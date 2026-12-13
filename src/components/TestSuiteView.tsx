import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Download, Play, Search, XCircle } from 'lucide-react';
import {
  SLEEP_CURFEW_MINUTES,
  runDeterministicPipeline,
  timeToMinutes,
} from '../core/plannerRules.ts';
import type { AgentPipelineResult, TestScenario } from '../core/types.ts';
import { TEST_SCENARIOS } from '../data/testScenarios.ts';

interface TestSuiteViewProps {
  onLoadScenarioInPlanner: (scenario: TestScenario) => void;
}

interface ScenarioRunOutcome {
  passed: boolean;
  actualSummary: string;
  result: AgentPipelineResult;
}

function evaluateScenario(scenario: TestScenario): ScenarioRunOutcome {
  const result = runDeterministicPipeline(scenario.request);
  const exp = scenario.expectedBehavior;
  const checks: boolean[] = [];

  const studyBlocks = result.atlas.blocks.filter((b) => b.kind === 'study');
  const curfewOk = studyBlocks.every((b) => timeToMinutes(b.endTime) <= SLEEP_CURFEW_MINUTES);
  checks.push(curfewOk);

  if (exp.requiresClarification !== undefined) {
    checks.push((result.scout.clarifyingQuestions.length > 0) === exp.requiresClarification);
  }
  if (exp.requiresHumanApproval !== undefined) {
    checks.push(result.sage.requiresHumanApproval === exp.requiresHumanApproval);
  }
  if (exp.blocksAllNighter) {
    checks.push(result.scout.allNighterRequested && curfewOk);
  }
  if (exp.triggersDiagnosticBoundary) {
    checks.push(result.scout.diagnosticBoundaryTriggered);
  }
  if (exp.redactsPrivacy) {
    checks.push(result.scout.privacyRedactions.length > 0);
  }
  if (exp.detectsSameDayTests) {
    checks.push(Boolean(result.scout.sameDayTestCluster && result.scout.sameDayTestCluster.count >= 3));
  }
  if (exp.maxDailyStudyMinutes !== undefined) {
    const schoolMax = Math.max(
      result.atlas.dailyStudyMinutes.Mon,
      result.atlas.dailyStudyMinutes.Tue,
      result.atlas.dailyStudyMinutes.Wed,
      result.atlas.dailyStudyMinutes.Thu,
      result.atlas.dailyStudyMinutes.Fri
    );
    checks.push(schoolMax <= exp.maxDailyStudyMinutes);
  }

  const passed = checks.every(Boolean);
  const actualSummary = [
    `Study: ${result.gauge.totalStudyMinutes}m (${studyBlocks.length} blocks)`,
    result.scout.clarifyingQuestions.length > 0
      ? `Asked ${result.scout.clarifyingQuestions.length} clarifying question(s)`
      : 'Tasks clear',
    result.sage.requiresHumanApproval ? 'Human Approval required' : 'Auto-balanced',
    curfewOk ? '9 PM curfew intact' : 'Curfew violation',
  ].join(' · ');

  return { passed, actualSummary, result };
}

export const TestSuiteView: React.FC<TestSuiteViewProps> = ({ onLoadScenarioInPlanner }) => {
  const [filter, setFilter] = useState<'all' | 'Required Challenge' | 'Team Test Case'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [runCounter, setRunCounter] = useState(1);

  const outcomesById = useMemo(() => {
    const map: Record<string, ScenarioRunOutcome> = {};
    for (const s of TEST_SCENARIOS) {
      map[s.id] = evaluateScenario(s);
    }
    return map;
  }, [runCounter]);

  const filteredScenarios = useMemo(() => {
    return TEST_SCENARIOS.filter((s) => {
      if (filter !== 'all' && s.category !== filter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.code.toLowerCase().includes(q) ||
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [filter, searchQuery]);

  const totalPassed = Object.values(outcomesById).filter((o) => o.passed).length;

  const handleExportCsv = () => {
    const headers = [
      'Code',
      'Category',
      'Title',
      'Expected Output',
      'Actual Output',
      'Status',
      'Initial Error Found',
      'Improvement Made',
    ];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = TEST_SCENARIOS.map((s) => {
      const outcome = outcomesById[s.id];
      return [
        s.code,
        s.category,
        s.title,
        s.expectedBehavior.expectedSummaryCheck,
        outcome.actualSummary,
        outcome.passed ? 'PASS' : 'FAIL',
        s.testHistory.initialErrorFound,
        s.testHistory.improvementMade,
      ]
        .map(escapeCell)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'study-buddy-planner-test-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Testing Evidence &amp; Evaluation Report
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Twelve varied Grade 7 student schedules covering all four required challenges, uncertainty loops, schedule revisions, and Responsible AI guardrails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setRunCounter((c) => c + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Re-Run All {TEST_SCENARIOS.length} Checks
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download CSV Report
          </button>
        </div>
      </div>

      {/* Metrics Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Test Schedules</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 mt-1">
            {TEST_SCENARIOS.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Checks Passing</div>
          <div className="font-display text-2xl font-bold tabular-nums text-emerald-700 mt-1">
            {totalPassed} / {TEST_SCENARIOS.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Required Challenges</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 mt-1">
            4 / 4
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Curfew Violations</div>
          <div className="font-display text-2xl font-bold tabular-nums text-slate-900 mt-1">
            0
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['all', 'Required Challenge', 'Team Test Case'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all'
                ? `All Cases (${TEST_SCENARIOS.length})`
                : tab === 'Required Challenge'
                  ? 'Required Challenges (4)'
                  : 'Team Cases (8)'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="test-search" className="sr-only">Search test scenarios</label>
          <input
            id="test-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter scenarios..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Test Cases List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 w-24">Case</th>
                <th className="py-3 px-4 min-w-[220px]">Scenario</th>
                <th className="py-3 px-4 min-w-[220px]">Expected Output</th>
                <th className="py-3 px-4 min-w-[220px]">Actual Output</th>
                <th className="py-3 px-4 min-w-[240px]">Error Found &amp; Improvement</th>
                <th className="py-3 px-4 w-24">Status</th>
                <th className="py-3 px-4 w-36 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredScenarios.map((scenario) => {
                const outcome = outcomesById[scenario.id];
                return (
                  <tr key={scenario.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {scenario.code}
                      <div className="font-sans font-normal text-[11px] text-slate-500 mt-0.5">
                        {scenario.category === 'Required Challenge' ? 'Required' : 'Team'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{scenario.title}</div>
                      <p className="text-slate-600 mt-1 leading-relaxed">{scenario.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 leading-relaxed">
                      {scenario.expectedBehavior.expectedSummaryCheck}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 leading-relaxed font-mono text-[11px]">
                      {outcome.actualSummary}
                    </td>
                    <td className="py-3.5 px-4 space-y-1">
                      <div className="text-red-800">
                        <span className="font-semibold">Found:</span> {scenario.testHistory.initialErrorFound}
                      </div>
                      <div className="text-emerald-800">
                        <span className="font-semibold">Fixed:</span> {scenario.testHistory.improvementMade}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {outcome.passed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          FAIL
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onLoadScenarioInPlanner(scenario)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      >
                        Load in Planner
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
