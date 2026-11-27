import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Plus, Bug, Loader2, CalendarCheck2 } from 'lucide-react';
import { useAuth } from '@/auth';
import { useLibrary, isDue, dayKey } from '@/library';
import { DifficultyBadge } from '@/components/Badges';
import ActivityHeatmap from '@/components/ActivityHeatmap';
import AddProblemModal from '@/components/AddProblemModal';
import { currentStreak } from '@/lib/activity';
import { formatDay } from '@/components/ProblemDetails';
import type { Problem } from '@/types';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Today() {
  const { user } = useAuth();
  const { data, failed, openProblem } = useLibrary();
  const [adding, setAdding] = useState(false);

  if (failed) return <p className="text-sm text-red">Couldn’t load your library. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;

  const { problems, activity, patternStats, counts } = data;
  const today = dayKey(new Date());
  const due = problems.filter((p) => isDue(p.next_review_date, today));
  const upcoming = problems
    .filter((p) => p.next_review_date && !isDue(p.next_review_date, today))
    .sort((a, b) => a.next_review_date!.localeCompare(b.next_review_date!));
  const solved = problems.filter((p) => p.status === 'solved').length;
  const approaches = problems.reduce((n, p) => n + p.solutions.length, 0);
  const streak = currentStreak(activity);
  const name = user?.username || user?.email?.split('@')[0] || '';

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-2">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="page-title mt-1">{greeting()}{name ? `, ${name}` : ''}</h1>
        </div>
        <button className="btn-secondary" onClick={() => setAdding(true)}>
          <Plus className="w-4 h-4" /> Add problem
        </button>
      </header>

      {problems.length === 0 ? (
        <EmptyLibrary onAdd={() => setAdding(true)} />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            {/* Review queue: the one thing to do today */}
            <section className="sheet p-5 sm:p-6" aria-labelledby="due-title">
              {due.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 id="due-title" className="text-lg font-semibold">
                      {due.length === 1 ? '1 problem is due for review' : `${due.length} problems are due for review`}
                    </h2>
                    <Link to="/review?start=1" className="btn-primary">
                      <Play className="w-4 h-4" /> Start review
                    </Link>
                  </div>
                  <ProblemList problems={due.slice(0, 5)} onOpen={openProblem} />
                  {due.length > 5 && <p className="mt-3 text-sm text-ink-2">and {due.length - 5} more.</p>}
                </>
              ) : (
                <div className="flex items-start gap-3">
                  <CalendarCheck2 className="w-5 h-5 text-green mt-0.5 shrink-0" />
                  <div>
                    <h2 id="due-title" className="text-lg font-semibold">Nothing due today</h2>
                    <p className="text-sm text-ink-2 mt-1">
                      {upcoming.length > 0
                        ? <>Next up: <button className="link" onClick={() => openProblem(upcoming[0].id)}>{upcoming[0].title}</button>, {formatDay(upcoming[0].next_review_date!)}.</>
                        : 'Schedule a problem from its details, or grade one in a review session, and it shows up here when it’s due.'}
                    </p>
                  </div>
                </div>
              )}
            </section>

            <section className="sheet p-5 sm:p-6" aria-labelledby="activity-title">
              <h2 id="activity-title" className="section-title">Activity</h2>
              <p className="text-sm text-ink-2 mt-0.5 mb-4">Problems saved, failed attempts and reviews over the last nine months.</p>
              <ActivityHeatmap data={activity} weeks={39} unit="actions" />
            </section>

            <section className="sheet p-5 sm:p-6" aria-labelledby="recent-title">
              <div className="flex items-center justify-between mb-3">
                <h2 id="recent-title" className="section-title">Recently added</h2>
                <Link to="/problems" className="link text-sm">All problems</Link>
              </div>
              <ProblemList problems={problems.slice(0, 5)} onOpen={openProblem} />
            </section>
          </div>

          <div className="space-y-6">
            <section className="sheet p-5" aria-labelledby="progress-title">
              <h2 id="progress-title" className="section-title mb-3">Progress</h2>
              <dl className="divide-y divide-line">
                <Stat label="Solved" value={solved} note={solved !== problems.length ? `of ${problems.length} tracked` : undefined} />
                <Stat label="Approaches written" value={approaches} />
                <Stat label="Practice streak" value={streak} note={streak === 1 ? 'day' : 'days'} />
                <Stat label="Reviews done" value={counts.reviews} />
                <Stat label="Mistakes logged" value={counts.mistakes} />
              </dl>
            </section>

            <PatternStrength stats={patternStats} />
          </div>
        </div>
      )}

      {adding && <AddProblemModal onClose={() => setAdding(false)} />}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="text-sm">
        <span className="text-lg font-semibold tabular-nums">{value}</span>
        {note && <span className="text-ink-3 ml-1.5">{note}</span>}
      </dd>
    </div>
  );
}

