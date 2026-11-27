import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Play, Loader2, ExternalLink, Check, CalendarCheck2 } from 'lucide-react';
import { useLibrary, isDue, dayKey } from '@/library';
import { DifficultyBadge } from '@/components/Badges';
import CodeBlock from '@/components/CodeBlock';
import { formatDay } from '@/components/ProblemDetails';
import { nextReview, GRADES, type Grade } from '../../server/lib/srs';
import { hasOpenLayer } from '@/lib/layers';
import { solutionLabel } from '@/types';

interface QueueItem {
  problem_id: number;
  title: string;
  leetcode_number: number | null;
  leetcode_url: string | null;
  difficulty: string;
  next_review_date: string;
  review_reps: number;
  review_interval: number;
  review_ease: number;
  solutions: { pattern_names: string[]; approach_notes: string | null; code_snippet: string | null; language: string | null }[];
}

const GRADE_UI: Record<Grade, { label: string; hint: string; className: string }> = {
  again: { label: 'Again', hint: 'Forgot it', className: 'border-red/40 text-red hover:bg-red/10' },
  hard: { label: 'Hard', hint: 'Struggled', className: 'border-amber/40 text-amber hover:bg-amber/10' },
  good: { label: 'Good', hint: 'Got it', className: 'border-blue/40 text-blue hover:bg-blue/10' },
  easy: { label: 'Easy', hint: 'Instant', className: 'border-green/40 text-green hover:bg-green/10' },
};

const days = (n: number) => (n === 1 ? '1 day' : n < 30 ? `${n} days` : n < 365 ? `${Math.round(n / 30)} mo` : `${(n / 365).toFixed(1)} yr`);

