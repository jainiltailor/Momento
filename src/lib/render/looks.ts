import type { Look, LookMood } from './recipe.ts';

/** Per-mood adjustments at strength 1. */
interface MoodParams {
  contrast: number; // 1 = unchanged
  saturation: number; // 1 = unchanged
  warmth: number; // -1..1
  fade: number; // lift of the blacks, 0..0.3
  brightness: number; // -0.2..0.2
  vignette: number; // 0..1
  grain: number; // 0..0.2
  tint: [number, number, number]; // added to r, g, b, 0..30
  mono: boolean;
}

const MOODS: Record<LookMood, MoodParams> = {
  clean: {
    contrast: 1.06,
    saturation: 1.04,
    warmth: 0,
    fade: 0,
    brightness: 0.02,
    vignette: 0,
    grain: 0,
    tint: [0, 0, 0],
    mono: false,
  },
  vibrant: {
    contrast: 1.14,
    saturation: 1.35,
    warmth: 0.06,
    fade: 0,
    brightness: 0.02,
    vignette: 0.12,
    grain: 0,
    tint: [0, 0, 0],
    mono: false,
  },
  vintage: {
    contrast: 0.94,
    saturation: 0.8,
    warmth: 0.18,
    fade: 0.14,
    brightness: 0,
    vignette: 0.35,
    grain: 0.06,
    tint: [8, 2, -6],
    mono: false,
  },
  pastel: {
    contrast: 0.86,
    saturation: 0.78,
    warmth: 0.04,
    fade: 0.1,
    brightness: 0.07,
    vignette: 0,
    grain: 0,
    tint: [10, 2, 10],
    mono: false,
  },
  mono: {
    contrast: 1.12,
    saturation: 0,
    warmth: 0,
    fade: 0.04,
    brightness: 0,
    vignette: 0.2,
    grain: 0.04,
    tint: [0, 0, 0],
    mono: true,
  },
};

/** Effective parameters for a look: the mood scaled by strength, plus manual tweaks. */
export function lookParams(look: Look): MoodParams {
  const m = MOODS[look.mood];
  const s = look.strength;
  const mix = (neutral: number, value: number) => neutral + (value - neutral) * s;
  return {
    contrast: mix(1, m.contrast),
    saturation: m.mono ? 0 : Math.max(0, mix(1, m.saturation)),
    warmth: mix(0, m.warmth) + look.warmth,
    fade: mix(0, m.fade),
    brightness: mix(0, m.brightness) + look.brightness,
    vignette: mix(0, m.vignette),
    grain: mix(0, m.grain),
    tint: m.tint.map((t) => t * s) as [number, number, number],
    mono: m.mono,
  };
}

/** Tone curve as a 256-entry lookup table for one channel. */
export function toneLut(p: MoodParams, channelShift: number): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    let v = i / 255;
    v = (v - 0.5) * p.contrast + 0.5 + p.brightness;
    v = p.fade + v * (1 - p.fade);
    lut[i] = Math.round(v * 255 + channelShift);
  }
  return lut;
}

/**
 * Apply a look to RGBA pixels in place. `seed` keeps grain identical between
 * preview and final renders.
 */
export function applyLook(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  look: Look,
  seed = 1,
) {
  const p = lookParams(look);
  const warm = p.warmth * 40;
  const lr = toneLut(p, warm + p.tint[0]);
  const lg = toneLut(p, warm * 0.3 + p.tint[1]);
  const lb = toneLut(p, -warm + p.tint[2]);
  const sat = p.saturation;
  const cx = width / 2;
  const cy = height / 2;
  const maxD = Math.hypot(cx, cy);
  let rnd = seed >>> 0 || 1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      let r = data[i]!;
      let g = data[i + 1]!;
      let b = data[i + 2]!;
      if (sat !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat;
        g = l + (g - l) * sat;
        b = l + (b - l) * sat;
      }
      r = lr[Math.max(0, Math.min(255, r | 0))]!;
      g = lg[Math.max(0, Math.min(255, g | 0))]!;
      b = lb[Math.max(0, Math.min(255, b | 0))]!;
      let f = 1;
      if (p.vignette > 0) {
        const d = Math.hypot(x - cx, y - cy) / maxD;
        f = 1 - p.vignette * Math.max(0, d - 0.45) * 1.6;
      }
      let n = 0;
      if (p.grain > 0) {
        rnd ^= rnd << 13;
        rnd ^= rnd >>> 17;
        rnd ^= rnd << 5;
        n = ((rnd >>> 0) / 4294967296 - 0.5) * p.grain * 255;
      }
      data[i] = r * f + n;
      data[i + 1] = g * f + n;
      data[i + 2] = b * f + n;
    }
  }
}
