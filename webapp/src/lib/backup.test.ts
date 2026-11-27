import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBackup, parseBackup } from './backup';
import type { Problem } from '../types';

const problem: Problem = {
  id: 7, leetcode_number: 42, title: 'Trapping Rain Water', leetcode_url: 'https://leetcode.com/problems/trapping-rain-water/',
  difficulty: 'hard', status: 'solved', date_solved: '2026-11-01T10:00:00.000Z', created_at: '2026-11-01T10:00:00.000Z',
  next_review_date: '2026-12-05', review_interval: 3, review_ease: 2.5, review_reps: 2,
  source: 'leetcode', company: null, role: null, asked_on: null,
  patterns: ['Two Pointers', 'Greedy'], topic_tags: ['Array'],
  solutions: [{
    solution_id: 3, pattern_names: ['Two Pointers', 'Greedy'], approach_notes: 'Move the lower side.', code_snippet: 'return 0', language: 'cpp',
    time_complexity: 'O(n)', space_complexity: 'O(1)', ai_reasoning: 'x', ai_time_complexity: null, ai_space_complexity: null, ai_verified: false,
  }],
};

test('a backup round-trips: one solution with two patterns stays one entry naming both', () => {
  const { toAdd, skipped } = parseBackup(toBackup([problem]), []);
  assert.deepEqual(skipped, []);
  assert.equal(toAdd.length, 1);
  assert.equal(toAdd[0].next_review_date, '2026-12-05');
  assert.deepEqual(toAdd[0].body, {
    title: 'Trapping Rain Water', leetcode_url: 'https://leetcode.com/problems/trapping-rain-water/', leetcode_number: 42,
    source: 'leetcode', company: null, role: null, asked_on: null, statement: null,
    difficulty: 'hard', status: 'solved', date_solved: '2026-11-01T10:00:00.000Z', topic_tags: ['Array'],
    patterns: [{ pattern_names: ['Two Pointers', 'Greedy'], approach_notes: 'Move the lower side.', code_snippet: 'return 0', language: 'cpp', time_complexity: 'O(n)', space_complexity: 'O(1)' }],
  });
});

test('backups made before solutions had several patterns still restore', () => {
  const old = JSON.stringify({ app: 'leetcode-companion', version: 1, problems: [{
    title: 'Two Sum', leetcode_url: 'https://leetcode.com/problems/two-sum/', difficulty: 'easy',
    approaches: [{ pattern_name: 'Hash Map', code_snippet: 'x' }],
  }] });
  const { toAdd } = parseBackup(old, []);
  assert.deepEqual((toAdd[0].body.patterns as any[]).map((p) => [p.pattern_name, p.code_snippet]), [['Hash Map', 'x']]);
});

test('problems already in the library (any case) and repeats within the file are skipped, never overwritten', () => {
  const file = JSON.stringify({ app: 'leetcode-companion', version: 1, problems: [
    { title: 'two sum', leetcode_url: 'https://leetcode.com/problems/two-sum/', difficulty: 'easy', approaches: [] },
    { title: 'Valid Parentheses', leetcode_url: 'https://leetcode.com/problems/valid-parentheses/', difficulty: 'easy', approaches: [] },
    { title: 'valid parentheses', leetcode_url: 'https://leetcode.com/problems/valid-parentheses/', difficulty: 'easy', approaches: [] },
  ] });
  const { toAdd, skipped } = parseBackup(file, ['Two Sum']);
  assert.deepEqual(toAdd.map((p) => p.body.title), ['Valid Parentheses']);
  assert.deepEqual(skipped, ['two sum', 'valid parentheses']);
});

test('a file that isn’t a backup is rejected with a readable reason', () => {
  assert.throws(() => parseBackup('not json', []), /isn’t valid JSON/);
  assert.throws(() => parseBackup('{"problems": []}', []), /isn’t a LeetCode Companion backup/);
});

test('the bundled sample library restores cleanly', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../../samples/sample-library.json', import.meta.url), 'utf8');
  const { toAdd, skipped } = parseBackup(text, []);
  assert.equal(toAdd.length, 8);
  assert.deepEqual(skipped, []);
});

test('OA questions keep their company, role, date and question text through a backup', () => {
  const oa: Problem = { ...problem, title: 'Max Profit Trip', leetcode_url: null, leetcode_number: null, source: 'oa', company: 'Acme', role: 'SDE intern', asked_on: '2026-11-20', statement: 'Given trips…' };
  const { body } = parseBackup(toBackup([oa]), []).toAdd[0];
  assert.deepEqual([body.source, body.company, body.role, body.asked_on, body.statement, body.leetcode_url], ['oa', 'Acme', 'SDE intern', '2026-11-20', 'Given trips…', null]);
});
