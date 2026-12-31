import {
  canvasToBlob,
  context2d,
  createCanvas,
  fitWithin,
  releaseCanvas,
  type Drawable,
} from '../../lib/canvas.ts';
import { lowMemoryDevice } from '../../lib/device.ts';

/**
 * Phones decode a photo at its full size even when a small one is asked for:
 * 48 MB for 12 megapixels, 190 MB for 48. A page of six photos could ask for
 * all of that at once, and the browser reloads the tab. So on phones only
 * one photo is decoded at a time, and everything small is made from a
 * working copy instead of the original.
 */
const COPY_SIDE = 1600;
const copies = new WeakMap<Blob, Promise<Blob | null>>();
let last: Promise<unknown> = Promise.resolve();

/** On phones, one after another; elsewhere at once. */
export function inTurn<T>(job: () => Promise<T>): Promise<T> {
  if (!lowMemoryDevice()) return job();
  const next = last.then(job, job);
  last = next.catch(() => undefined);
  return next;
}

async function makeCopy(source: Drawable, w: number, h: number): Promise<Blob> {
  const { width, height } = fitWithin(w, h, COPY_SIDE);
  const canvas = createCanvas(width, height);
  try {
    context2d(canvas).drawImage(source, 0, 0, width, height);
    return await canvasToBlob(canvas, 'image/jpeg', 0.9);
  } finally {
    releaseCanvas(canvas);
  }
}

/** While a photo is open anyway (reading it in), keep a working copy of it. Phones only. */
export async function keepCopy(blob: Blob, source: Drawable, w: number, h: number): Promise<void> {
  if (!lowMemoryDevice() || !worthCopying(blob, w, h)) return;
  const copy = await makeCopy(source, w, h).catch(() => null);
  if (copy) copies.set(blob, Promise.resolve(copy));
}

/** Small photos are fine as they are, and see-through ones would lose that. */
const worthCopying = (blob: Blob, w: number, h: number) =>
  Math.max(w, h) > COPY_SIDE * 1.25 && blob.type !== 'image/png' && blob.type !== 'image/webp';

/** What to decode for a picture this large: the working copy when it is large enough. */
async function sourceFor(blob: Blob, w: number, h: number, max: number): Promise<Blob> {
  if (max > COPY_SIDE || !lowMemoryDevice() || !worthCopying(blob, w, h)) return blob;
  let copy = copies.get(blob);
  if (!copy) {
    // Cropped photos and others not seen while reading: once, here.
    copy = (async () => {
      const full = await createImageBitmap(blob);
      try {
        return await makeCopy(full, full.width, full.height);
      } finally {
        full.close();
      }
    })().catch(() => null);
    copies.set(blob, copy);
  }
  return (await copy) ?? blob;
}

/** Decode a photo scaled so its long side is at most `max` px. */
export function decodeScaled(
  blob: Blob,
  srcW: number,
  srcH: number,
  max: number,
): Promise<ImageBitmap> {
  const { width, height } = fitWithin(srcW || max, srcH || max, max);
  return inTurn(async () => {
    const from = await sourceFor(blob, srcW, srcH, max);
    try {
      return await createImageBitmap(from, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'medium',
      });
    } catch {
      // Older browsers without resize options: decode full size, then scale.
      const full = await createImageBitmap(from);
      const canvas = createCanvas(width, height);
      context2d(canvas).drawImage(full, 0, 0, width, height);
      full.close();
      const small = await createImageBitmap(canvas);
      releaseCanvas(canvas);
      return small;
    }
  });
}