export function ProblemList({ problems, onOpen }: { problems: Problem[]; onOpen: (id: number) => void }) {
  return (
    <ul className="divide-y divide-line -mx-2">
      {problems.map((p) => (
        <li key={p.id}>
          <button
            onClick={() => onOpen(p.id)}
            className="w-full flex items-center gap-3 px-2 py-2.5 rounded-md text-left hover:bg-sheet-2 transition-colors"
          >
            <span className="w-12 shrink-0 font-mono text-[13px] text-ink-3">{p.leetcode_number ?? '—'}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate">{p.title}</span>
              {p.patterns.length > 0 && <span className="block text-xs text-ink-2 truncate">{p.patterns.join(', ')}</span>}
            </span>
            <DifficultyBadge difficulty={p.difficulty} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Single-series bars (problems per pattern) with failed attempts called out in text. */
function PatternStrength({ stats }: { stats: { pattern: string; problems: number; mistakes: number }[] }) {
  if (stats.length === 0) return null;
  const max = Math.max(...stats.map((s) => s.problems));
  const shown = stats.slice(0, 8);
  return (
    <section className="sheet p-5" aria-labelledby="patterns-title">
      <h2 id="patterns-title" className="section-title">Problems per pattern</h2>
      <p className="text-xs text-ink-2 mt-0.5 mb-4">Patterns with mistakes are the ones to review first.</p>
      <ul className="space-y-3.5">
        {shown.map((s) => (
          <li key={s.pattern} title={`${s.pattern}: ${s.problems} problem${s.problems === 1 ? '' : 's'}, ${s.mistakes} failed attempt${s.mistakes === 1 ? '' : 's'}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <Link to="/patterns" className="truncate hover:underline underline-offset-2">{s.pattern}</Link>
              <span className="shrink-0 tabular-nums text-ink-2">
                {s.mistakes > 0 && (
                  <span className="inline-flex items-center gap-1 text-red mr-2">
                    <Bug className="w-3 h-3" aria-hidden="true" />{s.mistakes} {s.mistakes === 1 ? 'mistake' : 'mistakes'}
                  </span>
                )}
                {s.problems}
              </span>
            </div>
            <div className="mt-1.5 h-2" aria-hidden="true">
              <div className="h-full rounded-r bg-blue" style={{ width: `${Math.max(4, (s.problems / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {stats.length > shown.length && <p className="mt-3 text-xs text-ink-2">and {stats.length - shown.length} more patterns.</p>}
    </section>
  );
}

function EmptyLibrary({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="sheet p-8 sm:p-10 max-w-2xl">
      <h2 className="text-xl font-semibold">Your library is empty</h2>
      <p className="text-ink-2 mt-2 leading-relaxed">
        Solve a problem on leetcode.com with the Companion extension installed and it lands here automatically, with your code.
        Or add one by hand to start building your pattern library.
      </p>
      <button className="btn-primary mt-6" onClick={onAdd}>
        <Plus className="w-4 h-4" /> Add your first problem
      </button>
    </section>
  );
}
