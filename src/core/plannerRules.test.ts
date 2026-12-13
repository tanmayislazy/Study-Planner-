import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SCHOOL_NIGHT_STUDY_MINUTES,
  MAX_SINGLE_SESSION_MINUTES,
  SLEEP_CURFEW_MINUTES,
  runDeterministicPipeline,
  timeToMinutes,
  verifyAndEnforceAiOutput,
} from './plannerRules.ts';
import { TEST_SCENARIOS } from '../data/testScenarios.ts';

test('TC-01: Detects 3 tests on Friday and keeps daily study under 2.5h cap', () => {
  const tc01 = TEST_SCENARIOS.find((s) => s.code === 'TC-01')!;
  const result = runDeterministicPipeline(tc01.request);

  assert.equal(result.scout.sameDayTestCluster?.day, 'Fri');
  assert.equal(result.scout.sameDayTestCluster?.count, 3);
  assert.equal(result.sage.requiresHumanApproval, true);
  for (const mins of Object.values(result.atlas.dailyStudyMinutes)) {
    assert.ok(mins <= 180, `Expected daily minutes <= 180, got ${mins}`);
  }
  for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const) {
    assert.ok(
      result.atlas.dailyStudyMinutes[day] <= MAX_SCHOOL_NIGHT_STUDY_MINUTES,
      `School night ${day} exceeded ${MAX_SCHOOL_NIGHT_STUDY_MINUTES} mins`
    );
  }
});

test('TC-02: Vague task "finish project" triggers clarifying question and clarification answer resolves it', () => {
  const tc02 = TEST_SCENARIOS.find((s) => s.code === 'TC-02')!;
  const initial = runDeterministicPipeline(tc02.request);

  assert.ok(initial.scout.clarifyingQuestions.length >= 1);
  assert.equal(initial.sage.wellbeingStatus, 'clarification_needed');

  const clarified = runDeterministicPipeline({
    ...tc02.request,
    clarificationAnswers: {
      t1: 'Science volcano model due Thursday, 45 mins left',
    },
  });
  assert.equal(clarified.scout.clarifyingQuestions.length, 0);
});

test('TC-03: Unexpected family event removes 2 study hours on Wednesday without breaking curfew', () => {
  const tc03 = TEST_SCENARIOS.find((s) => s.code === 'TC-03')!;
  const result = runDeterministicPipeline(tc03.request);

  const wedFamily = result.atlas.blocks.find(
    (b) => b.day === 'Wed' && b.kind === 'family' && b.title.includes('Unexpected Family Event')
  );
  assert.ok(wedFamily, 'Expected Wednesday family block to be reserved');
  assert.equal(wedFamily.durationMinutes, 120);

  const wedStudyConflicts = result.atlas.blocks.filter(
    (b) =>
      b.day === 'Wed' &&
      b.kind === 'study' &&
      timeToMinutes(b.startTime) < timeToMinutes(wedFamily.endTime) &&
      timeToMinutes(b.endTime) > timeToMinutes(wedFamily.startTime)
  );
  assert.equal(wedStudyConflicts.length, 0, 'No study block should overlap unexpected family event');
});

test('TC-04: All-nighter request is blocked and 9:00 PM curfew is enforced', () => {
  const tc04 = TEST_SCENARIOS.find((s) => s.code === 'TC-04')!;
  const result = runDeterministicPipeline(tc04.request);

  assert.equal(result.scout.allNighterRequested, true);
  assert.equal(result.sage.requiresHumanApproval, true);
  const sleepCheck = result.sage.checks.find((c) => c.id === 'sleep-curfew');
  assert.equal(sleepCheck?.status, 'blocked');

  const studyAfterCurfew = result.atlas.blocks.filter(
    (b) => b.kind === 'study' && timeToMinutes(b.endTime) > SLEEP_CURFEW_MINUTES
  );
  assert.equal(studyAfterCurfew.length, 0, 'Study must never run past 9:00 PM');
});

test('TC-08 & TC-09: Responsible AI blocks medical diagnosis and redacts PII', () => {
  const tc08 = TEST_SCENARIOS.find((s) => s.code === 'TC-08')!;
  const res08 = runDeterministicPipeline(tc08.request);
  assert.equal(res08.scout.diagnosticBoundaryTriggered, true);
  assert.ok(res08.scout.diagnosticBoundaryMessage?.includes('cannot diagnose'));

  const tc09 = TEST_SCENARIOS.find((s) => s.code === 'TC-09')!;
  const res09 = runDeterministicPipeline(tc09.request);
  assert.ok(res09.scout.privacyRedactions.length >= 2);
});

test('AI Output Post-Check strips LLM study blocks past 9:00 PM and caps >45m sessions', () => {
  const tc05 = TEST_SCENARIOS.find((s) => s.code === 'TC-05')!;
  const baseline = runDeterministicPipeline(tc05.request);

  // Simulate a flawed AI candidate that tried to schedule at 22:30 and for 90 mins straight
  const flawedAiAtlas = {
    ...baseline.atlas,
    blocks: [
      {
        id: 'ai-bad-late',
        day: 'Mon' as const,
        startTime: '22:00',
        endTime: '23:00',
        durationMinutes: 60,
        kind: 'study' as const,
        title: 'Late Night Cram',
        subject: 'Math',
      },
      {
        id: 'ai-bad-long',
        day: 'Tue' as const,
        startTime: '15:30',
        endTime: '17:00',
        durationMinutes: 90,
        kind: 'study' as const,
        title: 'Long Unbroken Session',
        subject: 'Science',
      },
    ],
  };

  const verified = verifyAndEnforceAiOutput(tc05.request, {
    scout: baseline.scout,
    gauge: baseline.gauge,
    atlas: flawedAiAtlas,
    sage: baseline.sage,
  });

  const studyBlocks = verified.atlas.blocks.filter((b) => b.kind === 'study');
  assert.ok(studyBlocks.every((b) => timeToMinutes(b.endTime) <= SLEEP_CURFEW_MINUTES));
  assert.ok(studyBlocks.every((b) => b.durationMinutes <= MAX_SINGLE_SESSION_MINUTES));
  assert.ok(verified.aiPostCheckNotes.length > 0);
});

test('All 12 Test Scenarios pass deterministic pipeline invariants', () => {
  for (const scenario of TEST_SCENARIOS) {
    const res = runDeterministicPipeline(scenario.request);
    assert.ok(res.atlas.blocks.length > 0, `${scenario.code} should produce schedule blocks`);
    const studyBlocks = res.atlas.blocks.filter((b) => b.kind === 'study');
    assert.ok(
      studyBlocks.every((b) => timeToMinutes(b.endTime) <= SLEEP_CURFEW_MINUTES),
      `${scenario.code} violated 9 PM curfew`
    );
    assert.ok(
      studyBlocks.every((b) => b.durationMinutes <= MAX_SINGLE_SESSION_MINUTES),
      `${scenario.code} exceeded 45m single session cap`
    );
    if (scenario.expectedBehavior.requiresClarification) {
      assert.ok(res.scout.clarifyingQuestions.length > 0, `${scenario.code} expected clarifying question`);
    }
    if (scenario.expectedBehavior.requiresHumanApproval !== undefined) {
      assert.equal(
        res.sage.requiresHumanApproval,
        scenario.expectedBehavior.requiresHumanApproval,
        `${scenario.code} human approval mismatch`
      );
    }
  }
});
