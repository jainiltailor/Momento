/**
 * Keeps what was made in step with the photos. Options are made from the
 * photos there were at the time, so when some are added or taken away later
 * they are made again, unless the user changed them by hand: then it's asked.
 */
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { shedMemory } from '../../lib/memory.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { useMedia, visible } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { applyFocus, useFocus } from '../people/focus.ts';

/** The modules that make options from the photos. Stamps and journal always use them as they are. */
export type Maker = 'post' | 'album' | 'image' | 'story';
export const MAKERS: Maker[] = ['post', 'album', 'image', 'story'];

interface MadeState {
  /** The photos and videos each module's options were made from. */
  from: Partial<Record<Maker, string[]>>;
  /** Being made again now. */
  busy: Partial<Record<Maker, boolean>>;
}

export const useMade = create<MadeState>(() => ({ from: {}, busy: {} }));
onStartOver(() => useMade.setState({ from: {}, busy: {} }));

const idsNow = (items: readonly MediaItem[]) =>
  applyFocus(visible(items).filter((i) => i.status === 'ready')).map((i) => i.id);

/** Called by a module when it makes its options. */
export function noteMade(module: Maker): void {
  const ids = idsNow(useMedia.getState().items);
  useMade.setState((s) => ({ from: { ...s.from, [module]: ids } }));
}

export interface PhotoChange {
  added: string[];
  removed: number;
}

export function compare(before: readonly string[], now: readonly string[]): PhotoChange | null {
  const old = new Set(before);
  const added = now.filter((id) => !old.has(id));
  const removed = before.length - (now.length - added.length);
  return added.length || removed ? { added, removed } : null;
}

/** What changed since the module made its options; null when nothing did, or files are still being read. */
export function changeSince(module: Maker): PhotoChange | null {
  const from = useMade.getState().from[module];
  const { items, pending } = useMedia.getState();
  if (!from || pending > 0 || useUnsaved.getState().pending[module] === undefined) return null;
  return compare(from, idsNow(items));
}

/** The same, for components. */
export function usePhotoChange(module: Maker): PhotoChange | null {
  useMade((s) => s.from);
  useMedia((s) => s.items);
  useMedia((s) => s.pending);
  useUnsaved((s) => s.pending);
  useFocus((s) => s.ids);
  return changeSince(module);
}

/** Why a module can't simply be made again: its own edits, or photos picked by hand. */
export async function heldBack(module: Maker): Promise<'edited' | 'picked' | null> {
  const edited = (s: { history: Record<string, unknown[]> }) =>
    Object.values(s.history).some((h) => h.length > 0);
  if (module === 'story') {
    const { useStory } = await import('../story/store.ts');
    return useStory.getState().variants.some((v) => v.history.length > 0) ? 'edited' : null;
  }
  if (module === 'post') {
    const m = await import('../post/store.ts');
    if (edited(m.usePostOutput.getState())) return 'edited';
    const s = m.usePost.getState();
    return s.answers.photos === 'manual' && s.picked.length ? 'picked' : null;
  }
  if (module === 'album') {
    const m = await import('../album/store.ts');
    if (edited(m.useAlbumOutput.getState())) return 'edited';
    const s = m.useAlbum.getState();
    return s.answers.photos === 'manual' && s.picked.length ? 'picked' : null;
  }
  const m = await import('../image/store.ts');
  if (edited(m.useImageOutput.getState())) return 'edited';
  const s = m.useImage.getState();
  return s.answers.photos === 'manual' && s.picked.length ? 'picked' : null;
}

const running = new Map<Maker, Promise<void>>();

async function again(module: Maker): Promise<void> {
  const change = changeSince(module);
  await ensureFonts();
  if (change?.added.length) {
    // New photos are checked first, so blurry ones and near-copies stay out.
    const { whenChecked } = await import('../analysis/store.ts');
    await whenChecked(change.added, 20_000);
  }
  if (module === 'story') {
    const { generateStories, useStory } = await import('../story/store.ts');
    const chosen = useStory.getState().selected;
    // The finished video has the old photos.
    useStory.getState().setMade(null);
    generateStories();
    if (chosen && useStory.getState().variants.some((v) => v.id === chosen))
      useStory.getState().select(chosen);
    return;
  }
  const { make, output } = await (async () => {
    if (module === 'post') {
      const m = await import('../post/store.ts');
      return { make: m.generatePosts, output: m.usePostOutput };
    }
    if (module === 'album') {
      const m = await import('../album/store.ts');
      return { make: m.generateAlbums, output: m.useAlbumOutput };
    }
    const m = await import('../image/store.ts');
    return { make: m.generateImages, output: m.useImageOutput };
  })();
  const chosen = output.getState().selected;
  await make();
  // Keep the option the user had chosen, now with the new photos.
  const s = output.getState();
  if (chosen && !s.selected && s.variants.some((v) => v.id === chosen)) s.select(chosen);
}

/** Make a module's options again from the photos there are now. */
export function makeAgain(module: Maker): Promise<void> {
  const going = running.get(module);
  if (going) return going;
  useMade.setState((s) => ({ busy: { ...s.busy, [module]: true } }));
  const job = again(module).finally(() => {
    running.delete(module);
    useMade.setState((s) => ({ busy: { ...s.busy, [module]: false } }));
  });
  running.set(module, job);
  return job;
}

/** Bring everything made so far up to date. Returns the modules left alone, as the user changed them. */
export async function bringUpToDate(onMake?: (module: Maker) => void): Promise<Maker[]> {
  const kept: Maker[] = [];
  for (const module of MAKERS) {
    if (!changeSince(module)) continue;
    if (await heldBack(module)) kept.push(module);
    else {
      onMake?.(module);
      await makeAgain(module);
      // On phones, let go of this one's photos before the next.
      if (lowMemoryDevice()) await shedMemory();
    }
  }
  return kept;
}

/** Stamps and journal use the new photos by themselves, but a saved file doesn't have them. */
let last = '';
useMedia.subscribe((s) => {
  if (s.pending > 0) return;
  const now = s.items.map((i) => i.id).join();
  if (now === last) return;
  last = now;
  if (!s.items.length) return;
  const { pending, mark } = useUnsaved.getState();
  for (const m of ['stamps', 'journal']) if (pending[m] === false) mark(m, true);
});
