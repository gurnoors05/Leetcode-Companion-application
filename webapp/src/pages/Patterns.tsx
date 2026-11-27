import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Loader2, Bug, ArrowLeft, Play } from 'lucide-react';
import { useLibrary } from '@/library';
import ProblemDetails from '@/components/ProblemDetails';
import { ProblemList } from './Today';

export default function Patterns() {
  const { data, reload, openProblem } = useLibrary();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [problemId, setProblemId] = useState<number | null>(null);

  const patterns = useMemo(() => {
    const byName = new Map<string, number[]>();
    for (const p of data?.problems ?? []) for (const name of p.patterns) byName.set(name, [...(byName.get(name) ?? []), p.id]);
    const mistakes = new Map((data?.patternStats ?? []).map((s) => [s.pattern, s.mistakes]));
    return [...byName.entries()]
      .map(([name, ids]) => ({ name, ids, mistakes: mistakes.get(name) ?? 0 }))
      .sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name));
  }, [data]);

  if (!data) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;

  const q = query.trim().toLowerCase();
  const visible = patterns.filter((p) => !q || p.name.toLowerCase().includes(q));
  const current = patterns.find((p) => p.name === selected);
  const currentProblems = (data.problems ?? []).filter((p) => current?.ids.includes(p.id));

  // Phones get the details drawer; wider screens show it in the right pane
  const open = (id: number) => (window.matchMedia('(min-width: 768px)').matches ? setProblemId(id) : openProblem(id));

  return (
    <div className="sheet h-full flex overflow-hidden">
      <aside className={`w-full md:w-72 shrink-0 md:border-r border-line flex flex-col ${current ? 'hidden md:flex' : 'flex'}`} aria-label="Patterns">
        <div className="p-4 border-b border-line space-y-3">
          <h1 className="text-lg font-semibold">Patterns</h1>
          <label className="relative block">
            <span className="sr-only">Filter patterns</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3 pointer-events-none" />
            <input className="input pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter patterns" />
          </label>
        </div>
        <ul className="flex-1 overflow-y-auto p-2">
          {visible.length === 0 && <li className="px-3 py-6 text-sm text-ink-2">{patterns.length ? 'No pattern matches.' : 'Patterns appear here once you save approaches.'}</li>}
          {visible.map((p) => (
            <li key={p.name}>
              <button
                onClick={() => { setSelected(p.name); setProblemId(null); }}
                aria-current={selected === p.name}
                className={`w-full flex items-center gap-2 h-9 px-3 rounded-md text-sm text-left transition-colors ${
                  selected === p.name ? 'bg-blue/10 text-blue font-semibold' : 'hover:bg-sheet-2'
                }`}
              >
                <span className="flex-1 truncate">{p.name}</span>
                {p.mistakes > 0 && <Bug className="w-3.5 h-3.5 text-red shrink-0" aria-label={`${p.mistakes} mistakes`} />}
                <span className="tabular-nums text-xs text-ink-3">{p.ids.length}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className={`flex-1 min-w-0 overflow-y-auto ${current ? 'block' : 'hidden md:block'}`}>
        {problemId !== null ? (
          <>
            <div className="px-5 sm:px-7 pt-4">
              <button className="btn-ghost btn-sm" onClick={() => setProblemId(null)}>
                <ArrowLeft className="w-3.5 h-3.5" /> {current?.name ?? 'Back'}
              </button>
            </div>
            <ProblemDetails problemId={problemId} onChanged={reload} onDeleted={() => setProblemId(null)} />
          </>
        ) : current ? (
          <div className="px-5 sm:px-7 py-6 space-y-5">
            <button className="btn-ghost btn-sm md:hidden" onClick={() => setSelected(null)}>
              <ArrowLeft className="w-3.5 h-3.5" /> All patterns
            </button>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold">{current.name}</h2>
                <p className="text-sm text-ink-2 mt-1">
                  {current.ids.length === 1 ? '1 problem' : `${current.ids.length} problems`}
                  {current.mistakes > 0 && <span className="text-red">, with {current.mistakes} failed {current.mistakes === 1 ? 'attempt' : 'attempts'} along the way</span>}
                </p>
              </div>
              <Link to={`/review?pattern=${encodeURIComponent(current.name)}`} className="btn-primary">
                <Play className="w-4 h-4" /> Practice this pattern
              </Link>
            </div>
            <ProblemList problems={currentProblems} onOpen={open} />
          </div>
        ) : (
          <div className="h-full flex items-center justify-center p-8 text-center">
            <p className="text-sm text-ink-2 max-w-xs">Pick a pattern to see every problem you solved with it, and the approaches side by side.</p>
          </div>
        )}
      </section>
    </div>
  );
}
