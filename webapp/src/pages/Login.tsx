import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/auth';
import AuthLayout from '@/components/AuthLayout';
import { GithubIcon } from '@/components/BrandIcons';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Only an in-app path, never another site
  const wanted = (location.state as { from?: unknown } | null)?.from;
  const from = typeof wanted === 'string' && wanted.startsWith('/') && !wanted.startsWith('//') ? wanted : '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  if (!loading && user) return <Navigate to={from} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLogin && password !== confirm) return setError('The passwords don’t match.');
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (isLogin ? 'Sign-in failed.' : 'Couldn’t create the account.'));
      // Hand the session to the Chrome extension
      if (data.token) window.postMessage({ type: 'LC_AUTH_TOKEN', token: data.token }, '*');
      await refresh(); // pick up the new session cookie
      navigate(from, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold">{isLogin ? 'Sign in' : 'Create your account'}</h1>
      <p className="text-sm text-ink-2 mt-1.5">
        {isLogin ? 'Pick up where you left off.' : 'Your library, reviews and mistake log, in one place.'}
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <div>
          <label className="field-label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
        </div>
        <div>
          <label className="field-label" htmlFor="password">Password</label>
          <input
            id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? undefined : 6}
          />
        </div>
        {!isLogin && (
          <div>
            <label className="field-label" htmlFor="confirm">Confirm password</label>
            <input id="confirm" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
          </div>
        )}
        {error && <p className="text-sm text-red" role="alert">{error}</p>}
        <button type="submit" className="btn-primary w-full h-10" disabled={busy}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {isLogin ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <div className="flex items-center gap-3 my-6 text-xs text-ink-3">
        <span className="flex-1 h-px bg-line" /> or <span className="flex-1 h-px bg-line" />
      </div>
      {/* Full-page navigation: the server redirects to GitHub's OAuth screen */}
      <a href="/api/auth/github" className="btn-secondary w-full h-10">
        <GithubIcon /> Continue with GitHub
      </a>

      <p className="text-sm text-ink-2 mt-8">
        {isLogin ? 'New here? ' : 'Already have an account? '}
        <Link to={isLogin ? '/register' : '/login'} state={location.state} className="link font-medium">
          {isLogin ? 'Create an account' : 'Sign in'}
        </Link>
      </p>
    </AuthLayout>
  );
}

export default function Login() {
  return <AuthForm mode="login" />;
}
