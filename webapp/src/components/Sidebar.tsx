import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  CalendarCheck, Repeat2, Bug, ListChecks, FolderTree, Waypoints, BarChart3, Settings,
  Search, Sun, Moon, LogOut, PanelLeftClose, PanelLeftOpen, X, Users, Briefcase,
} from 'lucide-react';
import { useAuth } from '@/auth';
import { useLibrary, isDue } from '@/library';
import { setTheme, useTheme } from '@/theme';
import { useEscapeLayer } from '@/lib/layers';

export const NAV = [
  { group: 'Practice', items: [
    { to: '/', label: 'Today', icon: CalendarCheck },
    { to: '/review', label: 'Review', icon: Repeat2 },
    { to: '/mistakes', label: 'Mistakes', icon: Bug },
  ] },
  { group: 'Library', items: [
    { to: '/problems', label: 'Problems', icon: ListChecks },
    { to: '/oa', label: 'OA questions', icon: Briefcase },
    { to: '/patterns', label: 'Patterns', icon: FolderTree },
    { to: '/graph', label: 'Graph', icon: Waypoints },
    { to: '/friends', label: 'Friends', icon: Users },
  ] },
  { group: 'Progress', items: [
    { to: '/analytics', label: 'LeetCode stats', icon: BarChart3 },
  ] },
];

export function Logo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-blue" />
      <path d="M10 9l-4 7 4 7M22 9l4 7-4 7M18 8l-4 16" className="stroke-on-blue" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const COLLAPSE_KEY = 'lc-sidebar-collapsed';

export default function Sidebar({ mobileOpen, onClose, onSearch }: { mobileOpen: boolean; onClose: () => void; onSearch: () => void }) {
  const { user } = useAuth();
  const { data } = useLibrary();
  const theme = useTheme();
  useEscapeLayer(onClose, mobileOpen);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === 'true'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(COLLAPSE_KEY, String(collapsed)); } catch { /* ignore */ }
  }, [collapsed]);

  const dueCount = data?.problems.filter((p) => isDue(p.next_review_date)).length ?? 0;
  const name: string = user?.username || user?.email || 'You';
  // The drawer on phones always shows labels
  const slim = collapsed && !mobileOpen;

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.postMessage({ type: 'LC_AUTH_LOGOUT' }, '*');
    window.location.href = '/login';
  };

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-[rgb(10_16_28/0.45)] md:hidden" onClick={onClose} />}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 flex flex-col bg-sheet border-r border-line transition-[width,transform] duration-200
          ${slim ? 'md:w-[68px]' : 'w-64'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0 max-md:invisible'}`}
        aria-label="Main navigation"
      >
        <div className={`flex items-center h-16 px-4 gap-2.5 ${slim ? 'justify-center' : ''}`}>
          <Logo />
          {!slim && (
            <span className="flex-1 leading-tight">
              <span className="block text-[15px] font-semibold">LeetCode Companion</span>
            </span>
          )}
          <button className="icon-btn md:hidden" onClick={onClose} aria-label="Close navigation">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3">
          <button
            onClick={onSearch}
            className={`w-full flex items-center gap-2 h-9 rounded-md border border-line bg-sheet-2 text-sm text-ink-3 hover:text-ink-2 transition-colors ${slim ? 'justify-center' : 'px-3'}`}
            aria-label="Search (Ctrl+K)"
          >
            <Search className="w-4 h-4 shrink-0" />
            {!slim && (
              <>
                <span className="flex-1 text-left">Search</span>
                <span className="kbd">Ctrl K</span>
              </>
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV.map(({ group, items }) => (
            <div key={group}>
              {!slim && <p className="px-2.5 mb-1.5 text-xs font-medium text-ink-3">{group}</p>}
              <ul className="space-y-0.5">
                {items.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/'}
                      title={slim ? label : undefined}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 h-9 rounded-md text-sm transition-colors ${slim ? 'justify-center' : 'px-2.5'} ${
                          isActive ? 'bg-blue/10 text-blue font-semibold' : 'text-ink-2 hover:bg-sheet-2 hover:text-ink'
                        }`
                      }
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {!slim && <span className="flex-1">{label}</span>}
                      {to === '/review' && dueCount > 0 && (
                        <span
                          className={`${slim ? 'absolute -top-0.5 -right-0.5' : ''} min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-amber text-[11px] font-semibold text-sheet`}
                          aria-label={`${dueCount} due`}
                        >
                          {dueCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-3 space-y-1">
          <NavLink
            to="/settings"
            onClick={onClose}
            title={slim ? 'Settings' : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 h-9 rounded-md text-sm ${slim ? 'justify-center' : 'px-2.5'} ${
                isActive ? 'bg-blue/10 text-blue font-semibold' : 'text-ink-2 hover:bg-sheet-2 hover:text-ink'
              }`
            }
          >
            <Settings className="w-[18px] h-[18px]" />
            {!slim && 'Settings'}
          </NavLink>
          <div className={`flex items-center gap-2 pt-2 ${slim ? 'flex-col' : ''}`}>
            <span
              className="w-8 h-8 shrink-0 rounded-full bg-blue/15 text-blue text-sm font-semibold inline-flex items-center justify-center uppercase"
              title={name}
            >
              {name.charAt(0)}
            </span>
            {!slim && <span className="flex-1 min-w-0 truncate text-sm font-medium">{name}</span>}
            <button
              className="icon-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <button
            className="icon-btn hidden md:inline-flex w-full"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>
      </aside>
    </>
  );
}
