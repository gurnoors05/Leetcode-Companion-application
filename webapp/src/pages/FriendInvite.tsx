import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Loader2, Users } from 'lucide-react';

/** Landing page of a friend's invite link: confirm before becoming friends. */
export default function FriendInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<{ name: string; is_self: boolean; already_friends: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/friends/invite/${encodeURIComponent(token ?? '')}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return setError(d.error || 'This invite link doesn’t work.');
        setInvite(d);
      })
      .catch(() => setError('Couldn’t reach the server. Check your connection.'));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    const res = await fetch(`/api/friends/invite/${encodeURIComponent(token ?? '')}/accept`, { method: 'POST' });
    if (res.ok) return navigate('/friends', { replace: true });
    setBusy(false);
    setError((await res.json().catch(() => ({}))).error || 'Couldn’t add the friend. Try again.');
  };

  return (
    <div className="max-w-md mx-auto pt-10">
      <section className="sheet p-6 sm:p-8 space-y-4 text-center">
        <span className="mx-auto w-12 h-12 rounded-full bg-blue/10 text-blue inline-flex items-center justify-center"><Users className="w-6 h-6" /></span>
        {error ? (
          <>
            <h1 className="text-xl font-semibold">Invite link not working</h1>
            <p className="text-sm text-ink-2">{error}</p>
            <Link to="/" className="btn-secondary">Go to Today</Link>
          </>
        ) : !invite ? (
          <Loader2 className="w-6 h-6 animate-spin text-ink-3 mx-auto" />
        ) : invite.is_self ? (
          <>
            <h1 className="text-xl font-semibold">This is your own invite link</h1>
            <p className="text-sm text-ink-2">Send it to a friend. When they open it, you become friends.</p>
            <Link to="/friends" className="btn-secondary">Go to Friends</Link>
          </>
        ) : invite.already_friends ? (
          <>
            <h1 className="text-xl font-semibold">You and {invite.name} are already friends</h1>
            <Link to="/friends" className="btn-secondary">Go to Friends</Link>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Add {invite.name} as a friend?</h1>
            <p className="text-sm text-ink-2">
              You’ll see the approaches each of you sets to Friends, including how {invite.name} solved the problems you solved. Nothing else is shared.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Link to="/" className="btn-ghost">Not now</Link>
              <button className="btn-primary" onClick={accept} disabled={busy}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Add friend
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
