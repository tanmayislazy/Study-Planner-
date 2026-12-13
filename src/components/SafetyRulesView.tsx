import React from 'react';
import { CheckCircle2, Lock, ShieldAlert, UserCheck } from 'lucide-react';

export const SafetyRulesView: React.FC = () => {
  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-6 space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Responsible AI, Safety &amp; Limitations
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          How Study Buddy Planner protects Grade 7 student sleep, privacy, fairness, and wellbeing—and where human judgment stays in charge.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <ShieldAlert className="w-4 h-4 text-red-700" aria-hidden="true" />
            Non-Diagnostic &amp; Medical Boundary
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            The system never diagnoses ADHD, dyslexia, anxiety, or any learning difficulty, and never recommends medication or clinical treatments. If a student asks a diagnostic question, Scout triggers a boundary notice and directs them to a parent, guardian, or school counselor.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Lock className="w-4 h-4 text-blue-700" aria-hidden="true" />
            Privacy &amp; Minimal Data Collection
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Students never enter full names, addresses, phone numbers, or grades. Scout automatically scrubs email addresses, phone numbers, and street addresses before prompts reach the Gemini API or appear in summaries.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            Verified Sleep &amp; Break Rules
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Generative AI output is never used unchecked. A deterministic server verifier inspects every schedule block to enforce a strict 9:00 PM curfew, ≤45-minute study chunks, 15-minute brain breaks, and ≤2.5h school-night limits.
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <UserCheck className="w-4 h-4 text-amber-700" aria-hidden="true" />
            Human Approval Gate
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Whenever 3+ tests land on the same day, an all-nighter is requested, tasks overflow healthy hours, or tasks remain unclear, Sage blocks auto-approval until a student, parent, or teacher explicitly reviews and approves the trade-off.
          </p>
        </section>
      </div>

      {/* Limitations Section for 3-5 Min Presentation */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
          System Limitations (Presentation Reference)
        </h2>
        <ul className="space-y-2.5 text-sm text-slate-700 list-disc pl-5">
          <li>
            <span className="font-semibold text-slate-900">Self-reported effort depends on honesty:</span> If a student forgets an assignment or enters an unrealistically small estimate, Gauge can only suggest standard Grade 7 averages unless clarified.
          </li>
          <li>
            <span className="font-semibold text-slate-900">No live school portal sync:</span> The prototype uses student-entered tasks and fictional schedules rather than pulling directly from Google Classroom or school SIS accounts.
          </li>
          <li>
            <span className="font-semibold text-slate-900">AI cannot override teacher deadlines:</span> When three tests fall on Friday, Atlas spreads review earlier in the week, but a student or parent must actually ask a teacher if a test needs rescheduling.
          </li>
        </ul>
      </section>
    </div>
  );
};
