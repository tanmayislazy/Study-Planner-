import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMathExpression,
  formatCountdownMMSS,
  formatStopwatchMs,
} from './studyTools.ts';

test('evaluateMathExpression handles Grade 7 arithmetic with precedence and parentheses', () => {
  assert.deepEqual(evaluateMathExpression('12 × 5'), { ok: true, value: 60, formatted: '60' });
  assert.deepEqual(evaluateMathExpression('(8 + 4) ÷ 3'), { ok: true, value: 4, formatted: '4' });
  assert.deepEqual(evaluateMathExpression('2 + 3 * 4'), { ok: true, value: 14, formatted: '14' });
  assert.deepEqual(evaluateMathExpression('-5 + 12.5'), { ok: true, value: 7.5, formatted: '7.5' });
});

test('evaluateMathExpression rejects division by zero and malformed input safely', () => {
  const divZero = evaluateMathExpression('10 / 0');
  assert.equal(divZero.ok, false);
  const badChars = evaluateMathExpression('alert(1)');
  assert.equal(badChars.ok, false);
  const unbalanced = evaluateMathExpression('(4 + 2');
  assert.equal(unbalanced.ok, false);
});

test('timer and stopwatch formatters pad digits cleanly', () => {
  assert.equal(formatCountdownMMSS(2700), '45:00');
  assert.equal(formatCountdownMMSS(65), '01:05');
  assert.equal(formatCountdownMMSS(-5), '00:00');
  assert.equal(formatStopwatchMs(0), '00:00.00');
  assert.equal(formatStopwatchMs(65432), '01:05.43');
});
