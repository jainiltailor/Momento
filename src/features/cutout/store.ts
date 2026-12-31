import { transfer, wrap, type Remote } from 'comlink';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { decodeScaled } from '../analysis/decode.ts';
import { onPictureChanged } from '../media/changed.ts';
import { useMedia } from '../media/store.ts';
import type { CutoutWorkerApi, Mask } from './cutout.worker.ts';
import { maskCoverage } from './mask.ts';
import { saliencyMask } from './saliency.ts';
import { onShed } from '../../lib/memory.ts';

/** Masks are made on a copy this size (long side); plenty for soft edges. */
const MASK_SIDE = 1024;

interface CutoutState {
  available: boolean | null;
  /** Masks per photo id, memory only. */
  masks: Record<string, Mask>;
  busy: Record<string, boolean>;
  check: () => Promise<boolean>;
  /** True when the object model (any subject, not only people) is installed. */
  objects: () => Promise<boolean>;
  /** The subject mask of a photo, made once. */
  ensure: (itemId: string) => Promise<Mask | null>;
  /** Any subject (temple, plate, pet, person) for story effects: object model, person model, or no model. */
  subject: (itemId: string) => Promise<Mask | null>;
  /** Subject masks per photo id (null: none found), memory only. */
  subjects: Record<string, Mask | null>;
  /** Photos whose subject pages want (break out of the frame). */
  wanted: Set<string>;
  want: (ids: readonly string[]) => void;
  /** Quick check per photo (no model): does something clearly stand out? */
  quick: Record<string, boolean>;
  /** Runs the quick check on these photos. Resolves true if anything new was learned. */
  warm: (ids: readonly string[]) => Promise<boolean>;
  reset: () => void;
}

let worker: Worker | null = null;
let api: Remote<CutoutWorkerApi> | null = null;
let generation = 0;

// In the background, when no cut-out is being made: stop the worker and its model.
onShed(() => {
  if (Object.values(useCutouts.getState().busy).some(Boolean)) return;
  worker?.terminate();
  worker = null;
  api = null;
});

function getApi() {
  if (!api) {
    worker = new Worker(new URL('./cutout.worker.ts', import.meta.url), { type: 'module' });
    api = wrap<CutoutWorkerApi>(worker);
  }
  return api;
}

async function toJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.drawImage(source, 0, 0, w, h);
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}

/** The subject's mask for any picture (video frames included), not kept. */
export async function maskOf(
  source: CanvasImageSource,
  w: number,
  h: number,
  side = 384,
): Promise<Mask | null> {
  if (!(await useCutouts.getState().check())) return null;
  const k = Math.min(1, side / Math.max(w, h));
  try {
    return await getApi().mask(await toJpeg(source, Math.round(w * k), Math.round(h * k)));
  } catch (err) {
    console.error('Cut-out failed', err);
    return null;
  }
}

export const useCutouts = create<CutoutState>((set, get) => ({
  available: null,
  masks: {},
  busy: {},
  subjects: {},
  quick: {},
  wanted: new Set<string>(),
  want(ids) {
    const next = new Set(get().wanted);
    for (const id of ids) next.add(id);
    set({ wanted: next });
  },

  async warm(ids) {
    const gen = generation;
    const found: Record<string, boolean> = {};
    for (const id of ids) {
      if (get().quick[id] !== undefined || found[id] !== undefined) continue;
      const item = useMedia.getState().items.find((i) => i.id === id);
      if (!item || item.kind !== 'image') continue;
      try {
        const small = await decodeScaled(item.blob, item.width, item.height, 160);
        const c = new OffscreenCanvas(small.width, small.height);
        const cx = c.getContext('2d')!;
        cx.drawImage(small, 0, 0);
        small.close?.();
        found[id] = !!saliencyMask(
          cx.getImageData(0, 0, c.width, c.height).data,
          c.width,
          c.height,
        );
      } catch {
        found[id] = false;
      }
      if (gen !== generation) return false;
    }
    if (!Object.keys(found).length) return false;
    set((s) => ({ quick: { ...s.quick, ...found } }));
    return true;
  },

  async check() {
    const a = get().available;
    if (a !== null) return a;
    const ok = await getApi()
      .available()
      .catch(() => false);
    set({ available: ok });
    return ok;
  },

  async objects() {
    // 115 MB, and several times that while it works: phones reload the page.
    if (lowMemoryDevice()) return false;
    return getApi()
      .objectAvailable()
      .catch(() => false);
  },

  async ensure(itemId) {
    const have = get().masks[itemId];
    if (have) return have;
    if (!(await get().check())) return null;
    const item = useMedia.getState().items.find((i) => i.id === itemId);
    if (!item || item.kind !== 'image') return null;
    const gen = generation;
    set((s) => ({ busy: { ...s.busy, [itemId]: true } }));
    try {
      const bitmap = await decodeScaled(item.blob, item.width, item.height, MASK_SIDE);
      const blob = await toJpeg(bitmap, bitmap.width, bitmap.height);
      bitmap.close?.();
      const mask = await getApi().mask(transfer(blob, []));
      if (gen !== generation) return null;
      // Nearly all or nearly nothing: there's no clear person or subject to lift out.
      const cover = maskCoverage(mask.alpha);
      if (cover > 0.88 || cover < 0.01) return null;
      set((s) => ({ masks: { ...s.masks, [itemId]: mask } }));
      return mask;
    } catch (err) {
      console.error('Cut-out failed', err);
      return null;
    } finally {
      set((s) => ({ busy: { ...s.busy, [itemId]: false } }));
    }
  },

  async subject(itemId) {
    const have = get().subjects[itemId];
    if (have !== undefined) return have;
    const item = useMedia.getState().items.find((i) => i.id === itemId);
    if (!item || item.kind !== 'image') return null;
    const gen = generation;
    let mask: Mask | null = null;
    try {
      const objects = await get().objects();
      if (objects) {
        const bitmap = await decodeScaled(item.blob, item.width, item.height, MASK_SIDE);
        const blob = await toJpeg(bitmap, bitmap.width, bitmap.height);
        bitmap.close?.();
        mask = await getApi().mask(transfer(blob, []), 'object');
        const cover = maskCoverage(mask.alpha);
        if (cover > 0.88 || cover < 0.01) mask = null;
      }
      // People: the person model is sharper on hair and hands.
      if (!mask) mask = get().masks[itemId] ?? null;
      if (!mask) {
        // No model: what stands out from the photo's edges.
        const small = await decodeScaled(item.blob, item.width, item.height, 160);
        const c = new OffscreenCanvas(small.width, small.height);
        const cx = c.getContext('2d')!;
        cx.drawImage(small, 0, 0);
        small.close?.();
        const data = cx.getImageData(0, 0, c.width, c.height).data;
        mask = saliencyMask(data, c.width, c.height);
      }
    } catch (err) {
      console.error('Subject mask failed', err);
      mask = null;
    }
    if (gen !== generation) return null;
    set((s) => ({ subjects: { ...s.subjects, [itemId]: mask } }));
    return mask;
  },

  reset() {
    generation += 1;
    worker?.terminate();
    worker = null;
    api = null;
    set({ available: null, masks: {}, busy: {}, subjects: {}, quick: {}, wanted: new Set() });
  },
}));

onStartOver(() => useCutouts.getState().reset());

onPictureChanged((id) =>
  useCutouts.setState((s) => {
    const without = <T>(all: Record<string, T>) => {
      const next = { ...all };
      delete next[id];
      return next;
    };
    return { masks: without(s.masks), subjects: without(s.subjects), quick: without(s.quick) };
  }),
);
