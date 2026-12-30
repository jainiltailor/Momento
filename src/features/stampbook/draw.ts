/** Draws the pages of a stamp book in its five styles. Measured in millimetres. */
import { releaseCanvas, type AnyCanvas, type AnyContext2D } from '../../lib/canvas.ts';
import { clothTile, foil, noiseTile, tileOver } from '../../lib/render/paper.ts';
import type { Trim } from '../album/layouts.ts';
import { arrange, fitBox, type Box } from '../books/arrange.ts';
import type { BookPhoto } from '../books/chapters.ts';
import {
  coverLight,
  line,
  openPage,
  paintPaper,
  spineFold,
  title,
  type PageArt,
} from '../books/page.ts';
import { rng } from '../stamps/geometry.ts';
import type { BookStyleId, StampPage } from './plan.ts';

interface Look {
  name: string;
  hint: string;
  cover: string;
  texture: 'cloth' | 'leather' | 'kraft' | 'fine';
  /** Cover lettering. */
  metal: 'gold' | 'silver' | null;
  page: string;
  ink: string;
  soft: string;
  grain: number;
  clouds: number;
  /** Largest tilt of a stamp, in degrees. */
  tilt: number;
  heading: 'serif' | 'script';
  backdrop: string;
}

export const LOOKS: Record<BookStyleId, Look> = {
  heritage: {
    name: 'Heritage cloth',
    hint: 'Woven cover, gold foil, cream pages',
    cover: '#1f3b3a',
    texture: 'cloth',
    metal: 'gold',
    page: '#f3ebd8',
    ink: '#3a2d1c',
    soft: '#7a6038',
    grain: 0.38,
    clouds: 0.2,
    tilt: 1.2,
    heading: 'serif',
    backdrop: '#2a3331',
  },
  collector: {
    name: 'Collector',
    hint: 'Black pages with clear stamp strips',
    cover: '#17181b',
    texture: 'leather',
    metal: 'silver',
    page: '#1b1c1f',
    ink: '#e9e6df',
    soft: '#a5a298',
    grain: 0.4,
    clouds: 0,
    tilt: 0,
    heading: 'serif',
    backdrop: '#101114',
  },
  traveller: {
    name: 'Traveller',
    hint: 'Kraft cover, elastic band, handwriting',
    cover: '#a77f52',
    texture: 'kraft',
    metal: null,
    page: '#e3cfa9',
    ink: '#3b2a17',
    soft: '#6f5430',
    grain: 0.7,
    clouds: 0.25,
    tilt: 3,
    heading: 'script',
    backdrop: '#4a3a28',
  },
  royal: {
    name: 'Royal leather',
    hint: 'Burgundy leather with corner ornaments',
    cover: '#5a1a24',
    texture: 'leather',
    metal: 'gold',
    page: '#f0e6cd',
    ink: '#4a1a20',
    soft: '#8a5a48',
    grain: 0.38,
    clouds: 0.2,
    tilt: 0.9,
    heading: 'serif',
    backdrop: '#341318',
  },
  gallery: {
    name: 'Gallery',
    hint: 'White and modern, large stamps',
    cover: '#eceae5',
    texture: 'fine',
    metal: null,
    page: '#fbfaf7',
    ink: '#24262b',
    soft: '#6e7178',
    grain: 0.12,
    clouds: 0,
    tilt: 0,
    heading: 'serif',
    backdrop: '#4c4e55',
  },
};

/** A finished stamp for a photo, `long` pixels on its long side. Released after use. */
export type StampSource = (id: string, long: number) => Promise<AnyCanvas | null>;

export interface StampBookInput {
  style: BookStyleId;
  trim: Trim;
  title: string;
  subtitle: string;
  /** The cover photo as a stamp without words. */
  cover: (long: number) => Promise<AnyCanvas | null>;
  coverAspect: number;
  stamp: StampSource;
  /** Whether a photo's stamp is wider than tall. */
  landscape: (id: string) => boolean;
}

const aspectOf = (input: StampBookInput, id: string) => (input.landscape(id) ? 1.25 : 0.8);