export default function Review() {
  const { data, reload, openProblem } = useLibrary();
  const [params, setParams] = useSearchParams();
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/review/queue');
      if (!res.ok) throw new Error();
      setQueue((await res.json()).queue);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const today = dayKey(new Date());
  const due = (queue ?? []).filter((q) => isDue(q.next_review_date, today));
  const upcoming = (queue ?? []).filter((q) => !isDue(q.next_review_date, today));
  const inSession = params.get('start') === '1' && due.length > 0;

  // Drill: every problem solved with one pattern, due or not (grades still reschedule them)
  const drillPattern = params.get('pattern');
  const drill = useMemo<QueueItem[]>(() => (data?.problems ?? [])
    .filter((p) => drillPattern && p.patterns.includes(drillPattern))
    .map((p) => ({
      problem_id: p.id, title: p.title, leetcode_number: p.leetcode_number, leetcode_url: p.leetcode_url, difficulty: p.difficulty,
      next_review_date: p.next_review_date ?? '', review_reps: p.review_reps, review_interval: p.review_interval, review_ease: p.review_ease,
      solutions: p.solutions.map((a) => ({ pattern_names: a.pattern_names, approach_notes: a.approach_notes, code_snippet: a.code_snippet, language: a.language ?? null })),
    })), [data, drillPattern]);

  if (failed) return <p className="text-sm text-red">Couldn’t load your reviews. Refresh the page to try again.</p>;
  if (!queue) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;

  if (drill.length > 0 || inSession) {
    return (
      <Session
        title={drill.length > 0 ? `Practicing ${drillPattern}` : undefined}
        items={drill.length > 0 ? drill : due}
        onExit={() => {
          setParams({});
          load();
          reload();
        }}
      />
    );
  }

  return (
    <div className="space-y-8 max-w-3xl">
      <header>
        <h1 className="page-title">Review</h1>
        <p className="text-sm text-ink-2 mt-1 max-w-xl">
          Recall each approach before you look at it, then grade yourself. Problems you find hard come back sooner; easy ones fade out to weeks and months.
        </p>
      </header>

      <section className="sheet p-5 sm:p-6">
        {due.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{due.length === 1 ? '1 problem due' : `${due.length} problems due`}</h2>
              <p className="text-sm text-ink-2">About {Math.max(1, Math.round(due.length * 2))} minutes.</p>
            </div>
            <button className="btn-primary" onClick={() => setParams({ start: '1' })}>
              <Play className="w-4 h-4" /> Start review
            </button>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <CalendarCheck2 className="w-5 h-5 text-green mt-0.5 shrink-0" />
            <div>
              <h2 className="text-lg font-semibold">You’re all caught up</h2>
              <p className="text-sm text-ink-2 mt-1">
                {upcoming.length ? `The next review is ${formatDay(upcoming[0].next_review_date)}.` : 'Open any problem and set a review date to add it here.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {upcoming.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Coming up</h2>
          <ul className="sheet divide-y divide-line">
            {upcoming.map((q) => (
              <li key={q.problem_id}>
                <button className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-sheet-2 transition-colors" onClick={() => openProblem(q.problem_id)}>
                  <span className="w-28 shrink-0 text-sm text-ink-2">{formatDay(q.next_review_date)}</span>
                  <span className="flex-1 min-w-0 truncate text-sm font-medium">{q.title}</span>
                  <DifficultyBadge difficulty={q.difficulty} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Session({ items, onExit, title }: { items: QueueItem[]; onExit: () => void; title?: string }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<{ title: string; grade: Grade; interval: number }[]>([]);
  const item = items[index];
  const done = index >= items.length;

  const grade = useCallback(async (g: Grade) => {
    if (!item || saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/problems/${item.problem_id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grade: g, today: dayKey(new Date()) }),
      });
      if (!res.ok) throw new Error();
      const { interval } = await res.json();
      setResults((r) => [...r, { title: item.title, grade: g, interval }]);
      setIndex((i) => i + 1);
      setRevealed(false);
    } catch {
      setError('Couldn’t save that grade. Try again.');
    } finally {
      setSaving(false);
    }
  }, [item, saving]);

  // Keyboard: Space/Enter reveals, 1–4 grades
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Leave typing, open dialogs and native button/link activation alone
      if (done || hasOpenLayer() || e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter') && !t.closest('button, a')) { e.preventDefault(); setRevealed(true); }
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) grade(GRADES[Number(e.key) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, done, grade]);

  if (done) {
    return (
      <div className="max-w-2xl space-y-6">
        <header>
          <h1 className="page-title">Session complete</h1>
          <p className="text-sm text-ink-2 mt-1">{results.length === 1 ? '1 problem reviewed.' : `${results.length} problems reviewed.`} Each one is rescheduled.</p>
        </header>
        <ul className="sheet divide-y divide-line">
          {results.map((r) => (
            <li key={r.title} className="flex items-center gap-3 px-4 py-3 text-sm">
              <Check className="w-4 h-4 text-green shrink-0" />
              <span className="flex-1 min-w-0 truncate font-medium">{r.title}</span>
              <span className="text-ink-2">{GRADE_UI[r.grade].label}, back in {days(r.interval)}</span>
            </li>
          ))}
        </ul>
        <button className="btn-primary" onClick={onExit}>Done</button>
      </div>
    );
  }

  const state = { interval: item.review_interval ?? 0, ease: item.review_ease ?? 2.5, reps: item.review_reps ?? 0 };

  return (
    <div className="max-w-3xl space-y-5">
      {title && <h1 className="text-lg font-semibold">{title} <span className="text-sm font-normal text-ink-2">Grades reschedule each problem, like a normal review.</span></h1>}
      <div className="flex items-center gap-4">
        <button className="btn-ghost btn-sm" onClick={onExit}>End session</button>
        <div className="flex-1 h-1.5 rounded-full bg-line overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={index}>
          <div className="h-full bg-blue transition-[width]" style={{ width: `${(index / items.length) * 100}%` }} />
        </div>
        <span className="text-sm text-ink-2 tabular-nums">{index + 1} / {items.length}</span>
      </div>

      <article className="sheet p-6 sm:p-8" key={item.problem_id} aria-live="polite">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {item.leetcode_number && <span className="font-mono text-sm text-ink-2">#{item.leetcode_number}</span>}
          <DifficultyBadge difficulty={item.difficulty} />
          {item.leetcode_url && (
            <a href={item.leetcode_url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm ml-auto">
              Open on LeetCode <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
        <h2 className="text-2xl font-semibold">{item.title}</h2>

        {!revealed ? (
          <div className="mt-8 space-y-6">
            <ul className="space-y-2 text-[15px] text-ink-2 list-disc pl-5">
              <li>Which pattern solves it, and why that one?</li>
              <li>What’s the key insight or invariant?</li>
              <li>What are the time and space complexities?</li>
            </ul>
            <button className="btn-primary" onClick={() => setRevealed(true)} autoFocus>
              Show my approach <span className="kbd !bg-transparent !border-on-blue/40 !text-on-blue">Space</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-6 animate-[pop-in_140ms_ease-out]">
            {item.solutions.length === 0 && <p className="text-sm text-ink-2">No approach saved for this problem yet.</p>}
            {item.solutions.map((p, i) => (
              <section key={i} className="space-y-3">
                <h3 className="font-semibold">{solutionLabel(p)}</h3>
                {p.approach_notes && <p className="text-sm leading-relaxed whitespace-pre-wrap">{p.approach_notes}</p>}
                {p.code_snippet && (
                  <div className="rounded-lg border border-line bg-sheet-2 overflow-hidden">
                    <CodeBlock code={p.code_snippet} language={p.language} maxHeight="340px" />
                  </div>
                )}
              </section>
            ))}

            <div className="border-t border-line pt-5">
              <p className="text-sm font-medium mb-3">How well did you remember it?</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {GRADES.map((g, i) => (
                  <button
                    key={g}
                    disabled={saving}
                    onClick={() => grade(g)}
                    className={`h-auto py-2.5 rounded-lg border bg-sheet text-left px-3 transition-colors disabled:opacity-50 ${GRADE_UI[g].className}`}
                  >
                    <span className="flex items-center justify-between font-semibold text-sm">
                      {GRADE_UI[g].label} <span className="kbd !text-[10px]">{i + 1}</span>
                    </span>
                    <span className="block text-xs text-ink-2 mt-0.5">{GRADE_UI[g].hint}, back in {days(nextReview(state, g).interval)}</span>
                  </button>
                ))}
              </div>
              {error && <p className="text-sm text-red mt-3" role="alert">{error}</p>}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
