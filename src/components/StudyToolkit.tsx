import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calculator, Coffee, Flag, Pause, Play, RotateCcw, Timer, Watch } from 'lucide-react';
import {
  evaluateMathExpression,
  formatCountdownMMSS,
  formatStopwatchMs,
} from '../core/studyTools.ts';

type ToolTab = 'timer' | 'stopwatch' | 'calculator';

const TIMER_PRESETS = [
  { id: 'focus-25', label: '25m Focus', seconds: 25 * 60, isBreak: false },
  { id: 'focus-45', label: '45m Max', seconds: 45 * 60, isBreak: false },
  { id: 'break-15', label: '15m Break', seconds: 15 * 60, isBreak: true },
];

const CALC_KEYS = [
  'C', '(', ')', '÷',
  '7', '8', '9', '×',
  '4', '5', '6', '-',
  '1', '2', '3', '+',
  '0', '.', '←', '=',
];

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch {
    // Audio optional
  }
}

export const StudyToolkit: React.FC = () => {
  const [activeTool, setActiveTool] = useState<ToolTab>('timer');

  // --- FOCUS TIMER STATE ---
  const [selectedPresetId, setSelectedPresetId] = useState('focus-25');
  const [timerDuration, setTimerDuration] = useState(25 * 60);
  const [timerRemaining, setTimerRemaining] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerCompletedNotice, setTimerCompletedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleChime();
          const preset = TIMER_PRESETS.find((p) => p.id === selectedPresetId);
          setTimerCompletedNotice(
            preset?.isBreak
              ? 'Brain break finished! Ready for your next study block.'
              : 'Focus session complete! Take a 15-minute brain break.'
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, selectedPresetId]);

  const handleSelectPreset = (preset: (typeof TIMER_PRESETS)[number]) => {
    setTimerRunning(false);
    setTimerCompletedNotice(null);
    setSelectedPresetId(preset.id);
    setTimerDuration(preset.seconds);
    setTimerRemaining(preset.seconds);
  };

  // --- STOPWATCH STATE ---
  const [swElapsed, setSwElapsed] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [swLaps, setSwLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsed;
    const id = window.setInterval(() => {
      setSwElapsed(performance.now() - swStartRef.current);
    }, 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const handleSwLap = () => {
    setSwLaps((prev) => [swElapsed, ...prev].slice(0, 6));
  };

  const handleSwReset = () => {
    setSwRunning(false);
    setSwElapsed(0);
    setSwLaps([]);
  };

  // --- CALCULATOR STATE ---
  const [calcExpr, setCalcExpr] = useState('');
  const [calcOutput, setCalcOutput] = useState('0');
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcHistory, setCalcHistory] = useState<Array<{ expr: string; result: string }>>([]);

  const handleCalcKey = (key: string) => {
    setCalcError(null);
    if (key === 'C') {
      setCalcExpr('');
      setCalcOutput('0');
      return;
    }
    if (key === '←') {
      setCalcExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '=') {
      const evaluated = evaluateMathExpression(calcExpr || calcOutput);
      if (evaluated.ok) {
        setCalcOutput(evaluated.formatted);
        setCalcHistory((prev) => [{ expr: calcExpr || calcOutput, result: evaluated.formatted }, ...prev].slice(0, 4));
        setCalcExpr(evaluated.formatted);
      } else {
        setCalcError(evaluated.error);
      }
      return;
    }
    setCalcExpr((prev) => prev + key);
  };

  const progressRatio = timerDuration > 0 ? timerRemaining / timerDuration : 0;
  const ringRadius = 50;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  return (
    <section aria-label="Interactive Study Toolkit" className="bg-white border border-slate-200 rounded-xl p-4">
      {/* Segmented Tool Switcher */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="font-display text-sm font-bold text-slate-900">Study Tools</h2>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'timer', label: 'Timer', icon: <Timer className="w-3.5 h-3.5" aria-hidden="true" /> },
              { id: 'stopwatch', label: 'Stopwatch', icon: <Watch className="w-3.5 h-3.5" aria-hidden="true" /> },
              { id: 'calculator', label: 'Calculator', icon: <Calculator className="w-3.5 h-3.5" aria-hidden="true" /> },
            ] as const
          ).map((tab) => {
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTool === 'timer' && (
          <motion.div
            key="timer"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            <div className="flex items-center justify-center gap-1.5">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    selectedPresetId === preset.id
                      ? 'bg-blue-50 border-blue-300 text-blue-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r={ringRadius} fill="none" stroke="#E2E8F0" strokeWidth="8" />
                  <circle
                    cx="60"
                    cy="60"
                    r={ringRadius}
                    fill="none"
                    stroke={selectedPresetId === 'break-15' ? '#059669' : '#1D4ED8'}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 0.35s ease' }}
                  />
                </svg>
                <div
                  data-testid="timer-display"
                  className="absolute font-mono text-2xl font-semibold tabular-nums text-slate-900"
                >
                  {formatCountdownMMSS(timerRemaining)}
                </div>
              </div>

              {timerCompletedNotice && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                  <Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {timerCompletedNotice}
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setTimerCompletedNotice(null);
                    setTimerRunning((r) => !r);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  {timerRunning ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                  {timerRunning ? 'Pause' : 'Start Timer'}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerCompletedNotice(null);
                    setTimerRemaining(timerDuration);
                  }}
                  aria-label="Reset timer"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}

        {activeTool === 'stopwatch' && (
          <motion.div
            key="stopwatch"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            <div className="py-4 text-center rounded-lg bg-slate-50 border border-slate-200">
              <div
                data-testid="stopwatch-display"
                className="font-mono text-3xl font-semibold tabular-nums text-slate-900"
              >
                {formatStopwatchMs(swElapsed)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Time a reading passage or math problem set
              </div>
            </div>

            <div className="flex items-center justify-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setSwRunning((r) => !r)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                {swRunning ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
                {swRunning ? 'Stop' : 'Start Stopwatch'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={!swRunning && swElapsed === 0}
                onClick={handleSwLap}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                Lap
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleSwReset}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </motion.button>
            </div>

            {swLaps.length > 0 && (
              <ul className="divide-y divide-slate-100 border-t border-slate-200 pt-2 text-xs font-mono tabular-nums">
                {swLaps.map((lap, idx) => (
                  <li key={idx} className="py-1 flex items-center justify-between text-slate-600">
                    <span>Lap {swLaps.length - idx}</span>
                    <span className="font-semibold text-slate-900">{formatStopwatchMs(lap)}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}

        {activeTool === 'calculator' && (
          <motion.div
            key="calculator"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-right">
              <div className="font-mono text-xs text-slate-500 min-h-[16px] truncate">
                {calcExpr || ' '}
              </div>
              <div
                data-testid="calculator-output"
                className="font-mono text-2xl font-semibold tabular-nums text-slate-900 truncate"
              >
                {calcError ? calcError : calcOutput}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {CALC_KEYS.map((key) => {
                const isEquals = key === '=';
                const isOp = ['÷', '×', '-', '+', 'C', '(', ')', '←'].includes(key);
                return (
                  <motion.button
                    key={key}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleCalcKey(key)}
                    aria-label={
                      key === '←'
                        ? 'Backspace'
                        : key === 'C'
                          ? 'Clear calculator'
                          : key === '='
                            ? 'Equals'
                            : key
                    }
                    className={`py-2.5 text-sm font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                      isEquals
                        ? 'bg-blue-700 hover:bg-blue-800 text-white'
                        : isOp
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          : 'bg-white border border-slate-200 hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    {key}
                  </motion.button>
                );
              })}
            </div>

            {calcHistory.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px] font-mono tabular-nums text-slate-500">
                {calcHistory.map((item, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="truncate">{item.expr}</span>
                    <span className="font-semibold text-slate-800">= {item.result}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