async function placeStamp(
  p: PageArt,
  make: (long: number) => Promise<AnyCanvas | null>,
  box: Box,
  tilt: number,
  shadow = 0.5,
) {
  const canvas = await make(Math.max(box.w, box.h));
  if (!canvas) return;
  const { ctx, mm } = p;
  ctx.save();
  ctx.translate(box.x + box.w / 2, box.y + box.h / 2);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.shadowColor = `rgba(30,18,6,${shadow})`;
  ctx.shadowBlur = mm(1.7);
  ctx.shadowOffsetX = mm(0.4);
  ctx.shadowOffsetY = mm(0.95);
  ctx.drawImage(canvas, -box.w / 2, -box.h / 2, box.w, box.h);
  ctx.restore();
  releaseCanvas(canvas);
}

function frame(p: PageArt, color: string) {
  const { ctx, W, H, mm } = p;
  ctx.strokeStyle = color;
  ctx.lineWidth = mm(0.3);
  ctx.strokeRect(mm(8), mm(8), W - mm(16), H - mm(16));
  ctx.lineWidth = mm(0.14);
  ctx.strokeRect(mm(9.6), mm(9.6), W - mm(19.2), H - mm(19.2));
}

const FRAMES: Partial<Record<BookStyleId, string>> = {
  heritage: 'rgba(120,88,44,.6)',
  royal: 'rgba(110,40,45,.6)',
};

export async function drawStampPage(
  input: StampBookInput,
  page: StampPage,
  index: number,
  pxPerMm: number,
  bleedMm: number,
): Promise<AnyCanvas> {
  const p = openPage(input.trim, pxPerMm, bleedMm);
  if (page.kind === 'cover' || page.kind === 'back') {
    await drawCover(p, input, page.kind === 'back');
    return p.canvas;
  }
  const look = LOOKS[input.style];
  paintPaper(p, look.page, look.grain, look.clouds, index);
  const border = FRAMES[input.style];
  if (border) frame(p, border);
  const r = rng(index * 97 + 5);
  if (page.kind === 'chapter') await drawChapter(p, input, page, r);
  else if (page.kind === 'stamps') await drawStamps(p, input, page, r);
  else if (page.kind === 'owner') drawOwner(p, input);
  else if (page.kind === 'totals') drawTotals(p, input, page);
  else drawNotes(p, input);
  if (page.kind !== 'owner')
    line(p, String(index + 1), p.W / 2, p.H - p.mm(border ? 4 : 7), p.mm(3), {
      align: 'center',
      color: look.soft,
    });
  return p.canvas;
}

function coverTexture(p: PageArt, look: Look) {
  const { ctx, canvas, mm } = p;
  const over = (tile: AnyCanvas, a: number) => tileOver(ctx, tile, canvas.width, canvas.height, a);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = look.cover;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (look.texture === 'cloth') over(clothTile(mm(0.11)), 0.75);
  if (look.texture === 'leather') {
    over(noiseTile(90, 300, 320, mm(1.1)), 0.34);
    over(noiseTile(120, 240, 321, mm(0.45)), 0.2);
  }
  if (look.texture === 'kraft') {
    over(noiseTile(256, 200, 322, mm(0.2)), 0.3);
    over(noiseTile(60, 200, 323, mm(1.4)), 0.2);
  }
  over(noiseTile(40, 140, 324, mm(1.9)), look.texture === 'fine' ? 0.1 : 0.22);
  ctx.restore();
}

function ornaments(p: PageArt, box: Box) {
  const { ctx, mm } = p;
  const corners: Array<[number, number, number, number]> = [
    [box.x, box.y, 0, 0.5],
    [box.x + box.w, box.y, 0.5, 1],
    [box.x + box.w, box.y + box.h, 1, 1.5],
    [box.x, box.y + box.h, 1.5, 2],
  ];
  ctx.lineWidth = mm(0.35);
  for (const [x, y, a, b] of corners)
    for (let q = 5; q <= 17; q += 4) {
      ctx.beginPath();
      ctx.arc(x, y, mm(q), a * Math.PI, b * Math.PI);
      ctx.stroke();
    }
}

