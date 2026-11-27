import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streakFrom, mondayOf } from './lib/streak';

test('streak counts consecutive active days ending today', () => {
  assert.equal(streakFrom(['2026-11-25', '2026-11-26', '2026-11-27'], '2026-11-27'), 3);
});

test('a streak still counts until today ends if yesterday was active', () => {
  assert.equal(streakFrom(['2026-11-25', '2026-11-26'], '2026-11-27'), 2);
});

test('a missed day ends the streak', () => {
  assert.equal(streakFrom(['2026-11-24', '2026-11-25'], '2026-11-27'), 0);
  assert.equal(streakFrom([], '2026-11-27'), 0);
});

test('streak crosses month and year boundaries', () => {
  assert.equal(streakFrom(['2025-12-31', '2026-01-01'], '2026-01-01'), 2);
  assert.equal(streakFrom(['2026-02-28', '2026-03-01'], '2026-03-01'), 2);
});

test('the week starts on Monday', () => {
  assert.equal(mondayOf('2026-11-27'), '2026-11-23'); // Friday
  assert.equal(mondayOf('2026-11-23'), '2026-11-23'); // Monday itself
  assert.equal(mondayOf('2026-11-29'), '2026-11-23'); // Sunday belongs to the week before
  assert.equal(mondayOf('2026-01-01'), '2025-12-29');
});
