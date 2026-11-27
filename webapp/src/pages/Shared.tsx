import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, ExternalLink, Sparkles } from 'lucide-react';
import { Logo } from '@/components/Sidebar';
import { DifficultyBadge, ComplexityBadge } from '@/components/Badges';
import CodeBlock from '@/components/CodeBlock';

interface SharedApproach {
  title: string;
  leetcode_url: string;
  leetcode_number: number | null;
  difficulty: string;
  pattern_names: string[];
  approach_notes: string | null;
  code_snippet: string | null;
  language: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  ai_reasoning: string | null;
  ai_time_complexity: string | null;
  ai_space_complexity: string | null;
}

/** Public page for an approach shared with "anyone with the link". */
export default function Shared() {
  const { token } = useParams();
  const [data, setData] = useState<SharedApproach | null>(null);
  const [state, setState] = useState<'loading' | 'missing' | 'failed' | 'ok'>('loading');

  useEffect(() => {
    fetch(`/api/shared/${token}`)
      .then(async (r) => {
        if (r.status === 404) return setState('missing');
        if (!r.ok) return setState('failed');
        setData(await r.json());
        setState('ok');
      })
      .catch(() => setState('failed'));
  }, [token]);

  return (
    <div className="min-h-dvh board-dots">
      <header className="h-16 flex items-center justify-between px-4 sm:px-8 bg-sheet border-b border-line">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold">LeetCode Companion</span>
        </Link>
        <Link to="/register" className="btn-secondary btn-sm">Track your own solutions</Link>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        {state === 'loading' && <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>}
        {(state === 'missing' || state === 'failed') && (
          <div className="sheet p-10 text-center">
            <h1 className="text-xl font-semibold">{state === 'missing' ? 'This link doesn’t work anymore' : 'Couldn’t load this approach'}</h1>
            <p className="text-sm text-ink-2 mt-2">
              {state === 'missing' ? 'The owner may have made it private, or the link is mistyped.' : 'Check your connection and refresh the page.'}
            </p>
          </div>
        )}
        {state === 'ok' && data && (
          <article className="sheet overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-line space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {data.leetcode_number && <span className="font-mono text-sm text-ink-2">#{data.leetcode_number}</span>}
                <DifficultyBadge difficulty={data.difficulty} />
              </div>
              <h1 className="text-3xl font-semibold leading-tight">{data.title}</h1>
              <div className="flex flex-wrap items-center gap-2">
                {data.pattern_names.map((n) => <span key={n} className="chip !h-7 !text-sm !text-ink">{n}</span>)}
                <ComplexityBadge label="Time" value={data.time_complexity || data.ai_time_complexity} />
                <ComplexityBadge label="Space" value={data.space_complexity || data.ai_space_complexity} />
                {data.leetcode_url && (
                  <a href={data.leetcode_url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm ml-auto">
                    Problem on LeetCode <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
            <div className="p-6 sm:p-8 space-y-6">
              {data.ai_reasoning && (
                <p className="flex gap-2.5 text-sm leading-relaxed text-ink-2">
                  <Sparkles className="w-4 h-4 text-blue shrink-0 mt-0.5" aria-label="AI summary" />
                  {data.ai_reasoning}
                </p>
              )}
              {data.approach_notes && (
                <section>
                  <h2 className="text-[13px] font-medium text-ink-2 mb-1.5">Notes</h2>
                  <p className="leading-relaxed whitespace-pre-wrap">{data.approach_notes}</p>
                </section>
              )}
              {data.code_snippet && (
                <section>
                  <h2 className="text-[13px] font-medium text-ink-2 mb-1.5">
                    Code {data.language && <span className="kbd ml-1">{data.language}</span>}
                  </h2>
                  <div className="rounded-lg border border-line bg-sheet-2 overflow-hidden">
                    <CodeBlock code={data.code_snippet} language={data.language} />
                  </div>
                </section>
              )}
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