async function drawCover(p: PageArt, input: StampBookInput, back: boolean) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  coverTexture(p, look);
  const spine = back ? 0 : mm(12);
  const all = { x: spine, y: 0, w: W - spine, h: H };
  const lettering = look.metal ? foil(ctx, all, look.metal) : look.ink;
  ctx.strokeStyle = lettering;
  const inset = mm(9);
  const rim = { x: spine + inset, y: inset, w: W - spine - 2 * inset, h: H - 2 * inset };
  if (input.style === 'heritage') {
    ctx.lineWidth = mm(0.7);
    ctx.strokeRect(rim.x, rim.y, rim.w, rim.h);
    ctx.lineWidth = mm(0.25);
    const g = mm(1.8);
    ctx.strokeRect(rim.x + g, rim.y + g, rim.w - 2 * g, rim.h - 2 * g);
  }
  if (input.style === 'royal') {
    ctx.lineWidth = mm(0.55);
    ctx.strokeRect(rim.x, rim.y, rim.w, rim.h);
    ornaments(p, rim);
  }
  if (input.style === 'traveller') {
    ctx.fillStyle = 'rgba(28,24,22,.92)';
    const x = back ? mm(9) : W - mm(13);
    ctx.fillRect(x, -p.bleed, mm(4), H + 2 * p.bleed);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(x, -p.bleed, mm(0.6), H + 2 * p.bleed);
  }
  const cx = spine + (W - spine) / 2 - (input.style === 'traveller' && !back ? mm(5) : 0);
  if (back) {
    line(p, 'Made with Momento', cx, H - mm(17), mm(3.2), {
      align: 'center',
      color: lettering,
      spacing: mm(0.3),
    });
    coverLight(p);
    return;
  }
  // The photo sits in a window pressed into the cover, with the words under it.
  const wide = W > H * 1.1;
  const top = inset + mm(wide ? 9 : 14);
  const space = { x: rim.x + mm(9), y: top, w: rim.w - mm(18), h: H * (wide ? 0.5 : 0.54) };
  const photo = fitBox(space, input.coverAspect);
  photo.x = cx - photo.w / 2;
  // Photo and words sit together a little above the middle.
  const block = photo.h + mm(wide ? 26 : 34);
  photo.y = Math.max(top, rim.y + (rim.h - block) * 0.42);
  if (look.texture === 'cloth' || look.texture === 'leather') {
    const m = mm(3.2);
    const well = { x: photo.x - m, y: photo.y - m, w: photo.w + 2 * m, h: photo.h + 2 * m };
    ctx.fillStyle = 'rgba(0,0,0,.33)';
    ctx.fillRect(well.x, well.y, well.w, well.h);
    ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.lineWidth = mm(0.9);
    ctx.strokeRect(well.x, well.y, well.w, well.h);
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.lineWidth = mm(0.3);
    ctx.strokeRect(well.x + mm(0.7), well.y + mm(0.7), well.w, well.h);
  }
  await placeStamp(p, input.cover, photo, input.style === 'traveller' ? -1.4 : 0, 0.6);
  const face = look.heading === 'script' ? 'script' : 'serif';
  const words = rim.w - mm(input.style === 'traveller' ? 14 : 10);
  const textTop = photo.y + photo.h + mm(wide ? 8 : 12);
  const room = H - inset - mm(input.subtitle ? 16 : 8) - textTop;
  const size = Math.min(mm(16), W * 0.085);
  const press = (dx: number, dy: number, color: string | CanvasGradient) =>
    title(
      p,
      input.title,
      cx + dx,
      textTop + dy,
      { w: words, h: Math.max(room, mm(9)), lines: 2 },
      size * (face === 'script' ? 1.25 : 1),
      { face, weight: 600, align: 'center', color },
    );
  // Foil is pressed in: a dark edge above, a light one below.
  if (look.metal) {
    press(-mm(0.18), -mm(0.22), 'rgba(0,0,0,.55)');
    press(mm(0.14), mm(0.2), 'rgba(255,255,255,.16)');
  }
  const end = press(0, 0, lettering);
  if (input.subtitle)
    line(p, input.subtitle, cx, Math.min(end + mm(8), H - inset - mm(5)), mm(5), {
      align: 'center',
      color: lettering,
      spacing: mm(0.4),
      weight: 600,
      max: words,
    });
  spineFold(p, mm(17));
  coverLight(p);
}

