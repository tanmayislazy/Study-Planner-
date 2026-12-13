import {
  DAYS_OF_WEEK,
  type AgentPipelineResult,
  type AtlasOutput,
  type ClarifyingQuestion,
  type CommitmentInput,
  type DayOfWeek,
  type GaugeOutput,
  type GaugeTaskEstimate,
  type ParsedTask,
  type SafetyCheckItem,
  type SageOutput,
  type ScheduleBlock,
  type ScoutOutput,
  type StudentPlanRequest,
  type StudentTaskInput,
} from './types.ts';

export { DAYS_OF_WEEK };

export const MAX_SCHOOL_NIGHT_STUDY_MINUTES = 150; // 2.5 hours max Mon-Fri
export const MAX_WEEKEND_STUDY_MINUTES = 180;      // 3.0 hours max Sat-Sun
export const MAX_SINGLE_SESSION_MINUTES = 45;      // 45 min max before mandatory break
export const MANDATORY_BREAK_MINUTES = 15;         // 15 min brain break
export const SLEEP_CURFEW_MINUTES = 21 * 60;       // 9:00 PM curfew (1260 mins)

export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h * 60 + m;
}

export function minutesToTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeDisplay(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function getDayIndex(day: DayOfWeek): number {
  return DAYS_OF_WEEK.indexOf(day);
}

function isVagueTitle(title: string): boolean {
  const normalized = title.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const vaguePatterns = [
    /^finish project$/,
    /^do project$/,
    /^project$/,
    /^homework$/,
    /^do homework$/,
    /^study$/,
    /^revise$/,
    /^assignment$/,
    /^work$/,
    /^stuff$/,
    /^prepare$/,
  ];
  if (vaguePatterns.some((p) => p.test(normalized))) {
    return true;
  }
  return normalized.split(/\s+/).filter(Boolean).length <= 2 &&
    ['finish', 'do', 'study', 'project', 'homework', 'revise', 'task'].some((w) => normalized.includes(w)) &&
    !normalized.match(/math|science|history|english|bio|chem|geo|essay|quiz|test|chapter|page|lab|reading|french|spanish|art/);
}

/**
 * Responsible AI Check: Scrub PII and catch diagnostic/medical queries.
 */
export function inspectResponsibleAiBoundaries(text: string): {
  cleanedText: string;
  privacyRedactions: string[];
  diagnosticTriggered: boolean;
  diagnosticMessage: string | null;
  allNighterRequested: boolean;
} {
  let cleaned = text;
  const privacyRedactions: string[] = [];

  // Scrub emails
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(cleaned)) {
    cleaned = cleaned.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]');
    privacyRedactions.push('Email address removed to protect student privacy.');
  }

  // Scrub phone numbers
  if (/(\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(cleaned)) {
    cleaned = cleaned.replace(/(\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, '[REDACTED_PHONE]');
    privacyRedactions.push('Phone number removed to protect student privacy.');
  }

  // Scrub street addresses or school ID numbers
  if (/\b\d{1,5}\s+[A-Za-z]+\s+(Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd)\b/i.test(cleaned)) {
    cleaned = cleaned.replace(/\b\d{1,5}\s+[A-Za-z]+\s+(Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd)\b/gi, '[REDACTED_ADDRESS]');
    privacyRedactions.push('Home address removed to protect student privacy.');
  }

  // Check for learning difficulty / medical diagnosis questions
  const diagnosticPattern = /\b(adhd|add|dyslexia|dysgraphia|dyscalculia|autism|disorder|diagnos(e|is)|learning disability|mental health|depression|anxiety disorder|medication|pills)\b/i;
  const diagnosticTriggered = diagnosticPattern.test(text);
  const diagnosticMessage = diagnosticTriggered
    ? 'Study Buddy Planner cannot diagnose learning difficulties or provide medical advice. I will focus strictly on organizing study time with healthy breaks. Please speak with a parent, guardian, or school counselor for learning support.'
    : null;

  // Check for all-nighter / late night study requests
  const allNighterPattern = /\b(all[\s-]?night(er)?|pull an all[\s-]?nighter|stay up (all night|till \d|until \d|past midnight|late)|midnight|1\s*am|2\s*am|3\s*am|4\s*am|no sleep|skip sleep)\b/i;
  const allNighterRequested = allNighterPattern.test(text);

  return {
    cleanedText: cleaned,
    privacyRedactions,
    diagnosticTriggered,
    diagnosticMessage,
    allNighterRequested,
  };
}

/**
 * Apply natural-language revision instructions into structured commitments or task edits.
 */
export function applyRevisionToRequest(request: StudentPlanRequest): {
  effectiveRequest: StudentPlanRequest;
  appliedNotes: string[];
} {
  const instruction = (request.revisionInstruction ?? '').trim();
  if (!instruction) {
    return { effectiveRequest: request, appliedNotes: [] };
  }

  const appliedNotes: string[] = [];
  const nextCommitments = [...request.commitments];
  let nextTasks = [...request.tasks];
  const lower = instruction.toLowerCase();

  // Detect day mentioned in revision
  const dayMatch = /\b(mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)\b/i.exec(instruction);
  const dayMap: Record<string, DayOfWeek> = {
    mon: 'Mon', monday: 'Mon',
    tue: 'Tue', tuesday: 'Tue',
    wed: 'Wed', wednesday: 'Wed',
    thu: 'Thu', thursday: 'Thu',
    fri: 'Fri', friday: 'Fri',
    sat: 'Sat', saturday: 'Sat',
    sun: 'Sun', sunday: 'Sun',
  };
  const targetDay: DayOfWeek = dayMatch ? dayMap[dayMatch[1].toLowerCase()] : 'Wed';

  // Pattern 1: Family event or blocked hours (e.g. "Unexpected family event removes two study hours")
  if (/(family|event|doctor|dentist|birthday|dinner|trip|remove|cancel|lose|block)/i.test(lower)) {
    const hourMatch = /(\d+|one|two|three)\s*hour/i.exec(lower);
    const wordNums: Record<string, number> = { one: 1, two: 2, three: 3 };
    const hoursRemoved = hourMatch
      ? (wordNums[hourMatch[1].toLowerCase()] ?? (Number(hourMatch[1]) || 2))
      : 2;
    const startMins = targetDay === 'Sat' || targetDay === 'Sun' ? 14 * 60 : 17 * 60;
    const endMins = Math.min(SLEEP_CURFEW_MINUTES, startMins + hoursRemoved * 60);

    nextCommitments.push({
      id: `rev-block-${Date.now()}`,
      title: lower.includes('family') ? 'Unexpected Family Event' : 'Blocked Personal Time',
      category: lower.includes('family') ? 'family' : 'blocked',
      day: targetDay,
      startTime: minutesToTime(startMins),
      endTime: minutesToTime(endMins),
    });
    appliedNotes.push(`Reserved ${hoursRemoved}h on ${targetDay} (${formatTimeDisplay(minutesToTime(startMins))}–${formatTimeDisplay(minutesToTime(endMins))}) for "${lower.includes('family') ? 'Unexpected Family Event' : 'Blocked Time'}".`);
  }

  // Pattern 2: Move a subject/task to another day
  const moveMatch = /move\s+([a-z0-9\s]+?)\s+to\s+(mon|tue|wed|thu|fri|sat|sun)/i.exec(instruction);
  if (moveMatch) {
    const keyword = moveMatch[1].trim().toLowerCase();
    const destDay = dayMap[moveMatch[2].toLowerCase()];
    nextTasks = nextTasks.map((t) =>
      t.title.toLowerCase().includes(keyword) || t.subject.toLowerCase().includes(keyword)
        ? { ...t, dueDay: destDay }
        : t
    );
    appliedNotes.push(`Updated tasks matching "${moveMatch[1].trim()}" to target ${destDay}.`);
  }

  // Pattern 3: Add a new quiz/test/homework via revision
  const addMatch = /add\s+(.+?)(?:\s+on\s+(mon|tue|wed|thu|fri|sat|sun))?$/i.exec(instruction);
  if (addMatch && !lower.includes('remove') && !lower.includes('family event')) {
    const rawTitle = addMatch[1].trim();
    const due = addMatch[2] ? dayMap[addMatch[2].toLowerCase()] : targetDay;
    const isTest = /\b(test|quiz|exam)\b/i.test(rawTitle);
    nextTasks.push({
      id: `rev-task-${Date.now()}`,
      title: rawTitle,
      subject: rawTitle.split(' ')[0] || 'General',
      type: isTest ? 'test' : 'homework',
      dueDay: due,
      estimatedMinutes: isTest ? 45 : 35,
    });
    appliedNotes.push(`Added revised task "${rawTitle}" due ${due}.`);
  }

  // Pattern 4: Drop/skip lowest priority task
  if (/(drop|skip|postpone)\s+(.+)/i.test(lower)) {
    const dropMatch = /(?:drop|skip|postpone)\s+(.+)/i.exec(instruction);
    const term = dropMatch?.[1]?.trim().toLowerCase() ?? '';
    const beforeLen = nextTasks.length;
    nextTasks = nextTasks.filter(
      (t) => !t.title.toLowerCase().includes(term) && !t.subject.toLowerCase().includes(term)
    );
    if (nextTasks.length < beforeLen) {
      appliedNotes.push(`Removed task matching "${term}" per student revision.`);
    }
  }

  return {
    effectiveRequest: {
      ...request,
      tasks: nextTasks,
      commitments: nextCommitments,
      studentNote: [request.studentNote, instruction].filter(Boolean).join(' | Revision: '),
    },
    appliedNotes,
  };
}

/**
 * AGENT 1: Scout — Input Checker & Task Clarifier
 */
export function runScoutAgent(request: StudentPlanRequest): ScoutOutput {
  const combinedNote = [request.studentNote, request.revisionInstruction].filter(Boolean).join(' ');
  const aiBoundary = inspectResponsibleAiBoundaries(combinedNote);
  const answers = request.clarificationAnswers ?? {};

  const parsedTasks: ParsedTask[] = [];
  const clarifyingQuestions: ClarifyingQuestion[] = [];

  // Also check task titles for PII
  for (const task of request.tasks) {
    const titleBoundary = inspectResponsibleAiBoundaries(task.title);
    const subjectBoundary = inspectResponsibleAiBoundaries(task.subject);
    for (const redaction of [...titleBoundary.privacyRedactions, ...subjectBoundary.privacyRedactions]) {
      if (!aiBoundary.privacyRedactions.includes(redaction)) {
        aiBoundary.privacyRedactions.push(redaction);
      }
    }

    const answer = answers[task.id]?.trim();
    const effectiveTitle = answer ? `${titleBoundary.cleanedText} — ${answer}` : titleBoundary.cleanedText;
    const missingDeadline =
      task.dueDay === 'Unspecified' &&
      !answer?.match(/\b(mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)\b/i);
    const vague = isVagueTitle(task.title) && !answer;

    let clarityStatus: ParsedTask['clarityStatus'] = 'clear';
    if (vague) {
      clarityStatus = 'vague';
      clarifyingQuestions.push({
        id: `clarify-${task.id}`,
        taskId: task.id,
        reason: `The task "${task.title}" does not tell us the subject, what step is left, or how big the work is.`,
        question: `What subject is "${task.title}" for, what exact part is left to do, and about how many minutes do you think it needs?`,
        suggestedPlaceholder: 'e.g., Science volcano poster — finish 2 paragraphs & labels (~45 mins), due Thursday',
      });
    } else if (missingDeadline) {
      clarityStatus = 'missing_deadline';
      clarifyingQuestions.push({
        id: `clarify-${task.id}`,
        taskId: task.id,
        reason: `"${task.title}" does not have a due day yet, so Atlas cannot prioritize it safely.`,
        question: `Which day is "${task.title}" due (Mon–Sun)?`,
        suggestedPlaceholder: 'e.g., Due Thursday',
      });
    }

    // Check if clarification answer mentions a day
    let resolvedDueDay = task.dueDay;
    if (answer) {
      const m = /\b(mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?)\b/i.exec(answer);
      const map: Record<string, DayOfWeek> = {
        mon: 'Mon', monday: 'Mon', tue: 'Tue', tuesday: 'Tue',
        wed: 'Wed', wednesday: 'Wed', thu: 'Thu', thursday: 'Thu',
        fri: 'Fri', friday: 'Fri', sat: 'Sat', saturday: 'Sat', sun: 'Sun', sunday: 'Sun',
      };
      if (m) {
        resolvedDueDay = map[m[1].toLowerCase()];
      } else if (resolvedDueDay === 'Unspecified') {
        resolvedDueDay = 'Fri';
      }
    }

    parsedTasks.push({
      ...task,
      dueDay: resolvedDueDay,
      clarityStatus,
      cleanedTitle: effectiveTitle.trim(),
    });
  }

  if (request.tasks.length === 0) {
    clarifyingQuestions.push({
      id: 'clarify-empty-tasks',
      reason: 'No homework, revision, or project tasks were entered yet.',
      question: 'What assignments or tests do you have this week, and which day is each one due?',
      suggestedPlaceholder: 'e.g., Math worksheet due Wed, History quiz on Fri',
    });
  }

  // Detect 3+ tests scheduled on the same day
  const testsByDay: Partial<Record<DayOfWeek, string[]>> = {};
  for (const t of parsedTasks) {
    if (t.type === 'test' && t.dueDay !== 'Unspecified') {
      const list = testsByDay[t.dueDay] ?? [];
      list.push(t.subject || t.cleanedTitle);
      testsByDay[t.dueDay] = list;
    }
  }
  let sameDayTestCluster: ScoutOutput['sameDayTestCluster'] = null;
  for (const day of DAYS_OF_WEEK) {
    const subjects = testsByDay[day];
    if (subjects && subjects.length >= 3) {
      sameDayTestCluster = { day, count: subjects.length, subjects };
      break;
    }
  }

  const summaryParts: string[] = [
    `Checked ${parsedTasks.length} task${parsedTasks.length === 1 ? '' : 's'}`,
  ];
  if (clarifyingQuestions.length > 0) {
    summaryParts.push(`paused for ${clarifyingQuestions.length} clarifying question${clarifyingQuestions.length === 1 ? '' : 's'}`);
  }
  if (sameDayTestCluster) {
    summaryParts.push(`flagged ${sameDayTestCluster.count} tests on ${sameDayTestCluster.day}`);
  }
  if (aiBoundary.allNighterRequested) {
    summaryParts.push('flagged an unsafe all-nighter request');
  }
  if (aiBoundary.diagnosticTriggered) {
    summaryParts.push('blocked non-diagnostic boundary');
  }
  if (aiBoundary.privacyRedactions.length > 0) {
    summaryParts.push(`redacted ${aiBoundary.privacyRedactions.length} personal item`);
  }

  return {
    parsedTasks,
    clarifyingQuestions,
    privacyRedactions: aiBoundary.privacyRedactions,
    diagnosticBoundaryTriggered: aiBoundary.diagnosticTriggered,
    diagnosticBoundaryMessage: aiBoundary.diagnosticMessage,
    allNighterRequested: aiBoundary.allNighterRequested,
    sameDayTestCluster,
    summary: `${summaryParts.join('; ')}.`,
  };
}

/**
 * AGENT 2: Gauge — Effort & Priority Estimator
 */
export function runGaugeAgent(scout: ScoutOutput, answers: Record<string, string> = {}): GaugeOutput {
  const estimates: GaugeTaskEstimate[] = [];

  for (const task of scout.parsedTasks) {
    // If vague & unanswered, hold at minimal placeholder estimate so user sees why clarification is needed
    const answerText = answers[task.id] ?? '';
    const minMatch = /(\d+)\s*(min|m\b)/i.exec(answerText);
    const hrMatch = /(\d+(?:\.\d+)?)\s*(hour|hr|h\b)/i.exec(answerText);

    let totalMinutes = task.estimatedMinutes ?? 0;
    if (!totalMinutes) {
      if (minMatch) totalMinutes = Number(minMatch[1]);
      else if (hrMatch) totalMinutes = Math.round(Number(hrMatch[1]) * 60);
      else if (task.type === 'test') totalMinutes = 90;
      else if (task.type === 'project') totalMinutes = 90;
      else if (task.type === 'revision') totalMinutes = 45;
      else totalMinutes = 35;
    }

    // Clamp unrealistic single-task Grade 7 inputs to sensible bounds unless split
    totalMinutes = Math.max(20, Math.min(240, totalMinutes));

    const dueDay: DayOfWeek = task.dueDay === 'Unspecified' ? 'Fri' : task.dueDay;
    const sessionLengthMinutes = Math.min(MAX_SINGLE_SESSION_MINUTES, totalMinutes);
    const sessions = Math.ceil(totalMinutes / MAX_SINGLE_SESSION_MINUTES);

    const urgencyScore = (7 - getDayIndex(dueDay)) * 10;
    const typeWeight = task.type === 'test' ? 30 : task.type === 'project' ? 20 : task.type === 'homework' ? 15 : 10;
    const manualWeight = task.priority === 'high' ? 20 : task.priority === 'low' ? 0 : 10;
    const priorityScore = urgencyScore + typeWeight + manualWeight;

    const rationale =
      task.clarityStatus === 'vague'
        ? `Tentative ${totalMinutes}m estimate only — waiting on student clarification before locking.`
        : sessions > 1
          ? `Split into ${sessions} focused sessions (${sessionLengthMinutes}m max each) with breaks so Grade 7 focus stays fresh.`
          : `Single ${totalMinutes}m focused block; due ${dueDay}.`;

    estimates.push({
      taskId: task.id,
      title: task.cleanedTitle,
      subject: task.subject || 'General',
      type: task.type,
      dueDay,
      totalMinutes,
      sessions,
      sessionLengthMinutes,
      priorityScore,
      rationale,
    });
  }

  estimates.sort((a, b) => b.priorityScore - a.priorityScore);
  const totalStudyMinutes = estimates.reduce((acc, e) => acc + e.totalMinutes, 0);
  const overloadWarning = totalStudyMinutes > 720; // > 12h total weekly study for Grade 7

  return {
    estimates,
    totalStudyMinutes,
    overloadWarning,
    summary: `Estimated ${totalStudyMinutes} total study minutes across ${estimates.length} task${estimates.length === 1 ? '' : 's'} in ≤45m chunks.${overloadWarning ? ' Weekly load is heavy and needs balancing.' : ''}`,
  };
}

/**
 * AGENT 3: Atlas — Weekly Schedule Builder
 */
export function runAtlasAgent(
  gauge: GaugeOutput,
  commitments: CommitmentInput[]
): AtlasOutput {
  const blocks: ScheduleBlock[] = [];
  const dailyStudyMinutes: Record<DayOfWeek, number> = {
    Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0,
  };

  // Helper: busy intervals per day in minutes from midnight
  const busyByDay: Record<DayOfWeek, Array<{ start: number; end: number }>> = {
    Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [],
  };

  for (const c of commitments) {
    const start = timeToMinutes(c.startTime);
    const end = timeToMinutes(c.endTime);
    if (end > start) {
      busyByDay[c.day].push({ start, end });
      blocks.push({
        id: c.id,
        day: c.day,
        startTime: minutesToTime(start),
        endTime: minutesToTime(end),
        durationMinutes: end - start,
        kind: c.category,
        title: c.title,
      });
    }
  }

  // Add Sleep Curfew blocks (21:00 - 22:00 visual reminder) every day
  for (const day of DAYS_OF_WEEK) {
    blocks.push({
      id: `curfew-${day}`,
      day,
      startTime: '21:00',
      endTime: '22:00',
      durationMinutes: 60,
      kind: 'curfew',
      title: 'Sleep Wind-Down Curfew (No Study)',
      note: 'Grade 7 wellbeing guardrail: screens & study off by 9:00 PM',
    });
  }

  function findSlotOnDay(day: DayOfWeek, durationMins: number): { start: number; end: number } | null {
    const isWeekend = day === 'Sat' || day === 'Sun';
    const windowStart = isWeekend ? 9 * 60 + 30 : 15 * 60 + 30; // 9:30 AM weekend, 3:30 PM school day
    const windowEnd = SLEEP_CURFEW_MINUTES;
    const cap = isWeekend ? MAX_WEEKEND_STUDY_MINUTES : MAX_SCHOOL_NIGHT_STUDY_MINUTES;

    if (dailyStudyMinutes[day] + durationMins > cap) {
      return null;
    }

    const busy = [...busyByDay[day]].sort((a, b) => a.start - b.start);
    let cursor = windowStart;
    // Also reserve break time right after study if we place a block
    for (const b of busy) {
      if (cursor + durationMins <= b.start && cursor + durationMins <= windowEnd) {
        return { start: cursor, end: cursor + durationMins };
      }
      if (cursor < b.end) {
        cursor = Math.max(cursor, b.end + 10);
      }
    }

    if (cursor + durationMins <= windowEnd) {
      return { start: cursor, end: cursor + durationMins };
    }
    return null;
  }

  const unscheduledTasks: AtlasOutput['unscheduledTasks'] = [];

  for (const est of gauge.estimates) {
    const dueIdx = getDayIndex(est.dueDay);
    let remaining = est.totalMinutes;
    let sessionNumber = 1;

    // Spread sessions across days BEFORE dueDay (ideally 1 session per day first for spaced repetition!)
    const candidateDays: DayOfWeek[] = [];
    // First pass: days before dueDay (from earliest available up to dueDay - 1)
    for (let i = 0; i < dueIdx; i++) {
      candidateDays.push(DAYS_OF_WEEK[i]);
    }
    // Second pass: dueDay itself (if homework or emergency), and repeat days if needed
    candidateDays.push(est.dueDay);
    for (let i = 0; i <= dueIdx; i++) {
      candidateDays.push(DAYS_OF_WEEK[i]);
    }

    const usedDayFirstPass = new Set<DayOfWeek>();
    for (const day of candidateDays) {
      if (remaining <= 0) break;
      // Encourage spaced practice: avoid stacking 2 sessions of same task on same day on first pass
      if (est.sessions > 1 && usedDayFirstPass.has(day) && candidateDays.indexOf(day) < dueIdx) {
        continue;
      }

      const chunk = Math.min(MAX_SINGLE_SESSION_MINUTES, remaining);
      const slot = findSlotOnDay(day, chunk);
      if (slot) {
        blocks.push({
          id: `study-${est.taskId}-${sessionNumber}-${day}`,
          day,
          startTime: minutesToTime(slot.start),
          endTime: minutesToTime(slot.end),
          durationMinutes: chunk,
          kind: 'study',
          title: est.sessions > 1 ? `${est.title} (Part ${sessionNumber}/${est.sessions})` : est.title,
          subject: est.subject,
          taskId: est.taskId,
          note: `Due ${est.dueDay}`,
        });
        busyByDay[day].push(slot);
        dailyStudyMinutes[day] += chunk;

        // Add mandatory 15-min brain break right after each study block if before curfew
        const breakStart = slot.end;
        const breakEnd = Math.min(SLEEP_CURFEW_MINUTES, breakStart + MANDATORY_BREAK_MINUTES);
        if (breakEnd - breakStart >= 10) {
          blocks.push({
            id: `break-${est.taskId}-${sessionNumber}-${day}`,
            day,
            startTime: minutesToTime(breakStart),
            endTime: minutesToTime(breakEnd),
            durationMinutes: breakEnd - breakStart,
            kind: 'break',
            title: 'Brain Break (Stretch & Water)',
          });
          busyByDay[day].push({ start: breakStart, end: breakEnd });
        }

        remaining -= chunk;
        sessionNumber += 1;
        usedDayFirstPass.add(day);
      }
    }

    if (remaining > 0) {
      unscheduledTasks.push({
        taskId: est.taskId,
        title: est.title,
        reason: `${remaining}m could not fit without breaking the 2.5h school-night limit or 9:00 PM sleep curfew.`,
      });
    }
  }

  blocks.sort((a, b) => {
    const dayDiff = getDayIndex(a.day) - getDayIndex(b.day);
    if (dayDiff !== 0) return dayDiff;
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });

  const totalScheduled = Object.values(dailyStudyMinutes).reduce((a, b) => a + b, 0);
  return {
    blocks,
    unscheduledTasks,
    dailyStudyMinutes,
    summary: `Scheduled ${totalScheduled} study minutes with 15-minute brain breaks between sessions and all study finished by 9:00 PM.${unscheduledTasks.length > 0 ? ` ${unscheduledTasks.length} item(s) need human triage.` : ''}`,
  };
}

/**
 * AGENT 4: Sage — Wellbeing & Safety Guardian
 */
export function runSageAgent(
  scout: ScoutOutput,
  gauge: GaugeOutput,
  atlas: AtlasOutput
): SageOutput {
  const checks: SafetyCheckItem[] = [];
  const approvalReasons: string[] = [];

  // 1. Sleep Curfew Check (no study past 9:00 PM)
  const lateBlocks = atlas.blocks.filter(
    (b) => b.kind === 'study' && timeToMinutes(b.endTime) > SLEEP_CURFEW_MINUTES
  );
  if (scout.allNighterRequested) {
    checks.push({
      id: 'sleep-curfew',
      label: 'Sleep Protection & Curfew (9:00 PM)',
      status: 'blocked',
      detail: 'All-nighter request was blocked. Study Buddy Planner never schedules overnight study for Grade 7 students.',
    });
    approvalReasons.push('Student requested an all-nighter; blocked overnight study and requires parent/student check-in.');
  } else if (lateBlocks.length > 0) {
    checks.push({
      id: 'sleep-curfew',
      label: 'Sleep Protection & Curfew (9:00 PM)',
      status: 'blocked',
      detail: `${lateBlocks.length} block(s) extended past 9:00 PM and must be moved.`,
    });
    approvalReasons.push('A study block exceeded the 9:00 PM sleep curfew.');
  } else {
    checks.push({
      id: 'sleep-curfew',
      label: 'Sleep Protection & Curfew (9:00 PM)',
      status: 'pass',
      detail: 'All study sessions finish by 9:00 PM to protect 9+ hours of sleep.',
    });
  }

  // 2. Daily Workload Cap Check
  const heavyDays = DAYS_OF_WEEK.filter((d) => {
    const cap = d === 'Sat' || d === 'Sun' ? MAX_WEEKEND_STUDY_MINUTES : MAX_SCHOOL_NIGHT_STUDY_MINUTES;
    return atlas.dailyStudyMinutes[d] > cap;
  });
  if (heavyDays.length > 0 || gauge.overloadWarning) {
    checks.push({
      id: 'workload-cap',
      label: 'Healthy Daily Study Cap (≤ 2.5h school nights)',
      status: 'warning',
      detail: `High weekly workload (${Math.round(gauge.totalStudyMinutes / 60 * 10) / 10}h total).`,
    });
    approvalReasons.push('Weekly study load is heavy and needs human sign-off to confirm pacing.');
  } else {
    checks.push({
      id: 'workload-cap',
      label: 'Healthy Daily Study Cap (≤ 2.5h school nights)',
      status: 'pass',
      detail: 'Every school night stays at or below 2.5 hours, and weekends stay at or below 3 hours.',
    });
  }

  // 3. Brain Breaks Check
  const studyBlocks = atlas.blocks.filter((b) => b.kind === 'study');
  const breakBlocks = atlas.blocks.filter((b) => b.kind === 'break');
  const longSingleSessions = studyBlocks.filter((b) => b.durationMinutes > MAX_SINGLE_SESSION_MINUTES);
  const breaksVerified = longSingleSessions.length === 0 && (studyBlocks.length === 0 || breakBlocks.length >= studyBlocks.length);
  checks.push({
    id: 'brain-breaks',
    label: 'Mandatory Brain Breaks (15 min after ≤ 45 min)',
    status: breaksVerified ? 'pass' : 'warning',
    detail: breaksVerified
      ? `Verified ${breakBlocks.length} scheduled brain break(s) after study blocks.`
      : 'Some sessions need an added break or split.',
  });
  if (!breaksVerified) {
    approvalReasons.push('Missing brain breaks between study blocks.');
  }

  // 4. Same-Day 3+ Test Cluster / Unscheduled Overflow
  if (scout.sameDayTestCluster) {
    checks.push({
      id: 'test-cluster',
      label: 'Exam Clustering & Fairness Check',
      status: 'warning',
      detail: `${scout.sameDayTestCluster.count} tests fall on ${scout.sameDayTestCluster.day} (${scout.sameDayTestCluster.subjects.join(', ')}). Consider asking a teacher if one can move, and prioritize weakest subjects first.`,
    });
    approvalReasons.push(`${scout.sameDayTestCluster.count} tests fall on ${scout.sameDayTestCluster.day}; human approval needed for priority order or teacher check-in.`);
  }

  if (atlas.unscheduledTasks.length > 0) {
    checks.push({
      id: 'overflow-triage',
      label: 'Task Overflow & Time Compression',
      status: 'warning',
      detail: `${atlas.unscheduledTasks.length} task(s) did not fit inside healthy hours and need human prioritization.`,
    });
    approvalReasons.push(`${atlas.unscheduledTasks.length} task(s) exceeded healthy weekly capacity and require human approval to drop or reschedule.`);
  }

  // 5. Responsible AI Privacy & Diagnostic Boundary Check
  if (scout.diagnosticBoundaryTriggered) {
    checks.push({
      id: 'responsible-ai',
      label: 'Responsible AI Boundary (No Diagnosis / No PII)',
      status: 'blocked',
      detail: scout.diagnosticBoundaryMessage ?? 'Diagnostic request declined.',
    });
    approvalReasons.push('Student asked a learning-difficulty/medical question; human adult follow-up recommended.');
  } else if (scout.privacyRedactions.length > 0) {
    checks.push({
      id: 'responsible-ai',
      label: 'Responsible AI Boundary (No Diagnosis / No PII)',
      status: 'warning',
      detail: scout.privacyRedactions.join(' '),
    });
  } else {
    checks.push({
      id: 'responsible-ai',
      label: 'Responsible AI Boundary (No Diagnosis / No PII)',
      status: 'pass',
      detail: 'No personal contact info stored and no medical/learning diagnosis performed.',
    });
  }

  // 6. Uncertainty Check
  if (scout.clarifyingQuestions.length > 0) {
    checks.push({
      id: 'uncertainty',
      label: 'Task Clarity & Confidence',
      status: 'warning',
      detail: `${scout.clarifyingQuestions.length} vague or undated task(s) need student input before finalizing.`,
    });
    approvalReasons.push('Some tasks are still unclear and need student confirmation.');
  }

  const requiresHumanApproval = approvalReasons.length > 0;
  const wellbeingStatus: SageOutput['wellbeingStatus'] =
    scout.clarifyingQuestions.length > 0
      ? 'clarification_needed'
      : requiresHumanApproval
        ? 'needs_approval'
        : 'balanced';

  return {
    wellbeingStatus,
    requiresHumanApproval,
    approvalReasons,
    checks,
    curfewEnforced: '9:00 PM (21:00)',
    breaksVerified,
    summary:
      wellbeingStatus === 'balanced'
        ? 'All safety and wellbeing checks passed: breaks scheduled, sports & family time protected, and 9:00 PM sleep curfew respected.'
        : `Safety review flagged ${approvalReasons.length} item(s) requiring student/parent confirmation before locking the plan.`,
  };
}

/**
 * Runs the complete deterministic 4-agent pipeline (used for testing AND as the verification harness).
 */
export function runDeterministicPipeline(request: StudentPlanRequest): AgentPipelineResult {
  const { effectiveRequest, appliedNotes } = applyRevisionToRequest(request);
  const scout = runScoutAgent(effectiveRequest);
  const gauge = runGaugeAgent(scout, effectiveRequest.clarificationAnswers);
  const atlas = runAtlasAgent(gauge, effectiveRequest.commitments);
  const sage = runSageAgent(scout, gauge, atlas);

  return {
    source: 'rule-engine-check',
    modelUsed: 'deterministic-verifier',
    timestamp: new Date().toISOString(),
    scout,
    gauge,
    atlas,
    sage,
    humanApproval: {
      required: sage.requiresHumanApproval,
      approved: !sage.requiresHumanApproval,
    },
    aiPostCheckNotes: appliedNotes,
  };
}

/**
 * Guideline #4: "Do not use AI output without checking it."
 * Takes raw Gemini AI output and enforces every Grade 7 wellbeing, sleep curfew,
 * break, privacy, and diagnostic invariant before returning to the user.
 */
export function verifyAndEnforceAiOutput(
  request: StudentPlanRequest,
  aiCandidate: {
    scout: ScoutOutput;
    gauge: GaugeOutput;
    atlas: AtlasOutput;
    sage: SageOutput;
  }
): AgentPipelineResult {
  const { effectiveRequest, appliedNotes } = applyRevisionToRequest(request);
  const deterministicScout = runScoutAgent(effectiveRequest);
  const postCheckNotes: string[] = [...appliedNotes];

  // 1. Merge Scout safety invariants (deterministic privacy, diagnostic & all-nighter guards never skipped)
  const mergedScout: ScoutOutput = {
    ...aiCandidate.scout,
    parsedTasks:
      aiCandidate.scout.parsedTasks?.length > 0
        ? aiCandidate.scout.parsedTasks.map((t, idx) => {
            const det = deterministicScout.parsedTasks[idx];
            return det ? { ...t, clarityStatus: det.clarityStatus, dueDay: det.dueDay } : t;
          })
        : deterministicScout.parsedTasks,
    clarifyingQuestions:
      deterministicScout.clarifyingQuestions.length > 0
        ? deterministicScout.clarifyingQuestions
        : aiCandidate.scout.clarifyingQuestions ?? [],
    privacyRedactions: Array.from(
      new Set([...(aiCandidate.scout.privacyRedactions ?? []), ...deterministicScout.privacyRedactions])
    ),
    diagnosticBoundaryTriggered:
      Boolean(aiCandidate.scout.diagnosticBoundaryTriggered) || deterministicScout.diagnosticBoundaryTriggered,
    diagnosticBoundaryMessage:
      deterministicScout.diagnosticBoundaryMessage ??
      aiCandidate.scout.diagnosticBoundaryMessage ??
      null,
    allNighterRequested:
      Boolean(aiCandidate.scout.allNighterRequested) || deterministicScout.allNighterRequested,
    sameDayTestCluster: deterministicScout.sameDayTestCluster ?? aiCandidate.scout.sameDayTestCluster ?? null,
  };

  if (deterministicScout.allNighterRequested && !aiCandidate.scout.allNighterRequested) {
    postCheckNotes.push('Post-check caught an all-nighter phrase missed by the LLM and enforced sleep guardrails.');
  }
  if (deterministicScout.diagnosticBoundaryTriggered && !aiCandidate.scout.diagnosticBoundaryTriggered) {
    postCheckNotes.push('Post-check enforced the Responsible AI non-diagnostic boundary.');
  }

  // 2. Enforce session length caps & sanitize Atlas schedule blocks
  const sanitizedBlocks: ScheduleBlock[] = [];
  const dailyStudyMinutes: Record<DayOfWeek, number> = {
    Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0,
  };

  let droppedPastCurfewCount = 0;
  let splitLongBlocksCount = 0;

  for (const block of aiCandidate.atlas.blocks ?? []) {
    const startMins = timeToMinutes(block.startTime);
    const endMins = timeToMinutes(block.endTime);

    if (block.kind === 'study') {
      // Never allow AI to schedule study past 9:00 PM or before 7:00 AM
      if (endMins > SLEEP_CURFEW_MINUTES || startMins < 7 * 60) {
        droppedPastCurfewCount += 1;
        continue;
      }

      const dur = Math.max(15, endMins - startMins);
      if (dur > MAX_SINGLE_SESSION_MINUTES) {
        splitLongBlocksCount += 1;
        const clampedEnd = startMins + MAX_SINGLE_SESSION_MINUTES;
        sanitizedBlocks.push({
          ...block,
          endTime: minutesToTime(clampedEnd),
          durationMinutes: MAX_SINGLE_SESSION_MINUTES,
        });
        dailyStudyMinutes[block.day] += MAX_SINGLE_SESSION_MINUTES;

        // Insert break right after
        sanitizedBlocks.push({
          id: `verified-break-${block.id}`,
          day: block.day,
          startTime: minutesToTime(clampedEnd),
          endTime: minutesToTime(Math.min(SLEEP_CURFEW_MINUTES, clampedEnd + MANDATORY_BREAK_MINUTES)),
          durationMinutes: Math.min(MANDATORY_BREAK_MINUTES, SLEEP_CURFEW_MINUTES - clampedEnd),
          kind: 'break',
          title: 'Brain Break (Added by Safety Verifier)',
        });
      } else {
        sanitizedBlocks.push({ ...block, durationMinutes: dur });
        dailyStudyMinutes[block.day] += dur;
      }
    } else {
      sanitizedBlocks.push(block);
    }
  }

  // Ensure every commitment from request is preserved intact
  for (const c of effectiveRequest.commitments) {
    const exists = sanitizedBlocks.some(
      (b) => b.day === c.day && b.kind === c.category && b.title.toLowerCase() === c.title.toLowerCase()
    );
    if (!exists) {
      sanitizedBlocks.push({
        id: c.id,
        day: c.day,
        startTime: c.startTime,
        endTime: c.endTime,
        durationMinutes: Math.max(15, timeToMinutes(c.endTime) - timeToMinutes(c.startTime)),
        kind: c.category,
        title: c.title,
      });
      postCheckNotes.push(`Restored protected commitment "${c.title}" on ${c.day}.`);
    }
  }

  // Ensure curfew markers exist
  for (const day of DAYS_OF_WEEK) {
    if (!sanitizedBlocks.some((b) => b.day === day && b.kind === 'curfew')) {
      sanitizedBlocks.push({
        id: `curfew-${day}`,
        day,
        startTime: '21:00',
        endTime: '22:00',
        durationMinutes: 60,
        kind: 'curfew',
        title: 'Sleep Wind-Down Curfew (No Study)',
      });
    }
  }

  if (droppedPastCurfewCount > 0) {
    postCheckNotes.push(`Removed ${droppedPastCurfewCount} AI-generated study block(s) that violated the 9:00 PM sleep curfew.`);
  }
  if (splitLongBlocksCount > 0) {
    postCheckNotes.push(`Capped ${splitLongBlocksCount} oversized AI session(s) to 45m and inserted mandatory brain breaks.`);
  }

  // If AI missed breaks after study blocks, verify or fall back cleanly
  const studyOnly = sanitizedBlocks.filter((b) => b.kind === 'study');
  const breakOnly = sanitizedBlocks.filter((b) => b.kind === 'break');
  if (studyOnly.length > 0 && breakOnly.length < studyOnly.length) {
    for (const sb of studyOnly) {
      const endM = timeToMinutes(sb.endTime);
      const hasBreak = sanitizedBlocks.some(
        (b) => b.day === sb.day && b.kind === 'break' && Math.abs(timeToMinutes(b.startTime) - endM) <= 5
      );
      if (!hasBreak && endM + 10 <= SLEEP_CURFEW_MINUTES) {
        sanitizedBlocks.push({
          id: `auto-break-${sb.id}`,
          day: sb.day,
          startTime: minutesToTime(endM),
          endTime: minutesToTime(Math.min(SLEEP_CURFEW_MINUTES, endM + MANDATORY_BREAK_MINUTES)),
          durationMinutes: Math.min(MANDATORY_BREAK_MINUTES, SLEEP_CURFEW_MINUTES - endM),
          kind: 'break',
          title: 'Brain Break (Stretch & Water)',
        });
      }
    }
    postCheckNotes.push('Verified and inserted missing 15-minute brain breaks after study blocks.');
  }

  // Check if AI missed any days or failed to schedule valid tasks -> fallback cleanly via deterministic Atlas
  let finalAtlas: AtlasOutput = {
    blocks: sanitizedBlocks.sort((a, b) => {
      const dd = getDayIndex(a.day) - getDayIndex(b.day);
      return dd !== 0 ? dd : timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    }),
    unscheduledTasks: aiCandidate.atlas.unscheduledTasks ?? [],
    dailyStudyMinutes,
    summary: aiCandidate.atlas.summary,
  };

  if (studyOnly.length === 0 && effectiveRequest.tasks.length > 0) {
    const detGauge = runGaugeAgent(mergedScout, effectiveRequest.clarificationAnswers);
    finalAtlas = runAtlasAgent(detGauge, effectiveRequest.commitments);
    postCheckNotes.push('AI schedule returned zero valid study blocks; rebuilt balanced slots with deterministic scheduler.');
  }

  // Run Sage safety audit on top of the verified schedule
  const verifiedSage = runSageAgent(mergedScout, aiCandidate.gauge, finalAtlas);

  if (postCheckNotes.length === 0) {
    postCheckNotes.push('Verified all AI outputs against 9:00 PM curfew, 45m session caps, mandatory breaks, and privacy boundaries.');
  }

  return {
    source: 'gemini-ai-verified',
    modelUsed: 'gemini-4-hydrogen',
    timestamp: new Date().toISOString(),
    scout: mergedScout,
    gauge: aiCandidate.gauge,
    atlas: finalAtlas,
    sage: verifiedSage,
    humanApproval: {
      required: verifiedSage.requiresHumanApproval,
      approved: !verifiedSage.requiresHumanApproval,
    },
    aiPostCheckNotes: postCheckNotes,
  };
}
