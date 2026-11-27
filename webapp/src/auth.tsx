import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

// unknown: the auth check failed for a reason other than "not logged in" (API down, 5xx)
type AuthState = { user: any | null; token: string; loading: boolean; unknown: boolean };
type Auth = AuthState & { refresh: () => Promise<void> };

const AuthContext = createContext<Auth>({ user: null, token: '', loading: true, unknown: false, refresh: async () => {} });

// Replaces the Next.js server-side cookie read: asks the API who is logged in (HttpOnly cookie)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, token: '', loading: true, unknown: false });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setState({ user: data.user, token: data.token, loading: false, unknown: false });
      } else {
        setState({ user: null, token: '', loading: false, unknown: res.status !== 401 });
      }
    } catch {
      setState({ user: null, token: '', loading: false, unknown: true });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <AuthContext.Provider value={{ ...state, refresh }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  // Remember where they were going (e.g. a friend invite) so sign-in can bring them back
  return user ? <>{children}</> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}
