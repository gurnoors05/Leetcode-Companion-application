import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupIntoSolutions } from './lib/solutions';

test('patterns ticked together for one code become one solution', () => {
  const groups = groupIntoSolutions([
    { pattern_name: 'Sliding Window', code_snippet: 'X', language: 'python3', approach_notes: 'n' },
    { pattern_name: 'Hash Map', code_snippet: 'X', language: 'python3', approach_notes: 'n' },
    { pattern_name: 'Dynamic Programming', code_snippet: 'Y', language: 'python3' },
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].pattern_names, ['Sliding Window', 'Hash Map']);
  assert.equal(groups[0].code_snippet, 'X');
  assert.equal(groups[0].approach_notes, 'n');
  assert.deepEqual(groups[1].pattern_names, ['Dynamic Programming']);
});

test('repeated names collapse, and different notes for the same code are all kept', () => {
  const [g] = groupIntoSolutions([
    { pattern_name: ' Two Pointers ', code_snippet: 'X', approach_notes: 'a' },
    { pattern_name: 'Two Pointers', code_snippet: 'X', approach_notes: 'b', time_complexity: 'O(n)' },
  ]);
  assert.deepEqual(g.pattern_names, ['Two Pointers']);
  assert.equal(g.approach_notes, 'a\n\nb');
  assert.equal(g.time_complexity, 'O(n)');
});

test('one entry can name several patterns, even without code', () => {
  const groups = groupIntoSolutions([{ pattern_names: ['Greedy', 'Sorting'], code_snippet: null, approach_notes: 'sort by end' }]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].pattern_names, ['Greedy', 'Sorting']);
});

test('same code in another language, or no code at all, is a separate solution', () => {
  const groups = groupIntoSolutions([
    { pattern_name: 'A', code_snippet: 'X', language: 'cpp' },
    { pattern_name: 'B', code_snippet: 'X', language: 'java' },
    { pattern_name: 'C', code_snippet: null },
    { pattern_name: 'D', code_snippet: '' },
  ]);
  assert.deepEqual(groups.map((g) => g.pattern_names), [['A'], ['B'], ['C'], ['D']]);
});
