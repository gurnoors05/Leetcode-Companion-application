import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, toMarkdown } from './export';
import type { Problem } from '../types';

const problem: Problem = {
  id: 1, leetcode_number: 42, title: 'Say "hi", world', leetcode_url: 'https://leetcode.com/problems/x/',
  difficulty: 'hard', status: 'solved', date_solved: null, created_at: '2026-01-01', next_review_date: '2026-02-03T00:00:00Z', review_interval: 0, review_ease: 2.5, review_reps: 0,
  source: 'leetcode', company: null, role: null, asked_on: null,
  patterns: ['Two Pointers', 'DP'], topic_tags: ['Array'],
  solutions: [{
    solution_id: 1, pattern_names: ['Two Pointers'], approach_notes: 'Move the lower side.', code_snippet: 'return 0', language: 'cpp',
    time_complexity: 'O(n)', space_complexity: 'O(1)', ai_reasoning: null, ai_time_complexity: null, ai_space_complexity: null, ai_verified: false,
  }],
};

test('CSV escapes quotes and commas, one row per problem', () => {
  const [header, row] = toCsv([problem]).split('\r\n');
  assert.equal(header, '"Number","Title","Difficulty","Status","Patterns","Topics","Next review","Link"');
  assert.equal(row, '"42","Say ""hi"", world","hard","Solved","Two Pointers; DP","Array","2026-02-03","https://leetcode.com/problems/x/"');
});

test('Markdown includes each approach with complexity, notes and fenced code', () => {
  const md = toMarkdown([problem]);
  assert.match(md, /## 42\. \[Say "hi", world\]\(https:\/\/leetcode\.com\/problems\/x\/\) — hard/);
  assert.match(md, /### Two Pointers \(time O\(n\), space O\(1\)\)/);
  assert.match(md, /```cpp\nreturn 0\n```/);
});

test('Markdown for an OA question names the company and the question, with no broken link', () => {
  const md = toMarkdown([{ ...problem, title: 'Max Profit Trip', leetcode_url: null, leetcode_number: null, source: 'oa', company: 'Acme', role: 'SDE intern', asked_on: '2026-11-20', statement: 'Given trips…' }]);
  assert.match(md, /## Max Profit Trip — hard/);
  assert.match(md, /OA at Acme \(SDE intern, 2026-11-20\)/);
  assert.match(md, /Given trips…/);
  assert.doesNotMatch(md, /\(null\)/);
});
