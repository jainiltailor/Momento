/**
 * Pure helpers for subject masks and object removal. No canvas here, so
 * they can be tested.
 */

/** The box around the subject (alpha above `threshold`), or null when there's none. */
export function maskBounds(
  alpha: ArrayLike<number>,
  w: number,
  h: number,
  threshold = 128,
): { x: number; y: number; w: number; h: number } | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (alpha[y * w + x]! >= threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Share of the picture that is subject (0..1). */
export function maskCoverage(alpha: ArrayLike<number>): number {
  let n = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i]! >= 128) n++;
  return alpha.length ? n / alpha.length : 0;
}

/**
 * Fill the marked pixels from their surroundings (push-pull: average down a
 * pyramid of smaller copies using only known pixels, then fill back up).
 * Works well for small things on smooth backgrounds: a bin, a sign, a
 * stranger far away. `hole` is 1 where pixels should be replaced.
 */
export function inpaint(rgba: Uint8ClampedArray, w: number, h: number, hole: Uint8Array): void {
  type Level = { w: number; h: number; c: Float32Array; k: Float32Array };
  const base: Level = { w, h, c: new Float32Array(w * h * 3), k: new Float32Array(w * h) };
  for (let i = 0; i < w * h; i++) {
    if (hole[i]) continue;
    base.k[i] = 1;
    base.c[i * 3] = rgba[i * 4]!;
    base.c[i * 3 + 1] = rgba[i * 4 + 1]!;
    base.c[i * 3 + 2] = rgba[i * 4 + 2]!;
  }
  const levels: Level[] = [base];
  // Push: halve until tiny, summing colour weighted by how known each pixel is.
  while (levels.at(-1)!.w > 1 || levels.at(-1)!.h > 1) {
    const a = levels.at(-1)!;
    const bw = Math.max(1, Math.ceil(a.w / 2));
    const bh = Math.max(1, Math.ceil(a.h / 2));
    const b: Level = {
      w: bw,
      h: bh,
      c: new Float32Array(bw * bh * 3),
      k: new Float32Array(bw * bh),
    };
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        const i = y * a.w + x;
        const j = (y >> 1) * bw + (x >> 1);
        const k = a.k[i]!;
        if (!k) continue;
        b.k[j]! += k;
        b.c[j * 3]! += a.c[i * 3]! * k;
        b.c[j * 3 + 1]! += a.c[i * 3 + 1]! * k;
        b.c[j * 3 + 2]! += a.c[i * 3 + 2]! * k;
      }
    for (let j = 0; j < bw * bh; j++) {
      const k = b.k[j]!;
      if (k > 0) {
        b.c[j * 3]! /= k;
        b.c[j * 3 + 1]! /= k;
        b.c[j * 3 + 2]! /= k;
        b.k[j] = Math.min(1, k);
      }
    }
    levels.push(b);
  }
  // Pull: fill each level's unknown parts from the coarser level, blending at edges.
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l]!;
    const b = levels[l + 1]!;
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        const i = y * a.w + x;
        const k = a.k[i]!;
        if (k >= 1) continue;
        // Bilinear sample of the coarser level.
        const fx = Math.min(b.w - 1, Math.max(0, (x - 0.5) / 2));
        const fy = Math.min(b.h - 1, Math.max(0, (y - 0.5) / 2));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const x1 = Math.min(b.w - 1, x0 + 1);
        const y1 = Math.min(b.h - 1, y0 + 1);
        const tx = fx - x0;
        const ty = fy - y0;
        for (let ch = 0; ch < 3; ch++) {
          const v00 = b.c[(y0 * b.w + x0) * 3 + ch]!;
          const v10 = b.c[(y0 * b.w + x1) * 3 + ch]!;
          const v01 = b.c[(y1 * b.w + x0) * 3 + ch]!;
          const v11 = b.c[(y1 * b.w + x1) * 3 + ch]!;
          const v = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
          a.c[i * 3 + ch] = a.c[i * 3 + ch]! * k + v * (1 - k);
        }
        a.k[i] = 1;
      }
  }
  for (let i = 0; i < w * h; i++) {
    if (!hole[i]) continue;
    rgba[i * 4] = base.c[i * 3]!;
    rgba[i * 4 + 1] = base.c[i * 3 + 1]!;
    rgba[i * 4 + 2] = base.c[i * 3 + 2]!;
  }
}

/** Mark circles (x, y, r as shares of the picture) in a w x h hole map. */
export function strokesToHole(
  strokes: ReadonlyArray<{ x: number; y: number; r: number }>,
  w: number,
  h: number,
): Uint8Array {
  const hole = new Uint8Array(w * h);
  const side = Math.max(w, h);
  for (const s of strokes) {
    const cx = s.x * w;
    const cy = s.y * h;
    const r = s.r * side;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) hole[y * w + x] = 1;
  }
  return hole;
}
