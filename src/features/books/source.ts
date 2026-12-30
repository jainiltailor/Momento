/** Photos for book pages: a small cache for previews, one full decode at a time for print. */
import { onStartOver } from '../../app/session.ts';
import type { CropRect } from '../../lib/render/crop.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { onShed } from '../../lib/memory.ts';
import { previewsBusy } from '../../lib/previewQueue.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { decodeScaled } from '../analysis/decode.ts';
import type { MediaItem } from '../media/types.ts';
import { facesOf } from '../stamps/engine.ts';
import { photoCrop } from '../stamps/geometry.ts';

const cache = new SourceCache(lowMemoryDevice() ? 6 : 16);
const PREVIEW_MOST = 1280;

/** Hands over the photo with the part that fills a `w` × `h` box, faces kept in. */
export async function withPhoto(
  item: MediaItem,
  w: number,
  h: number,
  draw: (photo: ImageBitmap, crop: CropRect) => void,
): Promise<void> {
  const iw = item.width || w;
  const ih = item.height || h;
  const want = Math.max(256, Math.max(iw, ih) * Math.max(w / iw, h / ih));
  const big = want > PREVIEW_MOST;
  const photo = big
    ? await decodeScaled(item.blob, iw, ih, Math.min(want, lowMemoryDevice() ? 4096 : 6000))
    : (await cache.get(item, want, null)).bitmap;
  try {
    draw(photo, photoCrop(photo.width, photo.height, w / h, facesOf(item.id), null, 1));
  } finally {
    if (big) photo.close();
  }
}

onShed(() => {
  if (!previewsBusy()) cache.release();
});
onStartOver(() => cache.release());
