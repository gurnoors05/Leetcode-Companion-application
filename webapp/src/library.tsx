import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { LibraryData } from './types';

// The signed-in user's library (problems, activity, pattern stats), shared by Today, Problems,
// Review, Mistakes and the command palette. Also owns which problem's details panel is open.
interface Library {
  data: LibraryData | null;
  failed: boolean;
  reload: () => Promise<void>;
  openProblemId: number | null;
  openProblem: (id: number) => void;
  closeProblem: () => void;
}

const LibraryContext = createContext<Library | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<LibraryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [openProblemId, setOpenProblemId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <LibraryContext.Provider
      value={{ data, failed, reload, openProblemId, openProblem: setOpenProblemId, closeProblem: () => setOpenProblemId(null) }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}

export { dayKey, isDue } from './lib/dates';
