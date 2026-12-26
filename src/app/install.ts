import { create } from 'zustand';

/** The browser's install prompt, kept until the user chooses to install. */
interface BeforeInstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  prompt: BeforeInstallPrompt | null;
  installed: boolean;
  install: () => Promise<void>;
}

export const useInstall = create<InstallState>((set, get) => ({
  prompt: null,
  installed:
    typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches,
  async install() {
    const p = get().prompt;
    if (!p) return;
    await p.prompt();
    const choice = await p.userChoice;
    set({ prompt: null, installed: choice.outcome === 'accepted' });
  },
}));

/**
 * Register the service worker (built app only, so the dev server never
 * serves stale code) and keep the install prompt for the header button.
 */
export function setupInstall() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useInstall.setState({ prompt: e as BeforeInstallPrompt });
  });
  window.addEventListener('appinstalled', () =>
    useInstall.setState({ installed: true, prompt: null }),
  );
  if (import.meta.env.PROD && 'serviceWorker' in navigator)
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    });
}

/** iPhone or iPad in a browser tab (not already added to the Home Screen). */
export function isIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);
  return ios && !standalone;
}
