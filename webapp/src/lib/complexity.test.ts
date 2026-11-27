import { test } from 'node:test';
import assert from 'node:assert/strict';
import { complexityTone } from './complexity';

test('constant and logarithmic are the best tier', () => {
  for (const c of ['O(1)', 'o(1)', 'O(log n)', 'O(logN)']) assert.equal(complexityTone(c), 'good', c);
});

test('linear-ish complexities are the normal tier', () => {
  for (const c of ['O(n)', 'O(n log n)', 'O(m + n)', 'O(m*n)', 'O(k)', 'O(V + E)']) assert.equal(complexityTone(c), 'ok', c);
});

test('polynomial is a warning', () => {
  for (const c of ['O(n^2)', 'O(n²)', 'O(n^3)', 'O(n*n)']) assert.equal(complexityTone(c), 'slow', c);
});

test('exponential and factorial are the worst tier', () => {
  for (const c of ['O(2^n)', 'O(n!)', 'O(k^n)']) assert.equal(complexityTone(c), 'bad', c);
});

test('unknown text is neutral', () => {
  assert.equal(complexityTone(''), 'unknown');
  assert.equal(complexityTone('O(?)'), 'unknown');
});
