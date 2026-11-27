// Spaced repetition: a small SM-2 variant. interval is in days.
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export interface ReviewState {
  interval: number;
  ease: number;
  reps: number;
}

export const GRADES: Grade[] = ['again', 'hard', 'good', 'easy'];
export const NEW_CARD: ReviewState = { interval: 0, ease: 2.5, reps: 0 };

const MIN_EASE = 1.3;
const MAX_INTERVAL = 365; // a problem you know cold still comes back once a year
const round2 = (n: number) => Math.round(n * 100) / 100;

export function nextReview(state: ReviewState, grade: Grade): ReviewState {
  const next = schedule(state, grade);
  return { ...next, interval: Math.min(next.interval, MAX_INTERVAL) };
}

function schedule({ interval, ease, reps }: ReviewState, grade: Grade): ReviewState {
  switch (grade) {
    case 'again':
      return { interval: 1, ease: round2(Math.max(MIN_EASE, ease - 0.2)), reps: 0 };
    case 'hard':
      return { interval: Math.max(1, Math.round(interval * 1.2)), ease: round2(Math.max(MIN_EASE, ease - 0.15)), reps: reps + 1 };
    case 'good': {
      const next = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
      return { interval: Math.max(next, interval + 1), ease, reps: reps + 1 };
    }
    case 'easy': {
      const next = reps === 0 ? 4 : Math.round(interval * ease * 1.3);
      return { interval: Math.max(next, interval + 1), ease: round2(ease + 0.15), reps: reps + 1 };
    }
  }
}
