import { useEffect, useMemo, useState } from 'react';
import { Loader2, ChevronDown } from 'lucide-react';
import { useLibrary } from '@/library';
import { DifficultyBadge, VerdictBadge } from '@/components/Badges';
import CodeBlock from '@/components/CodeBlock';
import { solutionLabel } from '@/types';

interface Mistake {
  id: number;
  leetcode_number: number | null;
  title: string;
  difficulty: string;
  status_msg: string;
  mistake_category: string | null;
  code_snippet: string | null;
  language: string | null;
  created_at: string;
}

const UNCATEGORIZED = 'Not categorized';

export default function Mistakes() {
  const { data, openProblem } = useLibrary();
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState<string>('all');
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    fetch('/api/mistakes')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setMistakes(d.mistakes ?? []))
      .catch(() => setFailed(true));
  }, []);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of mistakes ?? []) {
      const c = m.mistake_category || UNCATEGORIZED;
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [mistakes]);

  const shown = (mistakes ?? []).filter((m) => category === 'all' || (m.mistake_category || UNCATEGORIZED) === category);
  const accepted = (n: number | null) => data?.problems.find((p) => n != null && p.leetcode_number === n);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Mistakes</h1>
        <p className="text-sm text-ink-2 mt-1 max-w-xl">
          Every failed submission the extension caught before you got it right. Compare the failed code with your accepted one so the same bug doesn’t catch you twice.
        </p>
      </header>

      {failed ? (
        <p className="text-sm text-red">Couldn’t load your mistakes. Refresh the page to try again.</p>
      ) : !mistakes ? (
        <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>
      ) : mistakes.length === 0 ? (
        <div className="sheet p-10 text-center">
          <p className="font-medium">No mistakes logged</p>
          <p className="text-sm text-ink-2 mt-1">When a submission fails on leetcode.com, the extension asks what went wrong and logs it here.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {[['all', mistakes.length] as [string, number], ...categories].map(([c, n]) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                aria-pressed={category === c}
                className={`inline-flex items-center gap-2 h-8 px-3 rounded-full border text-sm transition-colors ${
                  category === c ? 'border-blue bg-blue/10 text-blue font-medium' : 'border-line bg-sheet text-ink-2 hover:text-ink'
                }`}
              >
                {c === 'all' ? 'All' : c} <span className="tabular-nums text-xs opacity-80">{n}</span>
              </button>
            ))}
          </div>

          <ul className="sheet divide-y divide-line">
            {shown.map((m) => {
              const open = openId === m.id;
              const fix = accepted(m.leetcode_number);
              const fixApproach = fix?.solutions.find((a) => a.code_snippet);
              return (
                <li key={m.id}>
                  <button
                    className="w-full flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left hover:bg-sheet-2 transition-colors"
                    onClick={() => setOpenId(open ? null : m.id)}
                    aria-expanded={open}
                  >
                    <span className="w-24 shrink-0 text-xs text-ink-3">{new Date(m.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                    <span className="flex-1 min-w-[10rem] text-sm font-medium truncate">
                      {m.leetcode_number && <span className="font-mono font-normal text-ink-3 mr-2">{m.leetcode_number}</span>}
                      {m.title}
                    </span>
                    <DifficultyBadge difficulty={m.difficulty?.toLowerCase()} />
                    <VerdictBadge verdict={m.status_msg} />
                    <span className="chip">{m.mistake_category || UNCATEGORIZED}</span>
                    <ChevronDown className={`w-4 h-4 text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <div className="px-4 pb-4 grid lg:grid-cols-2 gap-3">
                      <CodePane title="Failed attempt" tone="text-red" code={m.code_snippet} language={m.language} empty="The extension didn’t capture code for this attempt." />
                      <CodePane
                        title={fixApproach ? `Accepted (${solutionLabel(fixApproach)})` : 'Accepted'}
                        tone="text-green"
                        code={fixApproach?.code_snippet ?? null}
                        language={fixApproach?.language}
                        empty={fix ? 'This problem has no saved code yet.' : 'Not solved yet — or saved without a problem number.'}
                        action={fix && <button className="link text-xs" onClick={() => openProblem(fix.id)}>Open problem</button>}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function CodePane({ title, tone, code, language, empty, action }: {
  title: string; tone: string; code: string | null; language?: string | null; empty: string; action?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line overflow-hidden min-w-0">
      <div className="flex items-center justify-between gap-2 px-3 h-9 border-b border-line bg-sheet-2">
        <span className={`text-[13px] font-medium ${tone}`}>{title}</span>
        {action}
      </div>
      {code ? <CodeBlock code={code} language={language} maxHeight="320px" /> : <p className="px-3 py-6 text-sm text-ink-3">{empty}</p>}
    </div>
  );
}
