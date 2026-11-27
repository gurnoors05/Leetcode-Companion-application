// Graph data for the pattern graph. react-force-graph mutates the link objects it is given
// (source/target become node objects), so links are always copied and ends compared by id.
type Node = { id: string; [k: string]: any };
type Link = { source: string | Node; target: string | Node };
export type GraphData = { patterns: Node[]; problems: Node[]; links: Link[] };

const idOf = (end: string | Node) => (typeof end === 'object' ? end.id : end);

/** Patterns and problems, with pattern–pattern links where one problem was solved with both. */
export function buildOverview(data: GraphData) {
  const byProblem = new Map<string, string[]>();
  for (const l of data.links) {
    const target = idOf(l.target);
    byProblem.set(target, [...(byProblem.get(target) ?? []), idOf(l.source)]);
  }
  const shared = new Set<string>();
  for (const pats of byProblem.values()) {
    for (let i = 0; i < pats.length; i++) for (let j = i + 1; j < pats.length; j++) shared.add([pats[i], pats[j]].sort().join('|'));
  }
  const patternLinks = [...shared].map((k) => { const [source, target] = k.split('|'); return { source, target }; });
  return {
    nodes: [...data.patterns, ...data.problems],
    links: [...patternLinks, ...data.links.map((l) => ({ source: idOf(l.source), target: idOf(l.target) }))],
  };
}

/** One pattern and the problems solved with it. */
export function buildDrillDown(data: GraphData, pattern: Node) {
  const ids = new Set(data.links.filter((l) => idOf(l.source) === pattern.id).map((l) => idOf(l.target)));
  const problems = data.problems.filter((p) => ids.has(p.id));
  return { nodes: [pattern, ...problems], links: problems.map((p) => ({ source: pattern.id, target: p.id })) };
}
