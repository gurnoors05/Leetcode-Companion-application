import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ExternalLink } from 'lucide-react';
import ActivityHeatmap from '@/components/ActivityHeatmap';

interface AnalyticsData {
  heatmap: { dailyCounts: { date: string; count: number; level: number }[]; currentStreak: number; totalActiveDays: number };
  recentSubmissions: { id: string; title: string; titleSlug: string; timestamp: string }[];
  badges: {
    earned: { id: string; name: string; icon: string; hoverText: string }[];
    upcoming: { name: string; icon: string; progress: number }[];
  };
  difficultyProgress: Record<'easy' | 'medium' | 'hard', { total: number; solved: number }>;
}

function timeAgo(timestamp: string) {
  const seconds = Math.floor(Date.now() / 1000 - parseInt(timestamp, 10));
  const units: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [s, name] of units) {
    const n = Math.floor(seconds / s);
    if (n >= 1) return `${n} ${name}${n > 1 ? 's' : ''} ago`;
  }
  return 'just now';
}

const badgeSrc = (icon: string) => (icon.startsWith('/') ? `https://leetcode.com${icon}` : icon);

const DIFF = [
  { key: 'easy', label: 'Easy', bar: 'bg-green', text: 'text-green' },
  { key: 'medium', label: 'Medium', bar: 'bg-amber', text: 'text-amber' },
  { key: 'hard', label: 'Hard', bar: 'bg-red', text: 'text-red' },
] as const;

export default function Analytics() {
  const [state, setState] = useState<'loading' | 'no-username' | 'failed' | 'ok'>('loading');
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    fetch('/api/analytics/leetcode-activity')
      .then(async (res) => {
        if (res.status === 400 && (await res.clone().json()).error === 'USERNAME_NOT_SET') return setState('no-username');
        if (!res.ok) return setState('failed');
        setData(await res.json());
        setState('ok');
      })
      .catch(() => setState('failed'));
  }, []);

  const header = (
    <header>
      <h1 className="page-title">LeetCode stats</h1>
      <p className="text-sm text-ink-2 mt-1">Your public profile on leetcode.com: every submission, not just the ones saved here.</p>
    </header>
  );

  if (state === 'loading') return <div className="space-y-6">{header}<div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div></div>;

  if (state !== 'ok' || !data) {
    return (
      <div className="space-y-6">
        {header}
        <section className="sheet p-8 max-w-xl">
          <h2 className="text-lg font-semibold">{state === 'no-username' ? 'Add your LeetCode username' : 'Couldn’t reach LeetCode'}</h2>
          <p className="text-sm text-ink-2 mt-2 leading-relaxed">
            {state === 'no-username'
              ? 'Stats are read from your public LeetCode profile. Add your username in Settings to see them.'
              : 'LeetCode didn’t answer, or the username in Settings doesn’t exist. Check the username, then come back.'}
          </p>
          <Link to="/settings" className="btn-primary mt-5">Open Settings</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <section className="sheet p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 mb-4">
          <h2 className="section-title">Submissions</h2>
          <p className="text-sm text-ink-2"><strong className="text-ink text-base tabular-nums">{data.heatmap.currentStreak}</strong> day streak</p>
          <p className="text-sm text-ink-2"><strong className="text-ink text-base tabular-nums">{data.heatmap.totalActiveDays}</strong> active days this year</p>
        </div>
        <ActivityHeatmap data={data.heatmap.dailyCounts} unit="submissions" />
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="sheet p-5 sm:p-6">
          <h2 className="section-title mb-4">Solved by difficulty</h2>
          <ul className="space-y-4">
            {DIFF.map((d) => {
              const { solved, total } = data.difficultyProgress[d.key];
              return (
                <li key={d.key}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className={`font-medium ${d.text}`}>{d.label}</span>
                    <span className="tabular-nums"><strong className="font-semibold">{solved}</strong> <span className="text-ink-3">of {total}</span></span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-sheet-2" aria-hidden="true">
                    <div className={`h-full rounded-full ${d.bar}`} style={{ width: `${total ? (solved / total) * 100 : 0}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="sheet p-5 sm:p-6">
          <h2 className="section-title mb-3">Recent submissions</h2>
          {data.recentSubmissions.length === 0 ? (
            <p className="text-sm text-ink-2">No recent submissions.</p>
          ) : (
            <ul className="divide-y divide-line -mx-2">
              {data.recentSubmissions.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <a href={`https://leetcode.com/problems/${s.titleSlug}`} target="_blank" rel="noreferrer"
                    className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-sheet-2 text-sm">
                    <span className="flex-1 min-w-0 truncate">{s.title}</span>
                    <span className="text-xs text-ink-3 shrink-0">{timeAgo(s.timestamp)}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-ink-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {(data.badges.earned.length > 0 || data.badges.upcoming.length > 0) && (
        <section className="sheet p-5 sm:p-6">
          <h2 className="section-title mb-4">Badges</h2>
          <ul className="flex flex-wrap gap-4">
            {data.badges.earned.map((b) => (
              <li key={b.id} className="w-20 text-center">
                <img src={badgeSrc(b.icon)} alt="" className="w-14 h-14 mx-auto object-contain" title={b.hoverText} />
                <p className="text-xs mt-1.5 text-ink-2 line-clamp-2">{b.name}</p>
              </li>
            ))}
            {data.badges.upcoming.map((b) => (
              <li key={b.name} className="w-20 text-center opacity-50" title={`${b.name}: in progress`}>
                <img src={badgeSrc(b.icon)} alt="" className="w-14 h-14 mx-auto object-contain grayscale" />
                <p className="text-xs mt-1.5 text-ink-2 line-clamp-2">{b.name} <span className="sr-only">(in progress)</span></p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
