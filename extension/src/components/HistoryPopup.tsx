import React, { useEffect, useState } from 'react';
import { X, ExternalLink, RotateCcw } from 'lucide-react';

export interface ProblemHistory {
  id: number;
  title: string;
  status: string;
  next_review_date: string | null; // YYYY-MM-DD
  solved_at: string;
  mistakes: number;
  solutions: { pattern_names: string[]; approach_notes: string | null; time_complexity: string | null; space_complexity: string | null }[];
}

const APP = new URL(import.meta.env.VITE_LOGIN_URL || 'http://localhost:3000/login').origin;

const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "3 weeks ago", "yesterday", "today" */
export function ago(iso: string, now = Date.now()) {
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (days < 1) return 'today';
  if (days < 7) return rtf.format(-days, 'day');
  if (days < 30) return rtf.format(-Math.floor(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.floor(days / 30), 'month');
  return rtf.format(-Math.floor(days / 365), 'year');
}

const label = (names: string[]) => names.join(' + ') || 'an approach';

/** Shown when you open a LeetCode problem that's already in your library. Same toast → card flow as FailedPopup. */
const HistoryPopup: React.FC<{ problem: ProblemHistory; onClose: () => void }> = ({ problem, onClose }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const due = !!problem.next_review_date && problem.next_review_date <= localDay();
  const patterns = problem.solutions.map((s) => label(s.pattern_names)).join(', ');
  const summary = `Solved ${ago(problem.solved_at)}${patterns ? ` with ${patterns}` : ''}`;

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(onClose, 300); // exit animation
  };

  // Like the failed-submission toast: goes away by itself unless opened
  useEffect(() => {
    if (isExpanded) return;
    const timer = setTimeout(handleClose, 10000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpanded]);

  if (!isExpanded) {
    return (
      <div className={`fixed top-24 right-6 z-50 transition-all duration-300 pointer-events-auto ${isClosing ? 'opacity-0 translate-x-8' : 'opacity-100 translate-x-0'}`}>
        <div
          className={`${due ? 'bg-amber-50 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/80 dark:border-amber-900/50' : 'bg-blue-50 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/80 dark:border-blue-900/50'} rounded-xl shadow-2xl border p-4 flex items-center gap-4 cursor-pointer hover:shadow-xl transition-all group max-w-sm`}
          onClick={() => setIsExpanded(true)}
          role="button"
          aria-label="Show your history with this problem"
        >
          <div className={`w-3 h-3 shrink-0 rounded-full ${due ? 'bg-amber-500' : 'bg-blue-500'}`}></div>
          <div className="min-w-0">
            <p className={`text-sm font-bold ${due ? 'text-amber-900' : 'text-blue-900'} dark:text-white`}>
              {due ? 'Review due: you’ve solved this' : 'You’ve solved this'}
            </p>
            <p className={`text-xs truncate ${due ? 'text-amber-700 dark:text-amber-300/80' : 'text-blue-700 dark:text-blue-300/80'}`}>{summary}</p>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); handleClose(); }}
            className={`ml-2 p-1.5 rounded-full transition-colors ${due ? 'text-amber-500 hover:text-amber-800 hover:bg-amber-200' : 'text-blue-400 hover:text-blue-700 hover:bg-blue-200'}`}
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-50 pointer-events-auto transition-opacity duration-300 ${isClosing ? 'opacity-0' : 'opacity-100'}`}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-md max-h-[80vh] overflow-y-auto border border-gray-100 dark:border-gray-800 p-5">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${due ? 'bg-amber-500' : 'bg-blue-500'}`}></span>
              {problem.title}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {summary}
              {problem.mistakes > 0 && `, after ${problem.mistakes} failed ${problem.mistakes === 1 ? 'attempt' : 'attempts'}`}
            </p>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <p className={`text-xs font-medium mb-4 ${due ? 'text-amber-700 dark:text-amber-300' : 'text-gray-500 dark:text-gray-400'}`}>
          {due
            ? 'Review due: try it again from scratch before looking at your notes.'
            : problem.next_review_date
              ? `Next review: ${new Date(`${problem.next_review_date}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })}`
              : 'Not scheduled for review.'}
        </p>

        <div className="space-y-3 mb-4">
          {problem.solutions.length === 0 && <p className="text-sm text-gray-500">No approach saved yet.</p>}
          {problem.solutions.map((s, i) => (
            <div key={i} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-gray-900 dark:text-white mr-auto">{label(s.pattern_names)}</p>
                {s.time_complexity && <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">Time {s.time_complexity}</span>}
                {s.space_complexity && <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">Space {s.space_complexity}</span>}
              </div>
              {s.approach_notes
                ? <p className="mt-2 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{s.approach_notes}</p>
                : <p className="mt-2 text-xs text-gray-400">No notes.</p>}
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <a
            href={`${APP}/?open=${problem.id}`}
            target="_blank"
            rel="noreferrer"
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-700 dark:text-gray-200 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 rounded-lg transition-colors flex items-center justify-center gap-1"
          >
            Open in Companion <ExternalLink size={13} />
          </a>
          {due && (
            <a
              href={`${APP}/review?start=1`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 px-3 py-2 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors flex items-center justify-center gap-1"
            >
              <RotateCcw size={13} /> Start review
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export default HistoryPopup;
