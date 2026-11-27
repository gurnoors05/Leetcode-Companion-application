import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOverview, buildDrillDown } from './graph';

const data = () => ({
  patterns: [
    { id: 'pattern-1', type: 'pattern', name: 'DFS' },
    { id: 'pattern-2', type: 'pattern', name: 'BFS' },
  ],
  problems: [{ id: 'problem-9', type: 'problem', title: 'Number of Islands', difficulty: 'medium', db_id: 9 }],
  links: [
    { source: 'pattern-1', target: 'problem-9' },
    { source: 'pattern-2', target: 'problem-9' },
  ],
});

test('drill-down still finds a pattern’s problems after the graph library mutated the overview links', () => {
  const d = data();
  const overview = buildOverview(d);
  // react-force-graph replaces link ends with node objects, in place
  for (const l of overview.links as any[]) {
    l.source = { id: l.source };
    l.target = { id: l.target };
  }
  const dd = buildDrillDown(d, d.patterns[0]);
  assert.deepEqual(dd.nodes.map((n: any) => n.id), ['pattern-1', 'problem-9']);
  assert.equal(dd.links.length, 1);
});

test('overview links two patterns that solved the same problem', () => {
  const overview = buildOverview(data());
  const ends = overview.links.map((l: any) => `${l.source}>${l.target}`);
  assert.ok(ends.includes('pattern-1>pattern-2'));
  assert.equal(overview.nodes.length, 3);
});
