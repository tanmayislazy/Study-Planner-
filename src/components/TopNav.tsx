import React from 'react';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type AppView = 'planner' | 'architecture' | 'tests' | 'safety';

interface TopNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onNewPlan: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'planner', label: 'Planner' },
  { id: 'architecture', label: 'Agent Map' },
  { id: 'tests', label: 'Test Lab' },
  { id: 'safety', label: 'Safety' },
];

export const TopNav: React.FC<TopNavProps> = ({ activeView, onNavigate, onNewPlan }) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark + App Icon */}
        <a
          href="#planner"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('planner');
          }}
          className="inline-flex items-center gap-2 font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          <img
            src="/pwa-192x192.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg shrink-0"
          />
          <span>Study Buddy Planner</span>
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'text-blue-700 border-blue-700'
                    : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install App & Primary Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onNewPlan}
            className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            New Plan
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav aria-label="Mobile navigation" className="flex md:hidden items-center gap-4 px-4 pb-2.5 overflow-x-auto border-t border-slate-100">
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`pt-2 pb-1 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive ? 'text-blue-700 border-blue-700' : 'text-slate-600 border-transparent'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
