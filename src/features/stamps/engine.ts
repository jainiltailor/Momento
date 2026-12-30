/** From a library photo to a finished stamp: decoding, faces, colours, and a quiet queue for previews. */
import { onStartOver } from '../../app/session.ts';
import {
  alphaContext2d,
  canvasToBlob,
  createCanvas,
  releaseCanvas,
  type AnyCanvas,
} from '../../lib/canvas.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { onShed } from '../../lib/memory.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { decodeScaled } from '../analysis/decode.ts';
import type { FaceBox } from '../analysis/faces.ts';
import { useAnalysis } from '../analysis/store.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { borderFrom, photoInks, type BorderColors } from './colors.ts';
import { drawStamp, stampWindow } from './draw.ts';
import { hashId, photoCrop, sharpness, type Sharpness } from './geometry.ts';
import { isLandscape, LONG_4K, stampSize, type StampStyle } from './types.ts';

const cache = new SourceCache(lowMemoryDevice() ? 6 : 16);
const inkCache = new Map<string, string[]>();

export function facesOf(id: string): FaceBox[] | null {
  const r = useAnalysis.getState().results[id];
  return r?.kind === 'image' ? r.faces : null;
}

/** The photo's own colours, for Airmail borders. Read once from the small preview. */
export async function inksOf(item: MediaItem): Promise<string[]> {
  const hit = inkCache.get(item.id);
  if (hit) return hit;
  let inks: string[] = [];
  if (item.thumbUrl) {
    try {
      const bmp = await createImageBitmap(await (await fetch(item.thumbUrl)).blob());
      const c = createCanvas(48, 48);
      const ctx = alphaContext2d(c);
      ctx.drawImage(bmp, 0, 0, 48, 48);
      bmp.close();
      inks = photoInks(ctx.getImageData(0, 0, 48, 48).data);
      releaseCanvas(c);
    } catch {
      inks = [];
    }
  }
  inkCache.set(item.id, inks);
  return inks;
}

export async function borderOf(item: MediaItem, style: StampStyle): Promise<BorderColors> {
  return style.border ?? borderFrom(await inksOf(item));
}

export const landscapeOf = (item: MediaItem, style: StampStyle) =>
  isLandscape(style.shape, item.width, item.height);

/** One stamp as a canvas. The caller releases it. */
export async function renderStamp(
  item: MediaItem,
  style: StampStyle,
  label: PhotoLabel,
  long: number,
): Promise<AnyCanvas> {
  await ensureFonts();
  const border = await borderOf(item, style);
  const faces = facesOf(item.id);
  const landscape = landscapeOf(item, style);
  const big = long > 1400;
  // Enough of the photo for its window, more when zoomed in or cropped.
  const want = Math.min(big ? (lowMemoryDevice() ? 4096 : 5200) : 1600, long * 1.35 * style.zoom);
  const source = big
    ? await decodeScaled(item.blob, item.width, item.height, want)
    : (await cache.get(item, want, faces)).bitmap;
  try {
    return drawStamp({
      source,
      faces,
      label,
      style,
      border,
      landscape,
      long,
      seed: hashId(item.id),
    });
  } finally {
    if (big) source.close();
  }
}

/** Whether a 4K stamp of this photo is truly 4K. */
export function stampSharpness(item: MediaItem, style: StampStyle, label: PhotoLabel): Sharpness {
  const { width, height } = stampSize(LONG_4K, landscapeOf(item, style));
  const win = stampWindow(style, label, width, height);
  const crop = photoCrop(
    item.width,
    item.height,
    win.w / win.h,
    facesOf(item.id),
    style.position,
    style.zoom,
  );
  return sharpness(Math.max(crop.sw, crop.sh), Math.max(win.w, win.h));
}

// ---- Previews: drawn one at a time, newest request first, and only so many kept.

interface Job {
  key: string;
  run: () => Promise<Blob>;
  done: Array<(url: string | null) => void>;
}

const urls = new Map<string, string>();
const queue: Job[] = [];
let busy = false;
const KEEP = lowMemoryDevice() ? 40 : 160;

function remember(key: string, url: string) {
  urls.set(key, url);
  while (urls.size > KEEP) {
    const [old, u] = urls.entries().next().value as [string, string];
    urls.delete(old);
    // Anything still on screen has its pixels already; the URL is only needed to load.
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    for (let job = queue.pop(); job; job = queue.pop()) {
      let url: string | null = null;
      try {
        url = URL.createObjectURL(await job.run());
        remember(job.key, url);
      } catch (err) {
        console.error('Stamp preview failed', err);
      }
      for (const d of job.done) d(url);
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    busy = false;
  }
}

/** A preview by key: at once if it is known, else queued. Returns a cancel function. */
export function requestPreview(
  key: string,
  run: () => Promise<Blob>,
  done: (url: string | null) => void,
): () => void {
  const hit = urls.get(key);
  if (hit) {
    urls.delete(key);
    urls.set(key, hit);
    done(hit);
    return () => undefined;
  }
  let live = true;
  const cb = (url: string | null) => {
    if (live) done(url);
  };
  const waiting = queue.find((j) => j.key === key);
  if (waiting) waiting.done.push(cb);
  else queue.push({ key, run, done: [cb] });
  void pump();
  return () => {
    live = false;
    const i = queue.findIndex((j) => j.key === key);
    const job = queue[i];
    if (!job) return;
    job.done = job.done.filter((d) => d !== cb);
    if (!job.done.length) queue.splice(i, 1);
  };
}

export async function stampBlob(
  item: MediaItem,
  style: StampStyle,
  label: PhotoLabel,
  long: number,
  type: 'image/png' | 'image/jpeg' = 'image/png',
): Promise<Blob> {
  const canvas = await renderStamp(item, style, label, long);
  try {
    return await canvasToBlob(canvas, type, 0.93);
  } finally {
    releaseCanvas(canvas);
  }
}

export function forgetPreviews() {
  queue.length = 0;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
  inkCache.clear();
  cache.release();
}

onShed(() => {
  if (!busy) cache.release();
});
onStartOver(forgetPreviews);
