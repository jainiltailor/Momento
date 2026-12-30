/** Every stamp in 4K, in one ZIP, or a few when there are too many for one. */
import { slugify } from '../../lib/download.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { ZipBuilder } from '../../lib/zipStream.ts';
import { alphaContext2d, canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { renderStamp } from './engine.ts';
import { LONG_4K, type StampStyle } from './types.ts';

/** JPG is far smaller; PNG keeps the space between the teeth see-through. */
export type StampFormat = 'jpg' | 'png';

/** A comfortable size for one ZIP, in bytes. */
export const PART_BYTES = () => (lowMemoryDevice() ? 160 : 900) * 1024 * 1024;

/** Typical size of one 4K stamp, to say how big the download will be. */
export const TYPICAL_BYTES: Record<StampFormat, number> = {
  jpg: 4 * 1024 * 1024,
  png: 24 * 1024 * 1024,
};

const two = (n: number) => String(n).padStart(2, '0');

/** "012-nottingham-2026-05-24.jpg": in order, and easy to find again. */
export function stampFileName(index: number, label: PhotoLabel, format: StampFormat): string {
  const n = String(index + 1).padStart(3, '0');
  const place = label.place ? slugify(label.place, '') : '';
  const months = 'JanFebMarAprMayJunJulAugSepOctNovDec';
  const d = label.date;
  const date = d ? `${d.year}-${two(months.indexOf(d.month) / 3 + 1)}-${two(d.day)}` : '';
  return `${[n, place, date].filter(Boolean).join('-')}.${format}`;
}

export async function stampFile(
  item: MediaItem,
  style: StampStyle,
  label: PhotoLabel,
  format: StampFormat,
): Promise<Blob> {
  const canvas = await renderStamp(item, style, label, LONG_4K);
  try {
    if (format === 'png') return await canvasToBlob(canvas, 'image/png');
    // JPG has no see-through: white shows between the teeth.
    const ctx = alphaContext2d(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, 'image/jpeg', 0.93);
  } finally {
    releaseCanvas(canvas);
  }
}

export interface ZipPart {
  blob: Blob;
  /** 1-based. */
  part: number;
  last: boolean;
  stamps: number;
}

export interface ZipJob {
  items: readonly MediaItem[];
  styleFor: (id: string) => StampStyle;
  labelFor: (item: MediaItem) => PhotoLabel;
  format: StampFormat;
  onProgress: (done: number, total: number) => void;
  /** A finished ZIP. Drawing goes on once this resolves; false stops. */
  onPart: (part: ZipPart) => Promise<boolean>;
  signal: AbortSignal;
  maxBytes?: number;
  make?: typeof stampFile;
}

/** Draws every stamp, one at a time. Returns how many could not be drawn. */
export async function zipStamps(job: ZipJob): Promise<number> {
  const { items, signal, format } = job;
  const max = job.maxBytes ?? PART_BYTES();
  const make = job.make ?? stampFile;
  let zip = new ZipBuilder();
  let part = 1;
  let failed = 0;
  let widest = 0;
  for (const [i, item] of items.entries()) {
    if (signal.aborted) return failed;
    const label = job.labelFor(item);
    try {
      const blob = await make(item, job.styleFor(item.id), label, format);
      widest = Math.max(widest, blob.size);
      await zip.add(stampFileName(i, label, format), blob);
    } catch (err) {
      console.error('Stamp failed', item.name, err);
      failed += 1;
    }
    job.onProgress(i + 1, items.length);
    const last = i === items.length - 1;
    if (zip.count && (last || zip.bytes + widest > max)) {
      const go = await job.onPart({ blob: zip.finish(), part, last, stamps: zip.count });
      if (!go || last) return failed;
      zip = new ZipBuilder();
      part += 1;
    }
    // Let the page breathe, and phones free the last canvas.
    await new Promise((r) => setTimeout(r, 0));
  }
  return failed;
}
