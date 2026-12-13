import React from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, BookOpen, Clock, Coffee, Home, Moon, Trophy } from 'lucide-react';
import {
  DAYS_OF_WEEK,
  MAX_SCHOOL_NIGHT_STUDY_MINUTES,
  MAX_WEEKEND_STUDY_MINUTES,
  formatTimeDisplay,
} from '../core/plannerRules.ts';
import type { AtlasOutput, DayOfWeek, ScheduleBlock } from '../core/types.ts';

interface WeeklyCalendarGridProps {
  atlas: AtlasOutput;
  isApproved: boolean;
}

const DAY_LABELS: Record<DayOfWeek, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

function blockStyle(kind: ScheduleBlock['kind']) {
  switch (kind) {
    case 'study':
      return {
        container: 'bg-blue-50/70 border-blue-200 text-slate-900',
        label: 'Study',
        labelClass: 'text-blue-800',
        icon: <BookOpen className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />,
      };
    case 'break':
      return {
        container: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
        label: 'Break',
        labelClass: 'text-emerald-800',
        icon: <Coffee className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />,
      };
    case 'sports':
      return {
        container: 'bg-slate-100 border-slate-300 text-slate-900',
        label: 'Sports',
        labelClass: 'text-slate-700',
        icon: <Trophy className="w-3.5 h-3.5 text-slate-700 shrink-0" aria-hidden="true" />,
      };
    case 'family':
    case 'blocked':
      return {
        container: 'bg-amber-50/80 border-amber-200 text-amber-950',
        label: kind === 'family' ? 'Family' : 'Blocked',
        labelClass: 'text-amber-800',
        icon: <Home className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />,
      };
    case 'curfew':
      return {
        container: 'bg-slate-50 border-slate-200 text-slate-600',
        label: 'Curfew',
        labelClass: 'text-slate-600',
        icon: <Moon className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />,
      };
  }
}

export const WeeklyCalendarGrid: React.FC<WeeklyCalendarGridProps> = ({ atlas, isApproved }) => {
  const totalStudyMins = Object.values(atlas.dailyStudyMinutes).reduce((a, b) => a + b, 0);
  const totalBreaks = atlas.blocks.filter((b) => b.kind === 'break').length;

  return (
    <section aria-label="Weekly Visual Study Plan" className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Weekly Study Plan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {totalStudyMins} min total study
            <span aria-hidden="true"> · </span>
            {totalBreaks} brain breaks
            <span aria-hidden="true"> · </span>
            9:00 PM curfew protected
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span
            className={`font-semibold ${
              isApproved ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {isApproved ? '● Approved Plan' : '▲ Pending Review'}
          </span>
        </div>
      </div>

      {/* Legend (unboxed clean inline items) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 pb-4 mb-4 border-b border-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
          Study Block (≤45m)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Coffee className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
          Brain Break (15m)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
          Sports Practice
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Home className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
          Family / Event
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Moon className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          9:00 PM Curfew
        </span>
      </div>

      {/* 7-Day Schedule Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
        {DAYS_OF_WEEK.map((day) => {
          const dayBlocks = atlas.blocks.filter((b) => b.day === day);
          const studyMins = atlas.dailyStudyMinutes[day];
          const cap = day === 'Sat' || day === 'Sun' ? MAX_WEEKEND_STUDY_MINUTES : MAX_SCHOOL_NIGHT_STUDY_MINUTES;
          const pct = Math.min(100, Math.round((studyMins / cap) * 100));

          return (
            <div
              key={day}
              data-testid={`day-column-${day}`}
              className="flex flex-col rounded-lg border border-slate-200 bg-slate-50/40 overflow-hidden"
            >
              {/* Day Header */}
              <div className="p-3 bg-white border-b border-slate-200">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-bold text-slate-900">
                    {day}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {studyMins}/{cap}m
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mb-2">{DAY_LABELS[day]}</div>
                {/* Daily Workload Progress Meter */}
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden" aria-label={`${day} study load ${studyMins} of ${cap} minutes`}>
                  <div
                    className={`h-full transition-all duration-300 ${
                      pct >= 95 ? 'bg-amber-600' : 'bg-blue-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* Chronological Blocks */}
              <div className="p-2 flex-1 flex flex-col gap-2">
                {dayBlocks.map((block, idx) => {
                  const style = blockStyle(block.kind);
                  return (
                    <motion.div
                      key={block.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.15) }}
                      className={`p-2.5 rounded-md border text-xs ${style.container}`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`inline-flex items-center gap-1 font-semibold ${style.labelClass}`}>
                          {style.icon}
                          {block.subject || style.label}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                          {block.durationMinutes}m
                        </span>
                      </div>
                      <div className="font-medium text-slate-900 leading-snug">
                        {block.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-500">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>
                          {formatTimeDisplay(block.startTime)}–{formatTimeDisplay(block.endTime)}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Overflow / Unscheduled Tasks */}
      {atlas.unscheduledTasks.length > 0 && (
        <div className="mt-4 p-4 rounded-lg border border-amber-300 bg-amber-50/70">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-amber-950 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            Tasks Held Out to Protect Sleep &amp; Daily Limits
          </div>
          <ul className="space-y-1.5 text-xs text-amber-900">
            {atlas.unscheduledTasks.map((u) => (
              <li key={u.taskId}>
                <span className="font-semibold">{u.title}:</span> {u.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
