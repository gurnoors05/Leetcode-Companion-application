import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Loader2, Users } from 'lucide-react';
import { useLibrary } from '@/library';
import { DifficultyBadge } from '@/components/Badges';
import AddProblemModal from '@/components/AddProblemModal';
import { parseDay } from '@/lib/dates';
import type { Problem } from '@/types';

interface FriendOa { id: number; title: string; difficulty: string; company: string; role: string | null; asked_on: string | null; friend_name: string }

const day = (d: string | null) => (d ? parseDay(d).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');

/** Questions from online assessments, grouped by company. */
export default function Oa() {
  const { data, failed, openProblem } = useLibrary();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [company, setCompany] = useState('all');
  const [friends, setFriends] = useState<FriendOa[]>([]);
  const adding = params.get('add') === '1';

  useEffect(() => {
    fetch('/api/oa/friends')
      .then((r) => (r.ok ? r.json() : { questions: [] }))
      .then((d) => setFriends(d.questions ?? []))
      .catch(() => setFriends([]));
  }, []);

  const mine = useMemo(() => (data?.problems ?? []).filter((p) => p.source === 'oa'), [data]);
  const companies = useMemo(() => [...new Set([...mine, ...friends].map((p) => p.company ?? ''))].filter(Boolean).sort(), [mine, friends]);

  const q = query.trim().toLowerCase();
  const matches = (p: { title: string; company: string | null; role: string | null }) =>
    (company === 'all' || p.company === company) &&
    (!q || [p.title, p.company, p.role].some((v) => v?.toLowerCase().includes(q)));

  const byCompany = useMemo(() => {
    const groups = new Map<string, Problem[]>();
    for (const p of mine.filter(matches)) groups.set(p.company ?? '', [...(groups.get(p.company ?? '') ?? []), p]);
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, company, q]);
  const friendsShown = friends.filter(matches);

  if (failed) return <p className="text-sm text-red">Couldn’t load your library. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">OA questions</h1>
          <p className="text-sm text-ink-2 mt-1 max-w-xl">
            Questions from online assessments, with the company, the question as you remember it, and how to solve it.
            They’re part of your library, so they come up in reviews too.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setParams({ add: '1' })}>
          <Plus className="w-4 h-4" /> Add OA question
        </button>
      </header>

      {(mine.length > 0 || friends.length > 0) && (
        <div className="flex flex-wrap gap-2">
          <label className="relative flex-1 min-w-[14rem]">
            <span className="sr-only">Search OA questions</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-3 pointer-events-none" />
            <input className="input pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by question, company or role" />
          </label>
          <label>
            <span className="sr-only">Company</span>
            <select className="input !w-auto" value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="all">All companies</option>
              {companies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
      )}

      {mine.length === 0 ? (
        <section className="sheet p-8 max-w-2xl">
          <h2 className="text-lg font-semibold">No OA questions yet</h2>
          <p className="text-sm text-ink-2 mt-2 leading-relaxed">
            Just finished an online assessment? Write the questions down while you remember them: the company, the question,
            and how you solved it (or how you should have).
          </p>
          <button className="btn-primary mt-5" onClick={() => setParams({ add: '1' })}><Plus className="w-4 h-4" /> Add your first OA question</button>
        </section>
      ) : byCompany.length === 0 ? (
        <p className="sheet p-6 text-sm text-ink-2">None of your OA questions match. Clear the search or pick “All companies”.</p>
      ) : (
        byCompany.map(([name, problems]) => (
          <section key={name} className="space-y-2" aria-labelledby={`oa-${name}`}>
            <h2 id={`oa-${name}`} className="section-title">
              {name} <span className="font-normal text-ink-3 text-sm">{problems.length === 1 ? '1 question' : `${problems.length} questions`}</span>
            </h2>
            <ul className="sheet divide-y divide-line">
              {problems.map((p) => (
                <li key={p.id}>
                  <button className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-sheet-2 transition-colors" onClick={() => openProblem(p.id)}>
                    <span className="flex-1 min-w-[12rem]">
                      <span className="block text-sm font-medium">{p.title}</span>
                      <span className="block text-xs text-ink-2">
                        {[p.role, day(p.asked_on)].filter(Boolean).join(', ') || 'No role or date noted'}
                        {p.patterns.length > 0 && <span className="text-ink-3">. {p.patterns.join(', ')}</span>}
                      </span>
                    </span>
                    {p.solutions.length === 0 && <span className="chip">No solution yet</span>}
                    <DifficultyBadge difficulty={p.difficulty} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {friendsShown.length > 0 && (
        <section className="space-y-2">
          <h2 className="section-title flex items-center gap-2"><Users className="w-4 h-4 text-ink-2" /> Shared by friends</h2>
          <ul className="sheet divide-y divide-line">
            {friendsShown.map((f) => (
              <li key={f.id}>
                <button className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-sheet-2 transition-colors" onClick={() => openProblem(f.id)}>
                  <span className="flex-1 min-w-[12rem]">
                    <span className="block text-sm font-medium">{f.title}</span>
                    <span className="block text-xs text-ink-2">{[f.company, f.role, day(f.asked_on)].filter(Boolean).join(', ')}. From {f.friend_name}</span>
                  </span>
                  <DifficultyBadge difficulty={f.difficulty} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {adding && <AddProblemModal oa onClose={() => setParams({})} />}
    </div>
  );
}
