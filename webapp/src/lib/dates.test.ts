import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, isDue, parseDay } from './dates';

// West of UTC is where "YYYY-MM-DD" parsed as UTC midnight lands on the previous day
process.env.TZ = 'America/New_York';

test('a review date stays the same calendar day in any timezone', () => {
  assert.equal(dayKey('2026-12-05'), '2026-12-05');
});

test('due means the review day is today or earlier (string comparison of calendar days)', () => {
  assert.equal(isDue('2026-12-05', '2026-12-04'), false);
  assert.equal(isDue('2026-12-05', '2026-12-05'), true);
  assert.equal(isDue('2026-12-01', '2026-12-05'), true);
  assert.equal(isDue(null, '2026-12-05'), false);
});

test('parseDay gives local midnight of that calendar day (for display)', () => {
  const d = parseDay('2026-12-05');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 11, 5, 0]);
});

test('a local Date becomes its local calendar day', () => {
  assert.equal(dayKey(new Date(2026, 0, 31, 23, 30)), '2026-01-31');
});