async function drawChapter(
  p: PageArt,
  input: StampBookInput,
  page: Extract<StampPage, { kind: 'chapter' }>,
  r: () => number,
) {
  const { W, H, mm } = p;
  const look = LOOKS[input.style];
  const { chapter, count, stamp } = page;
  const wide = W > H * 1.15;
  const face = look.heading === 'script' ? 'script' : 'serif';
  const count2 = `${count} ${count === 1 ? 'stamp' : 'stamps'}`;
  const foot = [count2, chapter.when].filter(Boolean).join(', ');
  const make = (long: number) => input.stamp(stamp.id, long);
  const aspect = aspectOf(input, stamp.id);
  const tilt = (r() - 0.5) * 2 * look.tilt;
  if (wide) {
    const box = fitBox(
      { x: mm(18), y: mm(18), w: W * 0.5 - mm(18), h: H - mm(36) },
      aspect,
      mm(150),
    );
    await placeStamp(p, make, box, tilt);
    const x = W * 0.5 + mm(14);
    const w = W - x - mm(18);
    const end = title(p, chapter.title, x, H * 0.36, { w, h: H * 0.3, lines: 3 }, mm(15), {
      face,
      weight: 600,
      color: look.ink,
    });
    let y = end + mm(6);
    if (chapter.where) {
      line(p, chapter.where, x, y, mm(4.4), { color: look.soft, max: w });
      y += mm(9);
    }
    line(p, foot, x, y, mm(4.2), { color: look.soft, italic: true, max: w });
    return;
  }
  const w = W - mm(36);
  const end = title(p, chapter.title, W / 2, mm(20), { w, h: H * 0.16, lines: 2 }, mm(15), {
    face,
    weight: 600,
    align: 'center',
    color: look.ink,
  });
  let y = end + mm(5);
  if (chapter.where) {
    line(p, chapter.where.toUpperCase(), W / 2, y, mm(3.6), {
      align: 'center',
      color: look.soft,
      spacing: mm(0.7),
      max: w,
    });
    y += mm(4);
  }
  const box = fitBox(
    { x: mm(20), y: y + mm(6), w: W - mm(40), h: H - y - mm(36) },
    aspect,
    mm(150),
  );
  await placeStamp(p, make, box, tilt);
  line(p, foot, W / 2, H - mm(16), mm(4.2), {
    align: 'center',
    color: look.soft,
    italic: true,
    max: w,
  });
}

async function drawStamps(
  p: PageArt,
  input: StampBookInput,
  page: Extract<StampPage, { kind: 'stamps' }>,
  r: () => number,
) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  const gallery = input.style === 'gallery';
  const stock = input.style === 'collector';
  const top = gallery ? mm(20) : mm(26);
  const side = mm(gallery ? 22 : 15);
  if (!gallery)
    line(
      p,
      stock ? page.heading.toUpperCase() : page.heading,
      W / 2,
      mm(18.5),
      mm(stock ? 4.2 : 6.4),
      {
        face: look.heading,
        weight: 600,
        align: 'center',
        color: look.ink,
        spacing: stock ? mm(1) : 0,
        max: W - 2 * side,
      },
    );
  const area = { x: side, y: top, w: W - 2 * side, h: H - top - mm(17) };
  const boxes = arrange(
    page.stamps.map((s) => aspectOf(input, s.id)),
    area,
    mm(gallery ? 14 : 8),
    mm(gallery ? 150 : 120),
  );
  const lines: number[] = [];
  for (const [i, s] of page.stamps.entries()) {
    const b = boxes[i]!;
    if (stock) {
      // In a stock book every stamp of a row stands on the same strip.
      const row = boxes.filter((o) => Math.abs(o.y + o.h / 2 - (b.y + b.h / 2)) < 1);
      const foot = Math.max(...row.map((o) => o.y + o.h));
      b.y = foot - b.h;
      if (!lines.includes(foot)) lines.push(foot);
    }
    await placeStamp(
      p,
      (long) => input.stamp(s.id, long),
      b,
      (r() - 0.5) * 2 * look.tilt,
      stock ? 0.8 : 0.5,
    );
  }
  for (const foot of lines) {
    const h = mm(11);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(mm(8), foot - h + mm(2.5), W - mm(16), h);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(mm(8), foot - h + mm(2.5), W - mm(16), mm(0.2));
  }
}

