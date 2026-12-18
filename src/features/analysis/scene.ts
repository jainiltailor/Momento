/**
 * Colour cues about what a photo shows, from its pixels alone: sky, greenery,
 * sand, snow, sunset light, night. Pure, so it runs in the analysis worker.
 * Used for captions when the image classifier isn't available, and to back
 * it up when it is.
 */
import type { Pixels } from './metrics.ts';

export interface SceneStats {
  /** Share of blue-sky pixels in the top third. */
  sky: number;
  /** Share of green (foliage) pixels. */
  green: number;
  /** Share of warm orange/pink pixels in the top half (sunset). */
  sunset: number;
  /** Share of sand/beige pixels in the bottom half. */
  sand: number;
  /** Share of near-white, low-saturation pixels (snow, clouds). */
  white: number;
  /** Share of blue water-like pixels in the bottom half. */
  water: number;
  /** Mean brightness 0..1. */
  brightness: number;
  /** Mean saturation 0..1. */
  saturation: number;
  /** Warm vs cool balance, -1 (blue) .. 1 (orange). */
  warmth: number;
  /** Mean brightness of the top and bottom halves, 0..1 (a bright sky over a darker land). */
  topBrightness: number;
  bottomBrightness: number;
}

function hsv(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max / 255 };
}

export function sceneStats({ data, width, height }: Pixels): SceneStats {
  let sky = 0;
  let skyN = 0;
  let green = 0;
  let sunset = 0;
  let topN = 0;
  let sand = 0;
  let water = 0;
  let bottomN = 0;
  let white = 0;
  let bright = 0;
  let sat = 0;
  let warm = 0;
  let topV = 0;
  let bottomV = 0;
  // Every second pixel is plenty for these averages.
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const p = (y * width + x) * 4;
      const r = data[p]!;
      const g = data[p + 1]!;
      const b = data[p + 2]!;
      const { h, s, v } = hsv(r, g, b);
      bright += v;
      sat += s;
      warm += (r - b) / 255;
      const top = y < height / 3;
      const upper = y < height / 2;
      if (top) {
        skyN += 1;
        if (h >= 185 && h <= 250 && s > 0.18 && v > 0.45) sky += 1;
      }
      if (upper) {
        topN += 1;
        topV += v;
        if ((h <= 40 || h >= 330) && s > 0.35 && v > 0.45) sunset += 1;
      } else {
        bottomN += 1;
        bottomV += v;
        if (h >= 25 && h <= 55 && s > 0.15 && s < 0.6 && v > 0.55) sand += 1;
        if (h >= 175 && h <= 235 && s > 0.25 && v > 0.25) water += 1;
      }
      if (h >= 70 && h <= 160 && s > 0.25 && v > 0.15) green += 1;
      if (s < 0.1 && v > 0.85) white += 1;
    }
  }
  const sampled = Math.max(1, Math.ceil(height / 2) * Math.ceil(width / 2));
  return {
    sky: sky / Math.max(1, skyN),
    green: green / sampled,
    sunset: sunset / Math.max(1, topN),
    sand: sand / Math.max(1, bottomN),
    white: white / sampled,
    water: water / Math.max(1, bottomN),
    brightness: bright / sampled,
    saturation: sat / sampled,
    warmth: Math.max(-1, Math.min(1, (warm / sampled) * 2)),
    topBrightness: topV / Math.max(1, topN),
    bottomBrightness: bottomV / Math.max(1, bottomN),
  };
}
