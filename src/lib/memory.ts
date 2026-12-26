/**
 * Free what can be rebuilt when Momento goes to the background.
 *
 * Phones kill a background tab that uses a lot of memory and reload it
 * when you come back. Choosing a song (or photos) opens the phone's own
 * picker, and finding a free song opens another tab: both send Momento to
 * the background. As nothing is stored, a reload loses everything, so just
 * before that happens Momento lets go of what it can make again: decoded
 * photos, the AI helpers and their workers. They load again when needed.
 */
type Shed = () => void | Promise<void>;
const shedders = new Set<Shed>();

/** Register something that can be freed; returns a function that unregisters it. */
export function onShed(fn: Shed): () => void {
  shedders.add(fn);
  return () => shedders.delete(fn);
}

let shedding: Promise<void> | null = null;

/** Free everything registered (once at a time). */
export function shedMemory(): Promise<void> {
  shedding ??= (async () => {
    for (const fn of [...shedders]) {
      try {
        await fn();
      } catch (err) {
        console.warn('Could not free memory', err);
      }
    }
  })().finally(() => {
    shedding = null;
  });
  return shedding;
}

/** A tap that will open a file picker or a new tab: the page is about to go to the background. */
function leavesThePage(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input[type="file"]')) return true;
  const label = target.closest('label');
  if (label?.querySelector('input[type="file"]')) return true;
  if (label?.htmlFor && document.getElementById(label.htmlFor)?.matches('input[type="file"]'))
    return true;
  return !!target.closest('a[target="_blank"]');
}

let installed = false;

/** Free memory whenever Momento is hidden, and just before a picker or a new tab opens. */
export function installMemoryShedding(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void shedMemory();
  });
  window.addEventListener('pagehide', () => void shedMemory());
  document.addEventListener(
    'click',
    (e) => {
      if (leavesThePage(e.target)) void shedMemory();
    },
    true,
  );
}
