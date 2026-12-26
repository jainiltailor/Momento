import { useSyncExternalStore } from 'react';

/**
 * Dark or light. Kept in memory only (Momento stores nothing), so a refresh
 * goes back to dark, the main theme. Sets <html data-theme> and the browser
 * bar colour.
 */
export type Theme = 'dark' | 'light';

const BAR: Record<Theme, string> = { dark: '#1b1f4b', light: '#ffffff' };
let current: Theme = 'dark';
const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return current;
}

export function setTheme(next: Theme): void {
  current = next;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[next]);
  }
  listeners.forEach((l) => l());
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}
