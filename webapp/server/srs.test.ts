import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextReview, NEW_CARD } from './lib/srs';

test('a new problem graded "good" three times goes 1 → 3 → 8 days', () => {
  const a = nextReview(NEW_CARD, 'good');
  const b = nextReview(a, 'good');
  const c = nextReview(b, 'good');
  assert.deepEqual([a.interval, b.interval, c.interval], [1, 3, 8]);
  assert.equal(c.reps, 3);
});

test('"again" resets the streak to tomorrow and lowers ease (floor 1.3)', () => {
  const r = nextReview({ interval: 20, ease: 1.4, reps: 5 }, 'again');
  assert.deepEqual(r, { interval: 1, ease: 1.3, reps: 0 });
});

test('"easy" on a new problem jumps to 4 days and raises ease', () => {
  const r = nextReview(NEW_CARD, 'easy');
  assert.equal(r.interval, 4);
  assert.equal(r.ease, 2.65);
});

test('"hard" grows slowly, never below 1 day, ease floor 1.3', () => {
  assert.equal(nextReview(NEW_CARD, 'hard').interval, 1);
  const r = nextReview({ interval: 10, ease: 1.35, reps: 4 }, 'hard');
  assert.equal(r.interval, 12);
  assert.equal(r.ease, 1.3);
});

test('intervals are capped at one year', () => {
  assert.equal(nextReview({ interval: 300, ease: 2.5, reps: 6 }, 'easy').interval, 365);
  assert.equal(nextReview({ interval: 365, ease: 2.5, reps: 7 }, 'good').interval, 365);
});

test('"good" never shrinks the interval, even with a low ease', () => {
  const r = nextReview({ interval: 5, ease: 1.3, reps: 3 }, 'good');
  assert.ok(r.interval > 5, `expected > 5, got ${r.interval}`);
});
