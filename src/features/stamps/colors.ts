/** Airmail border colours: taken from the photo, or built round the one the user picked. */

export interface BorderColors {
  main: string;
  second: string;
}

/** Red and blue, for photos with no colour to take. */
export const AIRMAIL_DEFAULT: BorderColors = { main: '#b5322c', second: '#23477f' };

/** Ready-made picks shown next to the photo's own colours. */
export const PRESETS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Red', hex: '#b5322c' },
  { name: 'Blue', hex: '#23477f' },
  { name: 'Teal', hex: '#0f6b63' },
  { name: 'Green', hex: '#2f6b3a' },
  { name: 'Plum', hex: '#7a2a6a' },
  { name: 'Mustard', hex: '#b07a12' },
  { name: 'Rose', hex: '#c4577a' },
  { name: 'Black', hex: '#1d1d22' },
];

type Triple = [number, number, number];

export function toRgb(hex: string): Triple {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Hue 0..360, saturation and lightness 0..1. */
export function rgbToHsl(r255: number, g255: number, b255: number): Triple {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Deepen a photo colour until it looks like printing ink. */
const ink = (h: number, s: number) =>
  hslToHex(h, Math.min(0.72, Math.max(0.42, s)), h > 40 && h < 100 ? 0.31 : 0.36);

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** A second stripe that goes with the one picked: across the wheel, or grey for greys. */
export function companion(hex: string): string {
  const [h, s] = rgbToHsl(...toRgb(hex));
  if (s < 0.12) return '#8b8a86';
  return ink((h + (h < 70 || h > 300 ? 200 : 165)) % 360, 0.55);
}

/** The photo's strongest colours as inks, best first (up to five; none for black and white). */
export function photoInks(data: ArrayLike<number>): string[] {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, h: 0, s: 0 }));
  let count = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const [h, s, l] = rgbToHsl(data[i]!, data[i + 1]!, data[i + 2]!);
    const w = s * s * (1 - Math.abs(2 * l - 1));
    const b = bins[Math.min(23, Math.floor(h / 15))]!;
    b.w += w;
    b.h += h * w;
    b.s += s * w;
    count += 1;
  }
  const found = bins
    .filter((b) => b.w > count * 0.002)
    .map((b) => ({ w: b.w, h: b.h / b.w, s: b.s / b.w }))
    .sort((a, b) => b.w - a.w);
  const kept: typeof found = [];
  for (const f of found) if (kept.every((k) => hueGap(k.h, f.h) > 24)) kept.push(f);
  return kept.slice(0, 5).map((k) => ink(k.h, k.s));
}

/** The default border: the strongest colour, with the next one that is clearly different. */
export function borderFrom(inks: readonly string[]): BorderColors {
  const main = inks[0];
  if (!main) return AIRMAIL_DEFAULT;
  const [h] = rgbToHsl(...toRgb(main));
  const far = inks.slice(1).find((c) => hueGap(rgbToHsl(...toRgb(c))[0], h) > 70);
  return { main, second: far ?? companion(main) };
}

function luminance(hex: string): number {
  const lin = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The same colour, darkened only as far as text on stamp paper needs. */
export function textInk(hex: string, paper = '#f6f1e4'): string {
  const [h, s, start] = rgbToHsl(...toRgb(hex));
  let l = start;
  let out = hex;
  while (contrast(out, paper) < 4.5 && l > 0.05) {
    l -= 0.02;
    out = hslToHex(h, s, l);
  }
  return out;
}
