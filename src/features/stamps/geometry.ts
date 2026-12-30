import type { FaceBox } from '../analysis/faces.ts';
import { faceAwareCrop, type CropRect } from '../../lib/render/crop.ts';

/** Repeatable random numbers: a stamp draws the same every time, at any size. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The cut edge of a stamp: half-round holes, a quarter hole at each corner,
 * and teeth that tore a little unevenly. Points run clockwise.
 */
export function edgePoints(
  width: number,
  height: number,
  pitch: number,
  seed: number,
): Array<[number, number]> {
  const r = rng(seed);
  const nx = Math.round(width / pitch);
  const ny = Math.round(height / pitch);
  const R = pitch * 0.335;
  const STEPS = 14;
  const out: Array<[number, number]> = [];
  const sides: Array<[number, (t: number, d: number) => [number, number]]> = [
    [nx, (t, d) => [t, d]],
    [ny, (t, d) => [width - d, t]],
    [nx, (t, d) => [width - t, height - d]],
    [ny, (t, d) => [d, height - t]],
  ];
  for (const [n, at] of sides) {
    for (let i = 0; i < n; i += 1) {
      const a = i * pitch;
      const b = (i + 1) * pitch;
      const ra = R * (0.97 + r() * 0.06);
      const rb = R * (0.97 + r() * 0.06);
      const tear = r() < 0.16 ? r() * pitch * 0.09 : r() * pitch * 0.02;
      // The corner's quarter hole was drawn at the end of the side before.
      if (i > 0)
        for (let k = 0; k <= STEPS; k += 1) {
          const g = ((k / STEPS) * Math.PI) / 2;
          const q = ra * (1 + (r() - 0.5) * 0.03);
          out.push(at(a + q * Math.sin(g), q * Math.cos(g)));
        }
      const from = a + (i > 0 ? ra : R * 1.03);
      const len = b - rb - from;
      for (let k = 1; k < 12; k += 1)
        out.push(
          at(from + (len * k) / 12, tear * Math.sin((k / 12) * Math.PI) + r() * pitch * 0.022),
        );
      for (let k = 0; k <= STEPS; k += 1) {
        const g = (Math.PI / 2) * (1 - k / STEPS);
        const q = rb * (1 + (r() - 0.5) * 0.03);
        out.push(at(b - q * Math.sin(g), q * Math.cos(g)));
      }
    }
  }
  return out;
}

/** The part of the photo that shows in a window, with the user's position and zoom. */
export function photoCrop(
  srcW: number,
  srcH: number,
  aspect: number,
  faces: readonly FaceBox[] | null | undefined,
  position: { x: number; y: number } | null,
  zoom: number,
): CropRect {
  const base = faceAwareCrop(srcW, srcH, aspect, faces);
  const z = Math.max(1, zoom);
  if (z === 1 && !position) return base;
  const sw = base.sw / z;
  const sh = base.sh / z;
  const freeX = Math.max(0, srcW - sw);
  const freeY = Math.max(0, srcH - sh);
  const sx = position
    ? freeX * position.x
    : Math.min(freeX, Math.max(0, base.sx + (base.sw - sw) / 2));
  const sy = position
    ? freeY * position.y
    : Math.min(freeY, Math.max(0, base.sy + (base.sh - sh) / 2));
  return { sx, sy, sw, sh };
}

export type Sharpness = '4k' | 'enlarged' | 'low';

/** How honest "4K" is for a photo: source pixels behind each printed pixel. */
export function sharpness(cropLong: number, windowLong: number): Sharpness {
  const ratio = cropLong / windowLong;
  if (ratio >= 0.75) return '4k';
  return ratio >= 0.33 ? 'enlarged' : 'low';
}

export const SHARPNESS_LABEL: Record<Sharpness, string> = {
  '4k': '4K',
  enlarged: 'Enlarged to 4K',
  low: 'Low-quality original',
};
