import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileCode2, CornerDownLeft, Plus, Play, SunMoon, Settings } from 'lucide-react';
import { useLibrary } from '@/library';
import { setTheme } from '@/theme';
import { NAV } from './Sidebar';
import { useEscapeLayer } from '@/lib/layers';
import { DifficultyBadge } from './Badges';

type Item = { key: string; label: string; hint?: React.ReactNode; icon: React.ElementType; run: () => void };

// Ctrl/⌘+K: jump to any problem (opens its details) or page, or run a quick action.
export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data, openProblem } = useLibrary();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  useEscapeLayer(onClose);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const go = (to: string) => () => { navigate(to); onClose(); };

    const pages: Item[] = [...NAV.flatMap((g) => g.items), { to: '/settings', label: 'Settings', icon: Settings }]
      .map((p) => ({ key: p.to, label: p.label, icon: p.icon, hint: 'Page', run: go(p.to) }));
    const actions: Item[] = [
      { key: 'add', label: 'Add a problem', icon: Plus, hint: 'Action', run: go('/problems?add=1') },
      { key: 'add-oa', label: 'Add an OA question', icon: Plus, hint: 'Action', run: go('/oa?add=1') },
      { key: 'review', label: 'Start a review session', icon: Play, hint: 'Action', run: go('/review?start=1') },
      {
        key: 'theme', label: 'Switch light / dark theme', icon: SunMoon, hint: 'Action',
        run: () => { setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark'); onClose(); },
      },
    ];
    const problems: Item[] = (data?.problems ?? [])
      .filter((p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        String(p.leetcode_number ?? '') === q.replace('#', '') ||
        p.patterns.some((pat) => pat.toLowerCase().includes(q))
      )
      .slice(0, 8)
      .map((p) => ({
        key: `p${p.id}`,
        label: `${p.leetcode_number ? `${p.leetcode_number}. ` : ''}${p.title}`,
        icon: FileCode2,
        hint: <DifficultyBadge difficulty={p.difficulty} />,
        run: () => { openProblem(p.id); onClose(); },
      }));

    const match = (i: Item) => !q || i.label.toLowerCase().includes(q);
    return [...problems, ...actions.filter(match), ...pages.filter(match)];
  }, [query, data, navigate, onClose, openProblem]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); items[active]?.run(); }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh] bg-[rgb(10_16_28/0.45)]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        className="w-full max-w-xl bg-sheet border border-line rounded-xl shadow-2xl overflow-hidden animate-[pop-in_140ms_ease-out]"
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line">
          <Search className="w-[18px] h-[18px] text-ink-3" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search problems, patterns, pages…"
            className="flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-3 outline-none"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[active] ? `palette-${items[active].key}` : undefined}
          />
          <span className="kbd">Esc</span>
        </div>
        <ul id="palette-list" ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink-2">No matches for “{query}”.</li>}
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <li
                key={item.key}
                id={`palette-${item.key}`}
                data-index={i}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={item.run}
                className={`flex items-center gap-3 h-10 px-3 rounded-md cursor-pointer text-sm ${i === active ? 'bg-blue/10 text-ink' : 'text-ink-2'}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${i === active ? 'text-blue' : ''}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {typeof item.hint === 'string' ? <span className="text-xs text-ink-3">{item.hint}</span> : item.hint}
                {i === active && <CornerDownLeft className="w-3.5 h-3.5 text-ink-3" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
