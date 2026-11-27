import { useCallback, useEffect, useState } from 'react';
import { Copy, Check, Loader2, UserMinus, RefreshCw } from 'lucide-react';
import { useLibrary } from '@/library';
import { ComplexityBadge, DifficultyBadge } from '@/components/Badges';
import { solutionLabel } from '@/types';
import FriendsActivity from '@/components/FriendsActivity';

interface Friend { id: number; name: string; since: string; shared_count: number }
interface Shared {
  problem_id: number; title: string; leetcode_number: number | null; difficulty: string;
  solution_id: number; pattern_names: string[]; time_complexity: string | null; space_complexity: string | null;
}

export default function Friends() {
  const { openProblem } = useLibrary();
  const [data, setData] = useState<{ invite_token: string; friends: Friend[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<Friend | null>(null);
  const [shared, setShared] = useState<Shared[] | null>(null);

  const load = useCallback(() => {
    fetch('/api/friends')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    if (!selected) return;
    setShared(null);
    fetch(`/api/friends/${selected.id}/solutions`)
      .then((r) => (r.ok ? r.json() : { solutions: [] }))
      .then((d) => setShared(d.solutions ?? []));
  }, [selected]);

  if (failed) return <p className="text-sm text-red">Couldn’t load your friends. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;

  const inviteUrl = `${window.location.origin}/friends/invite/${data.invite_token}`;
  const copy = () => navigator.clipboard.writeText(inviteUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  const resetLink = async () => {
    if (!window.confirm('Make a new invite link? Links you already sent stop working; friends you have stay friends.')) return;
    const res = await fetch('/api/friends/invite/reset', { method: 'POST' });
    if (res.ok) setData({ ...data, invite_token: (await res.json()).invite_token });
  };
  const remove = async (f: Friend) => {
    if (!window.confirm(`Remove ${f.name} from your friends? You’ll stop seeing each other’s friends-only approaches.`)) return;
    const res = await fetch(`/api/friends/${f.id}`, { method: 'DELETE' });
    if (res.ok) {
      if (selected?.id === f.id) setSelected(null);
      load();
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <header>
        <h1 className="page-title">Friends</h1>
        <p className="text-sm text-ink-2 mt-1 max-w-xl">
          Friends see the approaches you set to <strong className="font-medium text-ink">Friends</strong> or Public, and you see theirs, including how they solved the problems you solved.
        </p>
      </header>

      <FriendsActivity hasFriends={data.friends.length > 0} />

      <section className="sheet p-5 sm:p-6 space-y-3">
        <h2 className="section-title">Invite a friend</h2>
        <p className="text-sm text-ink-2">Send this link to a friend. When they open it while signed in, you become friends.</p>
        <div className="flex flex-wrap gap-2">
          <input className="input flex-1 min-w-[14rem] font-mono text-[13px]" value={inviteUrl} readOnly aria-label="Your invite link" onFocus={(e) => e.target.select()} />
          <button className="btn-primary" onClick={copy}>
            {copied ? <><Check className="w-4 h-4" /> Copied</> : <><Copy className="w-4 h-4" /> Copy link</>}
          </button>
          <button className="btn-ghost" onClick={resetLink} title="Links you already sent stop working">
            <RefreshCw className="w-4 h-4" /> New link
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="section-title">{data.friends.length === 1 ? '1 friend' : `${data.friends.length} friends`}</h2>
        {data.friends.length === 0 ? (
          <p className="sheet p-6 text-sm text-ink-2">No friends yet. Send your invite link to someone you practice with.</p>
        ) : (
          <ul className="sheet divide-y divide-line">
            {data.friends.map((f) => (
              <li key={f.id} className={`flex items-center gap-3 px-4 py-3 ${selected?.id === f.id ? 'bg-blue/5' : ''}`}>
                <span className="w-8 h-8 shrink-0 rounded-full bg-blue/15 text-blue text-sm font-semibold inline-flex items-center justify-center uppercase">{f.name.charAt(0)}</span>
                <button className="flex-1 min-w-0 text-left" onClick={() => setSelected(f)} aria-pressed={selected?.id === f.id}>
                  <span className="block font-medium truncate">{f.name}</span>
                  <span className="block text-xs text-ink-2">{f.shared_count === 1 ? '1 approach shared' : `${f.shared_count} approaches shared`}</span>
                </button>
                <button className="btn-ghost btn-sm text-red hover:text-red" onClick={() => remove(f)} aria-label={`Remove ${f.name}`}>
                  <UserMinus className="w-4 h-4" /> Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section className="space-y-3" aria-live="polite">
          <h2 className="section-title">Shared by {selected.name}</h2>
          {!shared ? (
            <Loader2 className="w-5 h-5 animate-spin text-ink-3" />
          ) : shared.length === 0 ? (
            <p className="text-sm text-ink-2">{selected.name} hasn’t shared any approaches with friends yet.</p>
          ) : (
            <ul className="sheet divide-y divide-line">
              {shared.map((s) => (
                <li key={s.solution_id}>
                  <button className="w-full flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left hover:bg-sheet-2" onClick={() => openProblem(s.problem_id)}>
                    <span className="w-12 shrink-0 font-mono text-[13px] text-ink-3">{s.leetcode_number ?? '—'}</span>
                    <span className="flex-1 min-w-[10rem]">
                      <span className="block text-sm font-medium">{s.title}</span>
                      <span className="block text-xs text-ink-2">{solutionLabel(s)}</span>
                    </span>
                    <ComplexityBadge label="Time" value={s.time_complexity} />
                    <DifficultyBadge difficulty={s.difficulty} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
