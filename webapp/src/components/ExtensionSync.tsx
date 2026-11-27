import { useEffect } from 'react';
import { useAuth } from '@/auth';

export default function ExtensionSync() {
  const { token, loading, unknown } = useAuth();

  useEffect(() => {
    // Only a definite answer may change the extension's token: not while loading, not on an API outage
    if (loading || unknown) return;
    if (token) {
      // Sync the JWT to the Chrome Extension
      window.postMessage({ type: 'LC_AUTH_TOKEN', token }, '*');
    } else {
      // If logged out, remove token from extension
      window.postMessage({ type: 'LC_AUTH_LOGOUT' }, '*');
    }
  }, [token, loading, unknown]);

  return null;
}
