import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { runDeterministicPipeline } from './core/plannerRules.ts';
import type { AgentPipelineResult, StudentPlanRequest, TestScenario } from './core/types.ts';
import { TEST_SCENARIOS } from './data/testScenarios.ts';
import { ArchitectureView } from './components/ArchitectureView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PlannerWorkspace } from './components/PlannerWorkspace.tsx';
import { SafetyRulesView } from './components/SafetyRulesView.tsx';
import { TestSuiteView } from './components/TestSuiteView.tsx';
import { type AppView, TopNav } from './components/TopNav.tsx';

const STORAGE_KEY = 'study_buddy_planner_state_v1';

interface PersistedState {
  request: StudentPlanRequest;
  result: AgentPipelineResult;
  activeScenarioTitle: string | null;
}

function getDefaultState(): PersistedState {
  const defaultScenario = TEST_SCENARIOS[0]; // TC-01: 3 Tests Same Day
  const req = structuredClone(defaultScenario.request);
  return {
    request: req,
    result: runDeterministicPipeline(req),
    activeScenarioTitle: `${defaultScenario.code}: ${defaultScenario.title}`,
  };
}

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as PersistedState;
    if (parsed?.request && parsed?.result?.atlas && parsed?.result?.sage) {
      return parsed;
    }
  } catch {
    // Ignore invalid storage
  }
  return getDefaultState();
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('planner');
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const handleUpdateRequest = (nextReq: StudentPlanRequest, scenarioTitle?: string | null) => {
    setState((prev) => ({
      ...prev,
      request: nextReq,
      activeScenarioTitle: scenarioTitle !== undefined ? scenarioTitle : prev.activeScenarioTitle,
    }));
  };

  const handleRunLocalVerifier = (req: StudentPlanRequest) => {
    setApiError(null);
    const verified = runDeterministicPipeline(req);
    setState((prev) => ({
      ...prev,
      request: req,
      result: verified,
    }));
  };

  const handleRunAiPipeline = async (req: StudentPlanRequest) => {
    setIsLoadingAi(true);
    setApiError(null);
    try {
      const response = await fetch('/api/agents/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      const data = await response.json();
      if (!response.ok) {
        setApiError(data?.error || `Server returned ${response.status}.`);
        return;
      }
      setState((prev) => ({
        ...prev,
        request: req,
        result: data as AgentPipelineResult,
      }));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Network error calling AI agents.';
      setApiError(message);
    } finally {
      setIsLoadingAi(false);
    }
  };

  const handleApprovePlan = (approvedBy: string, note: string) => {
    setState((prev) => ({
      ...prev,
      result: {
        ...prev.result,
        humanApproval: {
          required: prev.result.sage.requiresHumanApproval,
          approved: true,
          approvedBy,
          approvedAt: new Date().toISOString(),
          note: note.trim() || undefined,
        },
      },
    }));
  };

  const handleNewPlan = () => {
    const emptyReq: StudentPlanRequest = {
      studentNote: '',
      tasks: [],
      commitments: [],
    };
    setApiError(null);
    setState({
      request: emptyReq,
      result: runDeterministicPipeline(emptyReq),
      activeScenarioTitle: null,
    });
    setActiveView('planner');
  };

  const handleLoadScenarioInPlanner = (scenario: TestScenario) => {
    const req = structuredClone(scenario.request);
    setApiError(null);
    setState({
      request: req,
      result: runDeterministicPipeline(req),
      activeScenarioTitle: `${scenario.code}: ${scenario.title}`,
    });
    setActiveView('planner');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <TopNav
          activeView={activeView}
          onNavigate={setActiveView}
          onNewPlan={handleNewPlan}
        />

        <main className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeView === 'planner' && (
                <PlannerWorkspace
                  request={state.request}
                  result={state.result}
                  isLoadingAi={isLoadingAi}
                  apiError={apiError}
                  activeScenarioTitle={state.activeScenarioTitle}
                  onUpdateRequest={handleUpdateRequest}
                  onRunAiPipeline={handleRunAiPipeline}
                  onRunLocalVerifier={handleRunLocalVerifier}
                  onApprovePlan={handleApprovePlan}
                />
              )}

              {activeView === 'architecture' && <ArchitectureView />}

              {activeView === 'tests' && (
                <TestSuiteView onLoadScenarioInPlanner={handleLoadScenarioInPlanner} />
              )}

              {activeView === 'safety' && <SafetyRulesView />}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="border-t border-slate-200 bg-white mt-12">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>Study Buddy Planner · Grade 7 Wellbeing Study Hub</span>
            <span>9:00 PM Sleep Curfew · Non-Diagnostic · Human-Approved Plans</span>
          </div>
        </footer>
        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