function rule(ctx: AnyContext2D, x: number, y: number, w: number, color: string, thick: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, thick);
}

function drawOwner(p: PageArt, input: StampBookInput) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  const w = Math.min(W - mm(50), mm(110));
  line(p, 'This book belongs to', W / 2, H * 0.4, mm(6.5), {
    face: look.heading,
    weight: 500,
    italic: look.heading === 'serif',
    align: 'center',
    color: look.ink,
    max: w,
  });
  rule(ctx, W / 2 - w / 2, H * 0.4 + mm(20), w, look.soft, mm(0.25));
  line(p, input.title, W / 2, H - mm(26), mm(3.6), {
    align: 'center',
    color: look.soft,
    max: w,
  });
}

function drawTotals(
  p: PageArt,
  input: StampBookInput,
  page: Extract<StampPage, { kind: 'totals' }>,
) {
  const { W, H, mm } = p;
  const look = LOOKS[input.style];
  const t = page.totals;
  const rows: Array<[number, string, string]> = (
    [
      [t.photos, 'stamp', 'stamps'],
      [t.cities, 'place', 'places'],
      [t.countries, 'country', 'countries'],
      [t.days, 'day', 'days'],
    ] as Array<[number, string, string]>
  ).filter(([n]) => n > 0);
  line(p, 'The collection', W / 2, mm(30), mm(9), {
    face: look.heading,
    weight: 600,
    align: 'center',
    color: look.ink,
    max: W - mm(40),
  });
  if (page.span) line(p, page.span, W / 2, mm(38), mm(4), { align: 'center', color: look.soft });
  const cols = W > H * 1.15 ? rows.length : Math.min(2, rows.length);
  const lines = Math.ceil(rows.length / cols);
  const areaH = H - mm(70);
  rows.forEach(([n, one, many], i) => {
    const x = (W * ((i % cols) + 0.5)) / cols;
    const y = mm(48) + (areaH * (Math.floor(i / cols) + 0.5)) / lines;
    line(p, String(n), x, y, mm(20), {
      weight: 600,
      align: 'center',
      color: look.ink,
      max: W / cols - mm(16),
    });
    line(p, n === 1 ? one : many, x, y + mm(9), mm(4.6), { align: 'center', color: look.soft });
  });
}

function drawNotes(p: PageArt, input: StampBookInput) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  line(p, 'Notes', mm(20), mm(27), mm(7), {
    face: look.heading,
    weight: 600,
    color: look.ink,
  });
  ctx.globalAlpha = 0.45;
  for (let y = mm(42); y < H - mm(20); y += mm(10))
    rule(ctx, mm(20), y, W - mm(40), look.soft, mm(0.2));
  ctx.globalAlpha = 1;
}

/** What makes a page look the way it does, for keeping previews. */
export const pageKey = (page: StampPage, stampKey: (p: BookPhoto) => string): string => {
  if (page.kind === 'chapter')
    return `chapter|${JSON.stringify(page.chapter)}|${page.count}|${stampKey(page.stamp)}`;
  if (page.kind === 'stamps')
    return `stamps|${page.heading}|${page.stamps.map(stampKey).join('+')}`;
  return JSON.stringify(page);
};
