import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'lc-theme';
const EVENT = 'lc-theme-change';

function read(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // storage blocked: the theme still applies for this visit
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

// The initial class is set by the inline script in index.html (before first paint)
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read);
}
