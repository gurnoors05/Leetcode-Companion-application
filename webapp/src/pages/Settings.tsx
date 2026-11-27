import { useEffect, useState } from 'react';
import { Loader2, Check, Sun, Moon } from 'lucide-react';
import { GithubIcon, LinkedinIcon } from '@/components/BrandIcons';
import { setTheme, useTheme } from '@/theme';
import BackupSection from '@/components/BackupSection';
import GithubSection from '@/components/GithubSection';

export default function Settings() {
  const theme = useTheme();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/settings/leetcode-username')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsername(d?.leetcode_username || ''))
      .finally(() => setLoading(false));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/settings/leetcode-username', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leetcode_username: username.trim() }),
      });
      if (!res.ok) throw new Error();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError('Couldn’t save the username. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <header>
        <h1 className="page-title">Settings</h1>
      </header>

      <form onSubmit={save} className="sheet p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="section-title">LeetCode profile</h2>
          <p className="text-sm text-ink-2 mt-1">Used for the LeetCode stats page. Only your public profile is read; no password needed.</p>
        </div>
        <div className="max-w-sm">
          <label className="field-label" htmlFor="lc-username">Username</label>
          <input
            id="lc-username"
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={loading ? 'Loading…' : 'your-leetcode-username'}
            disabled={loading}
            autoComplete="off"
          />
        </div>
        {error && <p className="text-sm text-red" role="alert">{error}</p>}
        <button type="submit" className="btn-primary" disabled={saving || loading}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : null}
          {saved ? 'Saved' : 'Save username'}
        </button>
      </form>

      <section className="sheet p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="section-title">Appearance</h2>
          <p className="text-sm text-ink-2 mt-1">Follows your system until you pick one.</p>
        </div>
        <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-lg bg-sheet-2 border border-line" role="radiogroup" aria-label="Theme">
          {([['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={theme === value}
              onClick={() => setTheme(value)}
              className={`inline-flex items-center gap-2 h-8 px-4 rounded-md text-sm font-medium transition-colors ${
                theme === value ? 'bg-sheet shadow-sm text-ink' : 'text-ink-2 hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </section>

      <GithubSection />

      <BackupSection />

      <section className="sheet p-5 sm:p-6">
        <h2 className="section-title">About</h2>
        <p className="text-sm text-ink-2 mt-1">LeetCode Companion is built by Gurnoor Singh.</p>
        <div className="flex gap-2 mt-3">
          <a className="btn-secondary btn-sm" href="https://github.com/gurnoors05" target="_blank" rel="noreferrer">
            <GithubIcon className="w-3.5 h-3.5" /> GitHub
          </a>
          <a className="btn-secondary btn-sm" href="https://linkedin.com/in/gurnoors05" target="_blank" rel="noreferrer">
            <LinkedinIcon className="w-3.5 h-3.5" /> LinkedIn
          </a>
        </div>
      </section>
    </div>
  );
}
