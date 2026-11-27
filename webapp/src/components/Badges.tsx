import { complexityTone, type ComplexityTone } from '@/lib/complexity';
import type { Difficulty } from '@/types';

const DIFFICULTY: Record<Difficulty, string> = {
  easy: 'text-green bg-green/10',
  medium: 'text-amber bg-amber/10',
  hard: 'text-red bg-red/10',
};

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const tone = DIFFICULTY[difficulty as Difficulty] ?? 'text-ink-2 bg-sheet-2';
  return (
    <span className={`inline-flex items-center h-6 px-2 rounded-md text-xs font-semibold capitalize ${tone}`}>
      {difficulty}
    </span>
  );
}

const TONES: Record<ComplexityTone, string> = {
  good: 'text-green bg-green/10 border-green/25',
  ok: 'text-blue bg-blue/10 border-blue/25',
  slow: 'text-amber bg-amber/10 border-amber/25',
  bad: 'text-red bg-red/10 border-red/25',
  unknown: 'text-ink-2 bg-sheet-2 border-line',
};

/** "Time O(n)" — colored by how good the complexity is (O(1) green … O(2^n) red). */
export function ComplexityBadge({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md border text-xs ${TONES[complexityTone(value)]}`}
      title={`${label} complexity`}
    >
      <span className="font-medium opacity-80">{label}</span>
      <span className="font-mono">{value}</span>
    </span>
  );
}

/** Judge verdicts (Wrong Answer, Time Limit Exceeded…) are always the red marker. */
export function VerdictBadge({ verdict }: { verdict: string }) {
  return <span className="inline-flex items-center h-6 px-2 rounded-md text-xs font-medium text-red bg-red/10">{verdict}</span>;
}
