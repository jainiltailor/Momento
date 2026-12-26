/**
 * Colours taken from photos, for backgrounds that match them. Read from the
 * small library previews, so it is quick and nothing new is stored.
 */

/** The strongest colour in RGBA pixels: the most common lively hue, averaged. */
export function pickSwatch(data: Uint8ClampedArray | Uint8Array): string | null {
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let grey = { w: 0, r: 0, g: 0, b: 0 };
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const light = max / 255;
    if (sat < 0.18 || light < 0.15) {
      grey = { w: grey.w + 1, r: grey.r + r, g: grey.g + g, b: grey.b + b };
      continue;
    }
    const d = max - min;
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const k = Math.min(11, Math.floor((h / 6) * 12));
    // Lively, mid-light colours count most.
    const w = sat * (1 - Math.abs(light - 0.65));
    const bk = buckets[k]!;
    bk.w += w;
    bk.r += r * w;
    bk.g += g * w;
    bk.b += b * w;
  }
  const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
  const src = best.w > 0.5 ? best : grey.w > 0 ? grey : null;
  if (!src) return null;
  const hex = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v / src.w)))
      .toString(16)
      .padStart(2, '0');
  return `#${hex(src.r)}${hex(src.g)}${hex(src.b)}`;
}

const FALLBACK = ['#e8577b', '#1f7a72', '#f4a51c'];
const cache = new Map<string, string | null>();

async function colourOf(url: string): Promise<string | null> {
  if (cache.has(url)) return cache.get(url)!;
  let out: string | null = null;
  try {
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), {
      resizeWidth: 24,
      resizeHeight: 24,
    });
    const canvas = new OffscreenCanvas(24, 24);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(bmp, 0, 0);
      out = pickSwatch(ctx.getImageData(0, 0, 24, 24).data);
    }
    bmp.close();
  } catch {
    out = null;
  }
  cache.set(url, out);
  return out;
}

/** One colour per photo (previews), with friendly fallbacks where none could be read. */
export async function photoColors(thumbs: Array<string | undefined>): Promise<string[]> {
  const found = await Promise.all(thumbs.map((u) => (u ? colourOf(u) : Promise.resolve(null))));
  const out = found.filter((c): c is string => !!c);
  return out.length ? [...out, ...FALLBACK] : FALLBACK;
}

export function forgetColors() {
  cache.clear();
}
