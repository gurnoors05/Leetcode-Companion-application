import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentStreak, toCalendar } from './activity';
import { dayKey } from './dates';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dayKey(d);
};

test('streak counts consecutive active days ending today', () => {
  assert.equal(currentStreak([{ date: daysAgo(0), count: 2 }, { date: daysAgo(1), count: 1 }, { date: daysAgo(3), count: 5 }]), 2);
});

test('streak is kept until the end of today if yesterday was active', () => {
  assert.equal(currentStreak([{ date: daysAgo(1), count: 1 }, { date: daysAgo(2), count: 1 }]), 2);
});

test('streak is 0 after a missed day', () => {
  assert.equal(currentStreak([{ date: daysAgo(2), count: 4 }]), 0);
});

test('calendar fills every day of the window, oldest first, ending today', () => {
  const cal = toCalendar([{ date: daysAgo(0), count: 7 }], 2);
  assert.equal(cal.length, 14);
  assert.equal(cal[13].date, daysAgo(0));
  assert.equal(cal[13].level, 4);
  assert.equal(cal[0].count, 0);
  assert.equal(cal[0].level, 0);
});
