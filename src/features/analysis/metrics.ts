import { sceneStats, type SceneStats } from './scene.ts';

/**
 * Pure image metrics on RGBA pixel data. No DOM, so they run in a worker or
 * in tests.
 */

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface ImageMetrics {
  /**
   * Variance of the Laplacian in the sharpest part of the photo (90th
   * percentile of a 4x4 grid of tiles): higher is sharper. Using tiles means a
   * sharp subject against a plain sky still counts as sharp.
   */
  sharpness: number;
  /** Mean luminance, 0..255. */
  brightness: number;
  /** Share of pixels that are nearly black / nearly white. */
  darkClip: number;
  brightClip: number;
  /** Hasler–Süsstrunk colourfulness. */
  colorfulness: number;
  /** 64-bit difference hash as 16 hex characters. */
  hash: string;
  /** Colour cues for captions (sky, greenery, sunset, night). */
  scene: SceneStats;
}

export function toGray({ data, width, height }: Pixels): Float32Array {
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    gray[i] = 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!;
  }
  return gray;
}

export function laplacianVariance(gray: Float32Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const i = row + x;
      const v = gray[i - width]! + gray[i + width]! + gray[i - 1]! + gray[i + 1]! - 4 * gray[i]!;
      sum += v;
      sumSq += v * v;
      n += 1;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Laplacian variance of each tile in a grid x grid split, 90th percentile. */
export function tileSharpness(gray: Float32Array, width: number, height: number, grid = 4): number {
  const tw = Math.floor(width / grid);
  const th = Math.floor(height / grid);
  if (tw < 8 || th < 8) return laplacianVariance(gray, width, height);
  const values: number[] = [];
  const tile = new Float32Array(tw * th);
  for (let ty = 0; ty < grid; ty += 1) {
    for (let tx = 0; tx < grid; tx += 1) {
      for (let y = 0; y < th; y += 1) {
        const src = (ty * th + y) * width + tx * tw;
        tile.set(gray.subarray(src, src + tw), y * tw);
      }
      values.push(laplacianVariance(tile, tw, th));
    }
  }
  values.sort((a, b) => a - b);
  return values[Math.floor((values.length - 1) * 0.9)]!;
}

export function exposureStats(gray: Float32Array) {
  let sum = 0;
  let dark = 0;
  let bright = 0;
  for (const v of gray) {
    sum += v;
    if (v < 16) dark += 1;
    else if (v > 240) bright += 1;
  }
  const n = gray.length || 1;
  return { brightness: sum / n, darkClip: dark / n, brightClip: bright / n };
}

export function colorfulness({ data }: Pixels): number {
  let n = 0;
  let mRg = 0;
  let mYb = 0;
  let sRg = 0;
  let sYb = 0;
  for (let p = 0; p < data.length; p += 4) {
    const r = data[p]!;
    const g = data[p + 1]!;
    const b = data[p + 2]!;
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    n += 1;
    // Welford running mean and variance
    const dRg = rg - mRg;
    mRg += dRg / n;
    sRg += dRg * (rg - mRg);
    const dYb = yb - mYb;
    mYb += dYb / n;
    sYb += dYb * (yb - mYb);
  }
  if (n === 0) return 0;
  const std = Math.sqrt(sRg / n + sYb / n);
  const mean = Math.sqrt(mRg * mRg + mYb * mYb);
  return std + 0.3 * mean;
}

/** Area-average downscale of a grayscale image. */
export function resizeGray(
  gray: Float32Array,
  width: number,
  height: number,
  outW: number,
  outH: number,
): Float32Array {
  const out = new Float32Array(outW * outH);
  for (let oy = 0; oy < outH; oy += 1) {
    const y0 = Math.floor((oy * height) / outH);
    const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / outH));
    for (let ox = 0; ox < outW; ox += 1) {
      const x0 = Math.floor((ox * width) / outW);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / outW));
      let sum = 0;
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) sum += gray[y * width + x]!;
      out[oy * outW + ox] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** dHash: compare neighbouring cells of a 9x8 thumbnail. */
export function differenceHash(gray: Float32Array, width: number, height: number): string {
  const small = resizeGray(gray, width, height, 9, 8);
  let hex = '';
  for (let y = 0; y < 8; y += 1) {
    let byte = 0;
    for (let x = 0; x < 8; x += 1) {
      byte = (byte << 1) | (small[y * 9 + x]! > small[y * 9 + x + 1]! ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

const POPCOUNT = Array.from({ length: 16 }, (_, i) => (i.toString(2).match(/1/g) ?? []).length);

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d += POPCOUNT[parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16)]!;
  return d;
}

export function measure(pixels: Pixels): ImageMetrics {
  const gray = toGray(pixels);
  return {
    sharpness: tileSharpness(gray, pixels.width, pixels.height),
    ...exposureStats(gray),
    colorfulness: colorfulness(pixels),
    hash: differenceHash(gray, pixels.width, pixels.height),
    scene: sceneStats(pixels),
  };
}

// Thresholds tuned for a 512 px long side.
export const BLUR_THRESHOLD = 15;
const SHARP_GOOD = 1000;

export interface QualityFlags {
  blurry: boolean;
  dark: boolean;
  bright: boolean;
}

export function flagsOf(m: ImageMetrics): QualityFlags {
  return {
    blurry: m.sharpness < BLUR_THRESHOLD,
    dark: m.brightness < 45 || m.darkClip > 0.6,
    bright: m.brightness > 225 || m.brightClip > 0.5,
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Overall quality 0..100. Sharpness counts most, then exposure, then colour,
 * plus a bonus when faces are visible (people photos are usually the keepers).
 */
export function qualityScore(m: ImageMetrics, faceCount = 0): number {
  const sharp = clamp01(Math.log(1 + m.sharpness) / Math.log(1 + SHARP_GOOD));
  const exposure =
    clamp01(1 - Math.abs(m.brightness - 120) / 120) *
    (1 - Math.min(0.8, m.darkClip + m.brightClip));
  const colour = clamp01(m.colorfulness / 80);
  const faces = faceCount > 0 ? Math.min(1, 0.6 + 0.2 * faceCount) : 0;
  const score = 0.5 * sharp + 0.25 * exposure + 0.1 * colour + 0.15 * faces;
  return Math.round(score * 100);
}
