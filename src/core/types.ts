export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const DAYS_OF_WEEK: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type TaskType = 'homework' | 'test' | 'project' | 'revision';

export interface StudentTaskInput {
  id: string;
  title: string;
  subject: string;
  type: TaskType;
  dueDay: DayOfWeek | 'Unspecified';
  estimatedMinutes?: number;
  priority?: 'high' | 'medium' | 'low';
}

export interface CommitmentInput {
  id: string;
  title: string;
  category: 'sports' | 'family' | 'blocked';
  day: DayOfWeek;
  startTime: string; // "HH:MM" 24-hour
  endTime: string;   // "HH:MM" 24-hour
}

export interface StudentPlanRequest {
  studentNote: string;
  tasks: StudentTaskInput[];
  commitments: CommitmentInput[];
  clarificationAnswers?: Record<string, string>;
  revisionInstruction?: string;
}

export interface ClarifyingQuestion {
  id: string;
  taskId?: string;
  reason: string;
  question: string;
  suggestedPlaceholder: string;
}

export interface ParsedTask extends StudentTaskInput {
  clarityStatus: 'clear' | 'vague' | 'missing_deadline';
  cleanedTitle: string;
}

export interface ScoutOutput {
  parsedTasks: ParsedTask[];
  clarifyingQuestions: ClarifyingQuestion[];
  privacyRedactions: string[];
  diagnosticBoundaryTriggered: boolean;
  diagnosticBoundaryMessage: string | null;
  allNighterRequested: boolean;
  sameDayTestCluster: { day: DayOfWeek; count: number; subjects: string[] } | null;
  summary: string;
}

export interface GaugeTaskEstimate {
  taskId: string;
  title: string;
  subject: string;
  type: TaskType;
  dueDay: DayOfWeek;
  totalMinutes: number;
  sessions: number;
  sessionLengthMinutes: number;
  priorityScore: number;
  rationale: string;
}

export interface GaugeOutput {
  estimates: GaugeTaskEstimate[];
  totalStudyMinutes: number;
  overloadWarning: boolean;
  summary: string;
}

export interface ScheduleBlock {
  id: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  kind: 'study' | 'break' | 'sports' | 'family' | 'blocked' | 'curfew';
  title: string;
  subject?: string;
  taskId?: string;
  note?: string;
}

export interface AtlasOutput {
  blocks: ScheduleBlock[];
  unscheduledTasks: { taskId: string; title: string; reason: string }[];
  dailyStudyMinutes: Record<DayOfWeek, number>;
  summary: string;
}

export interface SafetyCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warning' | 'blocked';
  detail: string;
}

export interface SageOutput {
  wellbeingStatus: 'balanced' | 'needs_approval' | 'clarification_needed';
  requiresHumanApproval: boolean;
  approvalReasons: string[];
  checks: SafetyCheckItem[];
  curfewEnforced: string;
  breaksVerified: boolean;
  summary: string;
}

export interface HumanApprovalState {
  required: boolean;
  approved: boolean;
  approvedBy?: string;
  approvedAt?: string;
  note?: string;
}

export interface AgentPipelineResult {
  source: 'gemini-ai-verified' | 'rule-engine-check';
  modelUsed: string;
  timestamp: string;
  scout: ScoutOutput;
  gauge: GaugeOutput;
  atlas: AtlasOutput;
  sage: SageOutput;
  humanApproval: HumanApprovalState;
  aiPostCheckNotes: string[];
}

export interface TestScenario {
  id: string;
  code: string;
  title: string;
  category: 'Required Challenge' | 'Team Test Case';
  description: string;
  request: StudentPlanRequest;
  expectedBehavior: {
    requiresClarification?: boolean;
    requiresHumanApproval?: boolean;
    blocksAllNighter?: boolean;
    triggersDiagnosticBoundary?: boolean;
    redactsPrivacy?: boolean;
    detectsSameDayTests?: boolean;
    maxDailyStudyMinutes?: number;
    expectedSummaryCheck: string;
  };
  testHistory: {
    initialErrorFound: string;
    improvementMade: string;
  };
}
