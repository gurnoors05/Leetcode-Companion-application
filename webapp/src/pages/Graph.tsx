import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { Loader2, ArrowLeft } from 'lucide-react';
import { useLibrary } from '@/library';
import { buildOverview, buildDrillDown, type GraphData } from '@/lib/graph';

const ForceGraph = lazy(() => import('@/components/graph/ForceGraph'));
const spinner = <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="w-6 h-6 text-ink-3 animate-spin" /></div>;


const LEGEND = [
  { label: 'Pattern', className: 'bg-blue w-3 h-3' },
  { label: 'Easy', className: 'bg-green w-2 h-2' },
  { label: 'Medium', className: 'bg-amber w-2 h-2' },
  { label: 'Hard', className: 'bg-red w-2 h-2' },
];

export default function Graph() {
  const { openProblem } = useLibrary();
  const [data, setData] = useState<GraphData | null>(null);
  const [failed, setFailed] = useState(false);
  const [activePattern, setActivePattern] = useState<any | null>(null);

  useEffect(() => {
    fetch('/api/graph')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const overview = useMemo(() => (data ? buildOverview(data) : { nodes: [], links: [] }), [data]);
  const drillDown = useMemo(() => (data && activePattern ? buildDrillDown(data, activePattern) : null), [data, activePattern]);

  const onNodeClick = (node: any) => (node.type === 'pattern' ? setActivePattern(node) : openProblem(node.db_id));

  return (
    <div className="sheet h-full relative overflow-hidden">
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-line bg-sheet/90 px-3 py-2">
          {activePattern ? (
            <>
              <button className="btn-ghost btn-sm !h-7 -ml-1.5" onClick={() => setActivePattern(null)}>
                <ArrowLeft className="w-3.5 h-3.5" /> All patterns
              </button>
              <span className="text-sm font-semibold">{activePattern.name}</span>
            </>
          ) : (
            <>
              <h1 className="text-sm font-semibold">Pattern graph</h1>
              <span className="hidden sm:inline text-sm text-ink-2 ml-1">Click a pattern to focus it, or a problem to open it.</span>
            </>
          )}
        </div>
        <ul className="pointer-events-auto flex items-center gap-3 rounded-lg border border-line bg-sheet/90 px-3 py-2 text-xs text-ink-2" aria-label="Legend">
          {LEGEND.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5"><span className={`rounded-full ${l.className}`} />{l.label}</li>
          ))}
        </ul>
      </div>

      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-red">Couldn’t load the graph. Refresh the page to try again.</p>
      ) : !data ? spinner : data.patterns.length === 0 ? (
        <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-ink-2">
          The graph draws itself once you save problems with patterns.
        </p>
      ) : (
        <Suspense fallback={spinner}>
          <ForceGraph key={activePattern?.id ?? 'all'} graphData={drillDown ?? overview} onNodeClick={onNodeClick} />
        </Suspense>
      )}
    </div>
  );
}
