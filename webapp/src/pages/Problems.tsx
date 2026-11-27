import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Download, Loader2 } from 'lucide-react';
import { useLibrary, isDue } from '@/library';
import { DifficultyBadge } from '@/components/Badges';
import AddProblemModal from '@/components/AddProblemModal';
import { formatDay } from '@/components/ProblemDetails';
import { STATUS_LABELS, type Problem } from '@/types';
import { toCsv, toMarkdown, download } from '@/lib/export';

type Sort = 'recent' | 'number' | 'title' | 'review';
const DIFF_ORDER = { easy: 0, medium: 1, hard: 2 };

export default function Problems() {
  const { data, failed, openProblem } = useLibrary();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [status, setStatus] = useState('all');
  const [pattern, setPattern] = useState('all');
  const [sort, setSort] = useState<Sort>('recent');
  const adding = params.get('add') === '1';

  const problems = data?.problems ?? [];
  const patternNames = useMemo(() => [...new Set(problems.flatMap((p) => p.patterns))].sort(), [problems]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = problems.filter((p) =>
      (difficulty === 'all' || p.difficulty === difficulty) &&
      (status === 'all' || p.status === status) &&
      (pattern === 'all' || p.patterns.includes(pattern)) &&
      (!q || p.title.toLowerCase().includes(q) || String(p.leetcode_number ?? '') === q.replace('#', '') ||
        p.patterns.some((n) => n.toLowerCase().includes(q)) || p.topic_tags.some((t) => t.toLowerCase().includes(q)))
    );
    const by: Record<Sort, (a: Problem, b: Problem) => number> = {
      recent: (a, b) => b.created_at.localeCompare(a.created_at),
      number: (a, b) => (a.leetcode_number ?? 1e9) - (b.leetcode_number ?? 1e9),
      title: (a, b) => a.title.localeCompare(b.title),
      review: (a, b) => (a.next_review_date ?? '9').localeCompare(b.next_review_date ?? '9'),
    };
    return [...list].sort(by[sort]);
  }, [problems, query, difficulty, status, pattern, sort]);

  const filtered = shown.length !== problems.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Problems</h1>
          <p className="text-sm text-ink-2 mt-1">
            {filtered ? `${shown.length} of ${problems.length} problems` : `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} in your library`}
          </p>
        </div>
        <div className="flex gap-2">
          <ExportMenu problems={shown} disabled={shown.length === 0} />
          <button className="btn-primary" onClick={() => setParams({ add: '1' })}>
            <Plus className="w-4 h-4" /> Add problem
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <label className="relative flex-1 min-w-[14rem]">
          <span className="sr-only">Search problems</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3 pointer-events-none" />
          <input className="input pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title, number, pattern or topic" />
        </label>
        <Filter label="Difficulty" value={difficulty} onChange={setDifficulty}
          options={[['all', 'Any difficulty'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]} />
        <Filter label="Status" value={status} onChange={setStatus}
          options={[['all', 'Any status'], ...Object.entries(STATUS_LABELS)]} />
        <Filter label="Pattern" value={pattern} onChange={setPattern}
          options={[['all', 'Any pattern'], ...patternNames.map((n) => [n, n] as [string, string])]} />
        <Filter label="Sort" value={sort} onChange={(v) => setSort(v as Sort)}
          options={[['recent', 'Recently added'], ['number', 'Problem number'], ['title', 'Title'], ['review', 'Next review']]} />
      </div>

      {failed ? (
        <p className="text-sm text-red">Couldn’t load your problems. Refresh the page to try again.</p>
      ) : !data ? (
        <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>
      ) : shown.length === 0 ? (
        <div className="sheet p-10 text-center">
          <p className="font-medium">{problems.length === 0 ? 'No problems yet' : 'Nothing matches these filters'}</p>
          <p className="text-sm text-ink-2 mt-1">
            {problems.length === 0 ? 'Solve one with the extension installed, or add one by hand.' : 'Clear the search or pick “Any” in the filters.'}
          </p>
        </div>
      ) : (
        <div className="sheet overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-sheet-2 text-left text-[13px] text-ink-2 border-b border-line">
              <tr>
                <th scope="col" className="font-medium px-4 py-2.5 w-16">#</th>
                <th scope="col" className="font-medium px-4 py-2.5">Problem</th>
                <th scope="col" className="font-medium px-4 py-2.5 hidden sm:table-cell">Difficulty</th>
                <th scope="col" className="font-medium px-4 py-2.5 hidden lg:table-cell">Patterns</th>
                <th scope="col" className="font-medium px-4 py-2.5 hidden md:table-cell">Status</th>
                <th scope="col" className="font-medium px-4 py-2.5 hidden md:table-cell">Next review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((p) => (
                <tr key={p.id} className="hover:bg-sheet-2 cursor-pointer transition-colors" onClick={() => openProblem(p.id)}>
                  <td className="px-4 py-3 font-mono text-[13px] text-ink-3 align-top">{p.leetcode_number ?? '—'}</td>
                  <td className="px-4 py-3 align-top">
                    {/* The title is the keyboard target; the whole row is a mouse convenience */}
                    <button className="font-medium text-left hover:underline underline-offset-2" onClick={(e) => { e.stopPropagation(); openProblem(p.id); }}>
                      {p.title}
                    </button>
                    {p.source === 'oa' && <span className="chip ml-2 !text-blue !border-blue/30 !bg-blue/10">OA at {p.company}</span>}
                    {p.topic_tags.length > 0 && <p className="text-xs text-ink-3 mt-0.5 truncate max-w-[28rem]">{p.topic_tags.join(', ')}</p>}
                    <div className="sm:hidden mt-1.5"><DifficultyBadge difficulty={p.difficulty} /></div>
                  </td>
                  <td className="px-4 py-3 align-top hidden sm:table-cell"><DifficultyBadge difficulty={p.difficulty} /></td>
                  <td className="px-4 py-3 align-top hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {p.patterns.length ? p.patterns.map((n) => <span key={n} className="chip">{n}</span>) : <span className="text-ink-3">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top hidden md:table-cell text-ink-2">{STATUS_LABELS[p.status] ?? p.status}</td>
                  <td className="px-4 py-3 align-top hidden md:table-cell whitespace-nowrap">
                    {p.next_review_date
                      ? <span className={isDue(p.next_review_date) ? 'text-amber font-medium' : 'text-ink-2'}>{formatDay(p.next_review_date)}</span>
                      : <span className="text-ink-3">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && <AddProblemModal onClose={() => setParams({})} />}
    </div>
  );
}

function Filter({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][];
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select className="input !w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function ExportMenu({ problems, disabled }: { problems: Problem[]; disabled: boolean }) {
  return (
    <details className="relative">
      <summary className={`btn-secondary list-none cursor-pointer ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
        <Download className="w-4 h-4" /> Export
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-52 sheet p-1 shadow-lg">
        <button className="w-full text-left px-3 py-2 rounded-md text-sm hover:bg-sheet-2" onClick={(e) => {
          download('leetcode-problems.csv', toCsv(problems), 'text/csv');
          (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
        }}>
          Spreadsheet (.csv)
        </button>
        <button className="w-full text-left px-3 py-2 rounded-md text-sm hover:bg-sheet-2" onClick={(e) => {
          download('leetcode-problems.md', toMarkdown(problems), 'text/markdown');
          (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
        }}>
          Notes with code (.md)
        </button>
      </div>
    </details>
  );
}
