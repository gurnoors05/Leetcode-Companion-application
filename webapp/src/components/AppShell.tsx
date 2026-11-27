import { useEffect, useState } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { Menu, Search } from 'lucide-react';
import Sidebar, { Logo } from './Sidebar';
import CommandPalette from './CommandPalette';
import Modal from './Modal';
import ProblemDetails from './ProblemDetails';
import { useLibrary } from '@/library';

// Pages that use the full canvas (their own panes) instead of the centered reading column
const FULL_BLEED = ['/graph', '/patterns'];

export default function AppShell() {
  const { pathname } = useLocation();
  const { openProblemId, openProblem, closeProblem, reload } = useLibrary();
  const [params, setParams] = useSearchParams();

  // ?open=<problem id> (the extension's “Open in Companion” link) opens that problem's panel
  useEffect(() => {
    const id = Number(params.get('open'));
    if (!id) return;
    openProblem(id);
    params.delete('open');
    setParams(params, { replace: true });
  }, [params, setParams, openProblem]);
  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fullBleed = FULL_BLEED.includes(pathname);

  return (
    <div className="h-dvh flex overflow-hidden">
      <Sidebar mobileOpen={navOpen} onClose={() => setNavOpen(false)} onSearch={() => setPaletteOpen(true)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden flex items-center gap-2 h-14 px-3 border-b border-line bg-sheet shrink-0">
          <button className="icon-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <Menu className="w-5 h-5" />
          </button>
          <Logo className="w-6 h-6" />
          <span className="flex-1 font-semibold text-[15px]">LeetCode Companion</span>
          <button className="icon-btn" onClick={() => setPaletteOpen(true)} aria-label="Search">
            <Search className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto board-dots">
          {fullBleed ? (
            <div className="h-full p-3 sm:p-4"><Outlet /></div>
          ) : (
            <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10"><Outlet /></div>
          )}
        </main>
      </div>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      {openProblemId !== null && (
        <Modal title="Problem" variant="drawer" onClose={closeProblem}>
          <ProblemDetails problemId={openProblemId} onChanged={reload} onDeleted={closeProblem} />
        </Modal>
      )}
    </div>
  );
}
