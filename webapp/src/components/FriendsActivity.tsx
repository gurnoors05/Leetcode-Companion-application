import { useCallback, useEffect, useState } from 'react';
import { Flame, Check, Loader2, Repeat2 } from 'lucide-react';
import { dayKey, parseDay } from '@/lib/dates';

interface BoardRow { user_id: number; name: string; is_me: boolean; streak: number; week_solved: number; weekly_goal: number }
interface FeedItem { user_id: number; name: string; is_me: boolean; kind: 'solved' | 'reviewed'; day: string; count: number; patterns?: { name: string; count: number }[] }
interface Activity { week_start: string; feed: FeedItem[]; board: BoardRow[]; together: number; me: { weekly_goal: number; share_activity: boolean } }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function dayLabel(day: string, today: string) {
  if (day === today) return 'Today';
  const yesterday = dayKey(new Date(parseDay(today).getTime() - 86400000));
  if (day === yesterday) return 'Yesterday';
  return parseDay(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function sentence(item: FeedItem) {
  const who = item.is_me ? 'You' : item.name;
  if (item.kind === 'reviewed') return `${who} did ${plural(item.count, 'review')}`;
  // “3 Graph problems” only when every one of them used that pattern
  const only = item.patterns?.length === 1 && item.patterns[0].count === item.count ? `${item.patterns[0].name} ` : '';
  return `${who} solved ${item.count} ${only}${item.count === 1 ? 'problem' : 'problems'}`;
}

/** Weekly goals, streak leaderboard and the activity feed for you and your friends. */
export default function FriendsActivity({ hasFriends }: { hasFriends: boolean }) {
  const [data, setData] = useState<Activity | null>(null);
  const [failed, setFailed] = useState(false);
  const [goal, setGoal] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const today = dayKey(new Date());

  const load = useCallback(() => {
    fetch(`/api/friends/activity?today=${today}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: Activity) => {
        setData(d);
        setGoal(String(d.me.weekly_goal));
      })
      .catch(() => setFailed(true));
  }, [today]);
  useEffect(load, [load]);

  const saveSocial = async (body: { weekly_goal?: number; share_activity?: boolean }) => {
    const res = await fetch('/api/settings/social', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) load();
  };

  if (failed) return <p className="text-sm text-red">Couldn’t load this week’s activity. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-ink-3" /></div>;

  const goalValue = Number(goal);
  const goalValid = Number.isInteger(goalValue) && goalValue >= 1 && goalValue <= 100;

  return (
    <div className="space-y-6">
      <section className="sheet p-5 sm:p-6 space-y-4" aria-labelledby="week-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="week-title" className="section-title">This week</h2>
          <p className="text-sm text-ink-2">
            Since {parseDay(data.week_start).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
            {hasFriends && <>. Together: <strong className="text-ink">{plural(data.together, 'problem')}</strong></>}
          </p>
        </div>

        <ol className="divide-y divide-line">
          {data.board.map((p, i) => {
            const met = p.week_solved >= p.weekly_goal;
            return (
              <li key={p.user_id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ${p.is_me ? 'bg-blue/5 -mx-2 px-2 rounded-md' : ''}`}>
                <span className="w-5 text-sm tabular-nums text-ink-3">{i + 1}</span>
                <span className="w-8 h-8 shrink-0 rounded-full bg-blue/15 text-blue text-sm font-semibold inline-flex items-center justify-center uppercase">{p.name.charAt(0)}</span>
                <span className="flex-1 min-w-[7rem] font-medium truncate">{p.name}</span>
                <span className="inline-flex items-center gap-1 text-sm tabular-nums w-20" title="Practice streak: days in a row with any activity">
                  <Flame className={`w-4 h-4 ${p.streak > 0 ? 'text-amber' : 'text-ink-3'}`} aria-hidden="true" />
                  {plural(p.streak, 'day')}
                </span>
                <span className="w-full sm:w-48 flex items-center gap-2" title={`${p.week_solved} of ${p.weekly_goal} problems this week`}>
                  <span className="flex-1 h-2 rounded-full bg-sheet-2 overflow-hidden" aria-hidden="true">
                    <span className={`block h-full rounded-full ${met ? 'bg-green' : 'bg-blue'}`} style={{ width: `${Math.min(100, (p.week_solved / p.weekly_goal) * 100)}%` }} />
                  </span>
                  <span className="text-xs tabular-nums text-ink-2 w-14 text-right">
                    {met && <Check className="inline w-3.5 h-3.5 text-green mr-0.5" aria-label="Goal met" />}
                    {p.week_solved}/{p.weekly_goal}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-line pt-4">
          <form
            className="flex items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!goalValid) return;
              setSavingGoal(true);
              await saveSocial({ weekly_goal: goalValue });
              setSavingGoal(false);
            }}
          >
            <div>
              <label className="field-label" htmlFor="weekly-goal">Your weekly goal (problems)</label>
              <input id="weekly-goal" type="number" min={1} max={100} className="input !w-24" value={goal} onChange={(e) => setGoal(e.target.value)} />
            </div>
            <button className="btn-secondary" disabled={!goalValid || goalValue === data.me.weekly_goal || savingGoal}>
              {savingGoal && <Loader2 className="w-4 h-4 animate-spin" />} Save goal
            </button>
          </form>
          <label className="flex items-center gap-2 text-sm text-ink-2 pb-2">
            <input type="checkbox" className="w-4 h-4 accent-[rgb(var(--blue))]" checked={data.me.share_activity} onChange={(e) => saveSocial({ share_activity: e.target.checked })} />
            Show my activity to friends (counts and pattern names only)
          </label>
        </div>
      </section>

      <section className="space-y-2" aria-labelledby="feed-title">
        <h2 id="feed-title" className="section-title">Activity</h2>
        {data.feed.length === 0 ? (
          <p className="sheet p-6 text-sm text-ink-2">Nothing in the last two weeks yet. Solve something and it shows up here{hasFriends ? ' for your friends too' : ''}.</p>
        ) : (
          <ul className="sheet divide-y divide-line">
            {data.feed.map((item, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="w-24 shrink-0 text-xs text-ink-3">{dayLabel(item.day, today)}</span>
                {item.kind === 'reviewed' && <Repeat2 className="w-4 h-4 text-ink-3 shrink-0" aria-hidden="true" />}
                <span className={`text-sm ${item.is_me ? 'text-ink-2' : 'font-medium'}`}>{sentence(item)}</span>
                {item.kind === 'solved' && !(item.patterns?.length === 1 && item.patterns[0].count === item.count) && (
                  <span className="flex flex-wrap gap-1">
                    {item.patterns!.slice(0, 4).map((p) => <span key={p.name} className="chip">{p.name}{p.count > 1 && ` ×${p.count}`}</span>)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
