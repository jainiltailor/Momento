import { useMedia } from '../features/media/store.ts';
import { useScreen, type Screen } from './screens.ts';

/**
 * The browser's Back and Forward move between Momento's screens. Without this,
 * Back left the site, and with it everything the visitor had added. The address
 * stays the same: a screen can't be opened from a link, as nothing is stored.
 */
interface Entry {
  momento?: Screen;
}

/** The screen to show for a history entry: without photos, the later screens have nothing to show. */
export function screenFor(entry: Entry | null, hasMedia: boolean): Screen {
  const screen = entry?.momento ?? 'home';
  return hasMedia || screen === 'home' ? screen : 'library';
}

export function connectHistory(): () => void {
  let moving = false;
  const enter = (screen: Screen, how: 'pushState' | 'replaceState') =>
    window.history[how]({ momento: screen } satisfies Entry, '');
  enter(useScreen.getState().screen, 'replaceState');

  const stop = useScreen.subscribe((s, before) => {
    if (s.screen !== before.screen && !moving) enter(s.screen, 'pushState');
  });

  const onPop = (e: PopStateEvent) => {
    // A window is open (crop, full screen): Back closes that and stays on the screen.
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) {
      dialog.close();
      enter(useScreen.getState().screen, 'pushState');
      return;
    }
    const wanted = e.state as Entry | null;
    const screen = screenFor(wanted, useMedia.getState().items.length > 0);
    if (screen !== (wanted?.momento ?? 'home')) enter(screen, 'replaceState');
    moving = true;
    useScreen.getState().go(screen);
    moving = false;
  };
  window.addEventListener('popstate', onPop);
  return () => {
    stop();
    window.removeEventListener('popstate', onPop);
  };
}
