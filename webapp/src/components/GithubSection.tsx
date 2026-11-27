import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { GithubIcon } from './BrandIcons';

const RESULT: Record<string, { ok: boolean; text: string }> = {
  linked: { ok: true, text: 'GitHub connected. You can push solutions now.' },
  taken: { ok: false, text: 'That GitHub account already belongs to another LeetCode Companion account (one created with “Continue with GitHub”). Sign in with GitHub to use that account, or connect a different GitHub account here.' },
  failed: { ok: false, text: 'Couldn’t connect GitHub. Try again; if you cancelled on GitHub, nothing changed.' },
};

/** Connect GitHub to the signed-in account (needed for Push to GitHub when you signed up with email). */
export default function GithubSection() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<{ linked: boolean; username: string | null; repo: string | null; can_disconnect: boolean } | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState('');
  const result = RESULT[params.get('github') ?? ''];

  useEffect(() => {
    fetch('/api/github/status')
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const disconnect = async () => {
    if (!window.confirm('Disconnect GitHub? Pushing stops until you connect again. Files already pushed stay in your repository.')) return;
    setDisconnecting(true);
    setError('');
    const res = await fetch('/api/github/disconnect', { method: 'POST' }).catch(() => null);
    const body = await res?.json().catch(() => ({}));
    setDisconnecting(false);
    if (!res?.ok) return setError(body?.error || 'Couldn’t disconnect GitHub. Try again.');
    setStatus({ linked: false, username: null, repo: null, can_disconnect: true });
    setParams({});
  };

  return (
    <section className="sheet p-5 sm:p-6 space-y-4" id="github">
      <div>
        <h2 className="section-title">GitHub</h2>
        <p className="text-sm text-ink-2 mt-1 max-w-xl">Connect GitHub to push your solutions into a repository, organized by pattern.</p>
      </div>
      {status?.linked ? (
        <p className="text-sm flex flex-wrap items-center gap-2">
          <Check className="w-4 h-4 text-green" />
          <span>
            Connected{status.username && <> as <strong className="font-semibold">@{status.username}</strong></>}
            {status.repo ? <span className="text-ink-2">, pushing to <span className="font-mono">{status.repo}</span></span> : <span className="text-ink-2">. You’ll pick a repository on your first push.</span>}
          </span>
        </p>
      ) : (
        status && <p className="text-sm text-ink-2">Not connected.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {/* Full-page navigation: the server sends you to GitHub and back to this page */}
        <a href="/api/auth/github" className={status?.linked ? 'btn-secondary' : 'btn-primary'}>
          <GithubIcon /> {status?.linked ? 'Reconnect GitHub' : 'Connect GitHub'}
        </a>
        {status?.linked && status.can_disconnect && (
          <button className="btn-danger" onClick={disconnect} disabled={disconnecting}>
            {disconnecting && <Loader2 className="w-4 h-4 animate-spin" />} Disconnect GitHub
          </button>
        )}
      </div>
      {status?.linked && !status.can_disconnect && (
        <p className="text-xs text-ink-2">This account signs in with GitHub, so it stays connected.</p>
      )}
      {status?.linked && status.can_disconnect && (
        <p className="text-xs text-ink-2">Disconnecting removes access from this app. To also revoke it on GitHub, remove the app under GitHub Settings, Applications.</p>
      )}
      {error && <p className="text-sm text-red" role="alert">{error}</p>}
      {result && (
        <p className={`text-sm ${result.ok ? 'text-green' : 'text-red'}`} role="status">
          {result.text}{' '}
          <button className="link text-ink-2" onClick={() => setParams({})}>Dismiss</button>
        </p>
      )}
    </section>
  );
}
