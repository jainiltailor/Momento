import { transfer, wrap, type Remote } from 'comlink';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { decodeScaled } from '../analysis/decode.ts';
import { useMedia } from '../media/store.ts';
import type { CutoutWorkerApi, Mask } from './cutout.worker.ts';
import { maskCoverage } from './mask.ts';

/** Masks are made on a copy this size (long side); plenty for soft edges. */
const MASK_SIDE = 1024;

interface CutoutState {
  available: boolean | null;
  /** Masks per photo id, memory only. */
  masks: Record<string, Mask>;
  busy: Record<string, boolean>;
  check: () => Promise<boolean>;
  /** The subject mask of a photo, made once. */
  ensure: (itemId: string) => Promise<Mask | null>;
  reset: () => void;
}

let worker: Worker | null = null;
let api: Remote<CutoutWorkerApi> | null = null;
let generation = 0;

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

  async check() {
    const a = get().available;
    if (a !== null) return a;
    const ok = await getApi()
      .available()
      .catch(() => false);
    set({ available: ok });
    return ok;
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

  reset() {
    generation += 1;
    worker?.terminate();
    worker = null;
    api = null;
    set({ available: null, masks: {}, busy: {} });
  },
}));

onStartOver(() => useCutouts.getState().reset());
