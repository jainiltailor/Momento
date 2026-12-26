/**
 * Page art for each album design: which pattern, which washes, which kinds
 * of tape, torn paper, labels and doodles, and where they go on a page (on
 * photo corners and edges, and in the empty spaces). Pure and repeatable.
 */
import type { AlbumStyle } from '../context/context.ts';
import type { MidItem, PageArt, PatternKind } from '../../lib/render/art.ts';
import type { Page } from '../../lib/render/recipe.ts';
import type { DesignId } from './designs.ts';

export interface ArtKit {
  pattern?: {
    kind: PatternKind;
    color: string;
    opacity: number;
    colors?: string[];
    scale?: number;
  };
  /** Colours for washes; their shapes. */
  washes?: { colors: string[]; shape: 'blob' | 'circle' | 'band' | 'corner' };
  tape?: string[];
  torn?: string;
  label?: { color: string; ink: string };
  doodles?: { color: string; shapes: Array<Extract<MidItem, { kind: 'doodle' }>['shape']> };
  /** Cover and chapter pages get a softened photo as their background. */
  photoBg?: { tint: string; opacity: number };
}

export const ART_KITS: Record<Exclude<DesignId, 'auto'> | `style-${AlbumStyle}`, ArtKit> = {
  wedding: {
    pattern: { kind: 'floral', color: '#c9ad73', opacity: 0.12, scale: 1.2 },
    washes: { colors: ['rgba(232,200,190,0.35)', 'rgba(214,196,150,0.25)'], shape: 'blob' },
    doodles: { color: '#b89a5a', shapes: ['sparkle', 'heart'] },
    photoBg: { tint: 'rgba(251,248,242,0.72)', opacity: 0.9 },
  },
  travel: {
    pattern: { kind: 'stripes', color: '#c5a97c', opacity: 0.07, scale: 0.6 },
    washes: { colors: ['rgba(196,160,110,0.22)', 'rgba(130,160,170,0.18)'], shape: 'blob' },
    tape: ['rgba(226,201,150,0.85)', 'rgba(180,205,200,0.85)'],
    torn: '#fbf7ee',
    label: { color: '#f8f1e2', ink: '#3b2f22' },
    doodles: { color: '#7a5b3a', shapes: ['arrow', 'star', 'squiggle'] },
    photoBg: { tint: 'rgba(239,228,207,0.7)', opacity: 0.85 },
  },
  baby: {
    pattern: { kind: 'stars', color: '#b9cfe8', opacity: 0.25 },
    washes: { colors: ['rgba(250,214,226,0.5)', 'rgba(204,227,253,0.5)'], shape: 'blob' },
    tape: ['rgba(250,214,226,0.85)', 'rgba(202,236,200,0.85)'],
    doodles: { color: '#e79bb5', shapes: ['heart', 'star', 'sparkle'] },
  },
  birthday: {
    pattern: {
      kind: 'confetti',
      color: '#ff5a8a',
      opacity: 0.35,
      colors: ['#ff5a8a', '#ffc93c', '#4cc9f0', '#7bd389'],
    },
    washes: { colors: ['rgba(255,201,60,0.3)', 'rgba(76,201,240,0.25)'], shape: 'circle' },
    tape: ['rgba(255,201,60,0.85)', 'rgba(255,90,138,0.8)'],
    label: { color: '#ffffff', ink: '#c2185b' },
    doodles: { color: '#ff5a8a', shapes: ['sparkle', 'star', 'swirl'] },
  },
  graduation: {
    pattern: { kind: 'geometric', color: '#1c2a48', opacity: 0.06 },
    washes: { colors: ['rgba(28,42,72,0.08)'], shape: 'band' },
    doodles: { color: '#c9a227', shapes: ['star', 'sparkle'] },
    photoBg: { tint: 'rgba(242,238,228,0.75)', opacity: 0.85 },
  },
  minimal: {
    washes: { colors: ['rgba(0,0,0,0.035)'], shape: 'band' },
  },
  film: {
    label: { color: '#ffd23f', ink: '#111' },
  },
  diwali: {
    pattern: { kind: 'mandala', color: '#e0a526', opacity: 0.14, scale: 1.6 },
    washes: { colors: ['rgba(255,140,40,0.18)', 'rgba(200,40,90,0.15)'], shape: 'blob' },
    doodles: { color: '#e0a526', shapes: ['sparkle', 'star'] },
    photoBg: { tint: 'rgba(60,15,30,0.55)', opacity: 0.9 },
  },
  christmas: {
    pattern: { kind: 'stars', color: '#c8a24b', opacity: 0.16 },
    washes: { colors: ['rgba(180,30,40,0.12)', 'rgba(30,110,60,0.12)'], shape: 'blob' },
    tape: ['rgba(190,40,50,0.8)', 'rgba(40,120,70,0.8)'],
    label: { color: '#fffaf0', ink: '#9b1c24' },
    doodles: { color: '#c8a24b', shapes: ['star', 'sparkle'] },
  },
  pets: {
    pattern: { kind: 'hearts', color: '#e5a96b', opacity: 0.14 },
    washes: { colors: ['rgba(255,210,63,0.25)', 'rgba(150,200,160,0.25)'], shape: 'blob' },
    tape: ['rgba(255,210,63,0.85)'],
    label: { color: '#ffffff', ink: '#5a3a1a' },
    doodles: { color: '#a0602a', shapes: ['heart', 'squiggle', 'star'] },
  },
  scrapbook: {
    pattern: { kind: 'gingham', color: '#e8b4b8', opacity: 0.22, scale: 0.5 },
    washes: { colors: ['rgba(255,255,255,0.4)'], shape: 'blob' },
    tape: ['rgba(244,222,170,0.85)', 'rgba(190,220,230,0.85)', 'rgba(240,190,200,0.85)'],
    torn: '#fffdf7',
    label: { color: '#fffdf7', ink: '#3a2f45' },
    doodles: { color: '#5a4a6a', shapes: ['heart', 'star', 'arrow', 'swirl', 'squiggle'] },
  },
  summer: {
    pattern: { kind: 'waves', color: '#4cb3d4', opacity: 0.16 },
    washes: { colors: ['rgba(255,201,60,0.35)', 'rgba(76,179,212,0.2)'], shape: 'circle' },
    tape: ['rgba(255,201,60,0.85)', 'rgba(76,179,212,0.8)'],
    doodles: { color: '#e07a2e', shapes: ['sparkle', 'swirl'] },
  },
  'style-classic': {
    pattern: {
      kind: 'terrazzo',
      color: '#000',
      opacity: 0.08,
      colors: ['#c8b9a6', '#9fb3a8', '#d8a48f'],
    },
    washes: { colors: ['rgba(200,185,166,0.22)'], shape: 'blob' },
    photoBg: { tint: 'rgba(255,255,255,0.7)', opacity: 0.85 },
  },
  'style-collage': {
    pattern: { kind: 'gingham', color: '#cfd8e6', opacity: 0.25, scale: 0.5 },
    tape: ['rgba(244,222,170,0.85)', 'rgba(190,220,230,0.85)'],
    torn: '#fffdf7',
    label: { color: '#fffdf7', ink: '#3a2f45' },
    doodles: { color: '#5a4a6a', shapes: ['heart', 'star', 'arrow', 'squiggle'] },
  },
  'style-magazine': {
    washes: { colors: ['rgba(0,0,0,0.05)'], shape: 'band' },
    photoBg: { tint: 'rgba(0,0,0,0.45)', opacity: 1 },
  },
};

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The page's photos in page coordinates (0..1 of width and height). */
function photoBoxes(page: Page, aspect: number): Box[] {
  const mx = page.margin;
  const my = page.margin * aspect;
  return page.cells
    .filter((c) => c.x > -0.5 && c.x < 1.5)
    .map((c) => ({
      x: mx + Math.max(0, c.x) * (1 - 2 * mx),
      y: my + c.y * (1 - 2 * my),
      w: Math.min(1, c.w) * (1 - 2 * mx),
      h: c.h * (1 - 2 * my),
    }));
}

