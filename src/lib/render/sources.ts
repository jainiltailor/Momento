import { decodeScaled } from '../../features/analysis/decode.ts';
import type { FaceBox } from '../../features/analysis/faces.ts';
import { pictureKey } from '../../features/media/changed.ts';
import type { MediaItem } from '../../features/media/types.ts';
import type { Mask } from '../../features/cutout/cutout.worker.ts';

export interface RenderSource {
  bitmap: ImageBitmap;
  faces: FaceBox[] | null;
  /** The subject's mask, when one was made (see features/cutout). */
  mask?: Mask;
}

/**
 * Decoded photos at the size a render needs. Keeps a few recent decodes so
 * re-rendering after an edit is quick; `release()` frees them all.
 */
export class SourceCache {
  private cache = new Map<string, ImageBitmap>();
  constructor(private readonly maxEntries = 24) {}

  async get(item: MediaItem, longSide: number, faces: FaceBox[] | null): Promise<RenderSource> {
    // Round up to steps so small size changes reuse a decode.
    const target = Math.min(
      Math.max(item.width, item.height) || longSide,
      Math.ceil(longSide / 256) * 256,
    );
    const key = `${pictureKey(item)}@${target}`;
    let bitmap = this.cache.get(key);
    if (!bitmap) {
      bitmap = await decodeScaled(item.blob, item.width, item.height, target);
      this.cache.set(key, bitmap);
      while (this.cache.size > this.maxEntries) {
        const [oldKey, old] = this.cache.entries().next().value as [string, ImageBitmap];
        old.close();
        this.cache.delete(oldKey);
      }
    } else {
      // Refresh recency.
      this.cache.delete(key);
      this.cache.set(key, bitmap);
    }
    return { bitmap, faces };
  }

  release() {
    for (const b of this.cache.values()) b.close();
    this.cache.clear();
  }
}
