/**
 * A subject mask without any model: what stands out from the photo's edges.
 * Colours along the border (sky, walls, the ground) are taken as background;
 * pixels far from all of them, in the biggest blob nearest the middle, are the
 * subject. Good for a temple against the sky, a plate on a table or a person
 * on a plain wall; the models do better on busy scenes. Pure and quick
 * (about 160 px across).
 */
import type { Mask } from './cutout.worker.ts';

export function saliencyMask(rgba: ArrayLike<number>, w: number, h: number): Mask | null {
  const n = w * h;
  if (n < 64) return null;
  // Background colours: a sample of the top and side edges.
  const ring = Math.max(1, Math.round(Math.min(w, h) * 0.06));
  const bg: Array<[number, number, number]> = [];
  const stepB = Math.max(1, Math.floor((2 * (w + h)) / 48));
  let k = 0;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      // The top and the sides: subjects often stand on the bottom edge.
      if (x >= ring && x < w - ring && y >= ring) continue;
      if (y >= h - ring && x >= ring && x < w - ring) continue;
      if (k++ % stepB) continue;
      const i = (y * w + x) * 4;
      bg.push([rgba[i]!, rgba[i + 1]!, rgba[i + 2]!]);
    }
  if (bg.length === 0) return null;
  // Distance of each pixel to its nearest background colour.
  const dist = new Float32Array(n);
  let max = 1;
  for (let p = 0; p < n; p += 1) {
    const r = rgba[p * 4]!;
    const g = rgba[p * 4 + 1]!;
    const b = rgba[p * 4 + 2]!;
    let best = Infinity;
    for (const c of bg) {
      const dr = r - c[0];
      const dg = g - c[1];
      const db = b - c[2];
      const d = 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
      if (d < best) best = d;
    }
    const d = Math.sqrt(best);
    dist[p] = d;
    if (d > max) max = d;
  }
  // Otsu's threshold on the distances.
  const bins = new Uint32Array(64);
  for (let p = 0; p < n; p += 1) bins[Math.min(63, Math.floor((dist[p]! / max) * 64))]! += 1;
  let sum = 0;
  for (let i = 0; i < 64; i += 1) sum += i * bins[i]!;
  let sumB = 0;
  let wB = 0;
  let bestT = 8;
  let bestVar = -1;
  for (let i = 0; i < 64; i += 1) {
    wB += bins[i]!;
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += i * bins[i]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) ** 2;
    if (v > bestVar) {
      bestVar = v;
      bestT = i;
    }
  }
  const cut = Math.max(((bestT + 0.5) / 64) * max, 18);
  const fg = new Uint8Array(n);
  for (let p = 0; p < n; p += 1) fg[p] = dist[p]! > cut ? 1 : 0;
  // Keep the biggest blob, favouring the middle of the frame.
  const label = new Int32Array(n).fill(-1);
  let bestBlob = -1;
  let bestScore = 0;
  const stack: number[] = [];
  let id = 0;
  for (let p = 0; p < n; p += 1) {
    if (!fg[p] || label[p]! >= 0) continue;
    let size = 0;
    let cx = 0;
    let cy = 0;
    stack.push(p);
    label[p] = id;
    while (stack.length) {
      const q = stack.pop()!;
      size += 1;
      const x = q % w;
      const y = (q / w) | 0;
      cx += x;
      cy += y;
      const next = [
        x > 0 ? q - 1 : -1,
        x < w - 1 ? q + 1 : -1,
        y > 0 ? q - w : -1,
        y < h - 1 ? q + w : -1,
      ];
      for (const r of next)
        if (r >= 0 && fg[r] && label[r]! < 0) {
          label[r] = id;
          stack.push(r);
        }
    }
    const dx = cx / size / w - 0.5;
    const dy = cy / size / h - 0.5;
    const score = size * (1.2 - Math.min(1, Math.hypot(dx, dy) * 1.6));
    if (score > bestScore) {
      bestScore = score;
      bestBlob = id;
    }
    id += 1;
  }
  if (bestBlob < 0) return null;
  // Fill holes: background pixels not reachable from the border belong to the subject.
  const outside = new Uint8Array(n);
  for (let p = 0; p < n; p += 1) {
    const x = p % w;
    const y = (p / w) | 0;
    if ((x === 0 || y === 0 || x === w - 1) && label[p] !== bestBlob) {
      outside[p] = 1;
      stack.push(p);
    }
  }
  while (stack.length) {
    const q = stack.pop()!;
    const x = q % w;
    const y = (q / w) | 0;
    const next = [
      x > 0 ? q - 1 : -1,
      x < w - 1 ? q + 1 : -1,
      y > 0 ? q - w : -1,
      y < h - 1 ? q + w : -1,
    ];
    for (const r of next)
      if (r >= 0 && !outside[r] && label[r] !== bestBlob) {
        outside[r] = 1;
        stack.push(r);
      }
  }
  let alpha: Uint8Array = new Uint8Array(n);
  let count = 0;
  for (let p = 0; p < n; p += 1)
    if (!outside[p]) {
      alpha[p] = 255;
      count += 1;
    }
  const cover = count / n;
  if (cover < 0.02 || cover > 0.8) return null;
  // Soft edges: two passes of a small box blur.
  for (let pass = 0; pass < 2; pass += 1) alpha = boxBlur(alpha, w, h);
  return { width: w, height: h, alpha };
}

function boxBlur(a: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(a.length);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let s = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          s += a[yy * w + xx]!;
          c += 1;
        }
      out[y * w + x] = Math.round(s / c);
    }
  return out;
}