/** Free spots (no photo, away from the edge and the text band) for doodles. */
function freeSpots(boxes: Box[], text: [number, number] | null): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let gy = 0; gy < 7; gy += 1)
    for (let gx = 0; gx < 5; gx += 1) {
      const x = 0.1 + gx * 0.2;
      const y = 0.08 + gy * 0.14;
      if (text && y > text[0] - 0.04 && y < text[1] + 0.04) continue;
      if (
        boxes.some(
          (b) => x > b.x - 0.05 && x < b.x + b.w + 0.05 && y > b.y - 0.04 && y < b.y + b.h + 0.04,
        )
      )
        continue;
      out.push([x, y]);
    }
  return out;
}

export type PageKind = 'cover' | 'divider' | 'content' | 'end' | 'spread';

/** The art for one page, from a kit. `label` is a short date or place for a tag. */
export function decoratePage(
  page: Page,
  kit: ArtKit,
  seed: number,
  kind: PageKind,
  aspect: number,
  label?: string,
): Page {
  if (kind === 'spread') return page;
  const r = rng(seed + 1);
  const art: PageArt = {};
  const full = page.margin === 0 && page.cells.some((c) => c.w >= 0.99 && c.h >= 0.99);
  // Covers and chapter pages: the photo, softened, as the page itself.
  if (kit.photoBg && (kind === 'cover' || kind === 'divider') && !full && page.cells[0])
    art.photoBg = {
      itemId: page.cells[0].itemId,
      blur: 0.03,
      tint: kit.photoBg.tint,
      opacity: kit.photoBg.opacity,
    };
  if (kit.pattern && !full && !art.photoBg) art.pattern = { ...kit.pattern };
  if (kit.washes && !full) {
    const n = kit.washes.shape === 'band' ? 1 : 2;
    art.washes = Array.from({ length: n }, (_, k) => {
      // Opposite corners, which pair changes from page to page.
      const flip = seed % 2 === 1;
      const a = [r() * 0.25, r() * 0.2];
      const b = [0.75 + r() * 0.25, 0.8 + r() * 0.2];
      const corner = k === 0 ? (flip ? [b[0], a[1]] : a) : flip ? [a[0], b[1]] : b;
      return {
        shape: kit.washes!.shape,
        color: kit.washes!.colors[k % kit.washes!.colors.length]!,
        x: kit.washes!.shape === 'band' ? 0.5 : corner[0]!,
        y: kit.washes!.shape === 'band' ? 0.3 + r() * 0.4 : corner[1]!,
        r: kit.washes!.shape === 'band' ? 0.32 : 0.28 + r() * 0.18,
        rot: kit.washes!.shape === 'band' ? -12 + r() * 24 : 0,
      };
    });
  }
  if (kind === 'end') return Object.keys(art).length ? { ...page, art } : page;
  const boxes = photoBoxes(page, aspect);
  const mid: MidItem[] = [];
  const small = boxes.filter((b) => b.w < 0.92 || b.h < 0.92);
  // Torn paper behind one photo, peeking out below it.
  if (kit.torn && small[0] && r() < 0.7) {
    const b = small[Math.floor(r() * small.length)]!;
    mid.push({
      kind: 'torn',
      x: b.x + b.w / 2,
      y: b.y + b.h * 0.92,
      w: b.w * 1.12,
      h: Math.min(0.12, b.h * 0.3),
      rot: -3 + r() * 6,
      color: kit.torn,
    });
  }
  // Washi tape across a corner or the top edge of up to two photos.
  if (kit.tape)
    small.slice(0, 2).forEach((b, k) => {
      const leftCorner = (k + Math.floor(seed)) % 2 === 0;
      mid.push({
        kind: 'tape',
        x: leftCorner ? b.x + 0.02 : b.x + b.w - 0.02,
        y: b.y + 0.01,
        w: Math.min(0.2, b.w * 0.45),
        rot: leftCorner ? -38 : 38,
        color: kit.tape![(k + seed) % kit.tape!.length]!,
      });
    });
  // A tag with the date or place next to the first photo.
  if (kit.label && label && small[0] && kind === 'content' && r() < 0.6) {
    const b = small[0];
    mid.push({
      kind: 'label',
      x: Math.min(0.82, b.x + b.w * 0.8),
      y: Math.min(0.93, b.y + b.h + 0.02),
      rot: -6 + r() * 12,
      text: label,
      color: kit.label.color,
      ink: kit.label.ink,
    });
  }
  // Doodles in the empty spaces.
  if (kit.doodles) {
    const below = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : 0.5;
    const textBand: [number, number] | null = !page.text
      ? null
      : page.text.position === 'top'
        ? [0, 0.22]
        : page.text.position === 'below'
          ? [below - 0.02, below + 0.26]
          : [0.76, 1];
    const spots = freeSpots(boxes, textBand);
    const n = Math.min(spots.length, kind === 'cover' ? 2 : 1 + Math.floor(r() * 2));
    for (let k = 0; k < n; k += 1) {
      const [x, y] = spots.splice(Math.floor(r() * spots.length), 1)[0]!;
      mid.push({
        kind: 'doodle',
        shape: kit.doodles.shapes[Math.floor(r() * kit.doodles.shapes.length)]!,
        x,
        y,
        size: 0.06 + r() * 0.04,
        rot: -20 + r() * 40,
        color: kit.doodles.color,
      });
    }
  }
  if (mid.length) art.mid = mid;
  return Object.keys(art).length ? { ...page, art } : page;
}
