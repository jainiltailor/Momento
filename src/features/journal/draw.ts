/** Draws the pages of a Momento Journal in its five styles. */
import type { AnyCanvas } from '../../lib/canvas.ts';
import { foil, noiseTile, tileOver } from '../../lib/render/paper.ts';
import type { Trim } from '../album/layouts.ts';
import { fitBox, type Box } from '../books/arrange.ts';
import {
  coverLight,
  font,
  line,
  openPage,
  paintPaper,
  spineFold,
  title,
  type PageArt,
} from '../books/page.ts';
import { withPhoto } from '../books/source.ts';
import type { MediaItem } from '../media/types.ts';
import { rng } from '../stamps/geometry.ts';
import { layoutPage, shown, unit, type Caption, type Cell } from './layout.ts';
import type { JournalPage, JournalStyleId } from './plan.ts';

interface Look {
  name: string;
  hint: string;
  page: string;
  ink: string;
  soft: string;
  accent: string;
  grain: number;
  /** The user's own words. */
  hand: 'script' | 'serif';
  heading: 'script' | 'serif';
  pin: boolean;
  backdrop: string;
}

export const LOOKS: Record<JournalStyleId, Look> = {
  travel: {
    name: 'Travel notes',
    hint: 'Cream paper, tape and handwriting',
    page: '#faf6ed',
    ink: '#2c2a28',
    soft: '#7d7264',
    accent: '#a4502f',
    grain: 0.32,
    hand: 'script',
    heading: 'serif',
    pin: true,
    backdrop: '#5a4438',
  },
  editorial: {
    name: 'Editorial',
    hint: 'Magazine layout, large photos, strong type',
    page: '#ffffff',
    ink: '#17181a',
    soft: '#6d6f75',
    accent: '#c23b22',
    grain: 0.08,
    hand: 'serif',
    heading: 'serif',
    pin: false,
    backdrop: '#3f4147',
  },
  field: {
    name: 'Field notebook',
    hint: 'Kraft cover, dotted pages, photo corners',
    page: '#f4efe2',
    ink: '#3b2a17',
    soft: '#7d6743',
    accent: '#4f7a4b',
    grain: 0.3,
    hand: 'script',
    heading: 'script',
    pin: true,
    backdrop: '#4a3a28',
  },
  midnight: {
    name: 'Midnight',
    hint: 'Black pages, pale ink, thin frames',
    page: '#17181b',
    ink: '#efece3',
    soft: '#a5a298',
    accent: '#d8b46a',
    grain: 0.45,
    hand: 'script',
    heading: 'serif',
    pin: true,
    backdrop: '#0c0d0f',
  },
  instant: {
    name: 'Instant photos',
    hint: 'Snapshots with the caption on the frame',
    page: '#eef0ea',
    ink: '#2b3130',
    soft: '#6b7572',
    accent: '#c4705a',
    grain: 0.25,
    hand: 'script',
    heading: 'script',
    pin: false,
    backdrop: '#3d5250',
  },
};

export interface JournalInput {
  style: JournalStyleId;
  trim: Trim;
  title: string;
  subtitle: string;
  cover: MediaItem | null;
  /** More photos for a cover that shows several. */
  extras: MediaItem[];
  photo: (id: string) => MediaItem | undefined;
  captionOf: (id: string) => Caption;
}

const px = (p: PageArt, b: Box): Box => ({
  x: p.mm(b.x),
  y: p.mm(b.y),
  w: p.mm(b.w),
  h: p.mm(b.h),
});

interface Mount {
  tilt?: number;
  /** Border in pixels, and its colour. */
  border?: number;
  borderColor?: string;
  foot?: number;
  shadow?: number;
}

/** A photo in a box, turned about its middle, with an optional border and shadow. */
async function mount(p: PageArt, item: MediaItem | undefined | null, b: Box, o: Mount = {}) {
  if (!item) return;
  const { ctx, mm } = p;
  const m = o.border ?? 0;
  const foot = o.foot ?? m;
  await withPhoto(item, b.w, b.h, (photo, c) => {
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.rotate(((o.tilt ?? 0) * Math.PI) / 180);
    if (m || o.shadow) {
      ctx.save();
      if (o.shadow) {
        ctx.shadowColor = `rgba(40,28,12,${o.shadow})`;
        ctx.shadowBlur = mm(2.2);
        ctx.shadowOffsetX = mm(0.4);
        ctx.shadowOffsetY = mm(1);
      }
      ctx.fillStyle = o.borderColor ?? '#fffdf8';
      ctx.fillRect(-b.w / 2 - m, -b.h / 2 - m, b.w + 2 * m, b.h + m + foot);
      ctx.restore();
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, c.sx, c.sy, c.sw, c.sh, -b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  });
}

/** A photo to the very edge of the paper, through the bleed. */
async function bleedPhoto(p: PageArt, item: MediaItem | null | undefined, left = 0) {
  if (!item) return;
  const { ctx, W, H, bleed } = p;
  const x = left ? left : -bleed;
  const b = { x, y: -bleed, w: W + bleed - x, h: H + 2 * bleed };
  await withPhoto(item, b.w, b.h, (photo, c) =>
    ctx.drawImage(photo, c.sx, c.sy, c.sw, c.sh, b.x, b.y, b.w, b.h),
  );
}

function shade(p: PageArt, stops: Array<[number, number]>, x = -p.bleed) {
  const { ctx, W, H, bleed } = p;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [at, a] of stops) g.addColorStop(at, `rgba(14,12,10,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, -bleed, W + bleed - x, H + 2 * bleed);
}

function tape(
  p: PageArt,
  x: number,
  y: number,
  w: number,
  deg: number,
  color: string,
  seed: number,
) {
  const { ctx, mm } = p;
  const h = mm(6.4);
  const r = rng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.shadowColor = 'rgba(60,40,10,.25)';
  ctx.shadowBlur = mm(0.7);
  ctx.shadowOffsetY = mm(0.25);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  for (let i = 0; i <= 8; i += 1)
    ctx.lineTo(w / 2 + (i % 2 ? -mm(0.8) : mm(0.4)) * r(), -h / 2 + (i * h) / 8);
  for (let i = 8; i >= 0; i -= 1)
    ctx.lineTo(-w / 2 + (i % 2 ? mm(0.8) : -mm(0.4)) * r(), -h / 2 + (i * h) / 8);
  ctx.fill();
  ctx.restore();
}

const TAPES = ['rgba(214,178,120,.68)', 'rgba(164,176,150,.68)', 'rgba(201,150,130,.62)'];

function photoCorners(p: PageArt, b: Box, color: string) {
  const { ctx, mm } = p;
  const s = Math.min(mm(7.5), b.w * 0.16);
  const o = mm(1.3);
  ctx.fillStyle = color;
  for (const [x, y, dx, dy] of [
    [b.x - o, b.y - o, 1, 1],
    [b.x + b.w + o, b.y - o, -1, 1],
    [b.x - o, b.y + b.h + o, 1, -1],
    [b.x + b.w + o, b.y + b.h + o, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * s, y);
    ctx.lineTo(x, y + dy * s);
    ctx.fill();
  }
}

function pin(p: PageArt, x: number, y: number, size: number, color: string) {
  const { ctx } = p;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - size, size * 0.62, Math.PI * 0.86, Math.PI * 0.14);
  ctx.lineTo(x, y + size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath();
  ctx.arc(x, y - size, size * 0.23, 0, 7);
  ctx.fill();
}

/** Place and date side by side, made smaller only when a photo is too narrow for them. */
function placeAndDate(
  p: PageArt,
  c: Caption,
  x: number,
  y: number,
  w: number,
  size: number,
  ink: string,
  soft: string,
  pinColor: string | null,
) {
  const { ctx } = p;
  const pinned = !!pinColor && !!c.place;
  const measure = (z: number) => {
    ctx.font = font('serif', z, 600);
    const place = c.place ? ctx.measureText(c.place).width : 0;
    ctx.font = font('serif', z, 500);
    const date = c.date ? ctx.measureText(c.date).width : 0;
    return { place, all: (pinned ? z * 0.95 : 0) + place + (place && date ? z * 0.75 : 0) + date };
  };
  let z = size;
  while (measure(z).all > w && z > size * 0.5) z *= 0.95;
  let at = x;
  if (pinned) {
    pin(p, x + z * 0.32, y, z * 0.55, pinColor);
    at += z * 0.95;
  }
  if (c.place) {
    line(p, c.place, at, y, z, { weight: 600, color: ink, max: w - (at - x) });
    at += measure(z).place + z * 0.75;
  }
  if (c.date) line(p, c.date, at, y, z, { weight: 500, color: soft });
}

function caption(p: PageArt, look: Look, cell: Cell, c: Caption, u: number) {
  if (!shown(c)) return;
  const { mm } = p;
  const b = px(p, cell.caption);
  const ink = cell.full ? '#ffffff' : look.ink;
  const soft = cell.full ? 'rgba(255,255,255,.88)' : look.soft;
  const drop = cell.full ? mm(6 * u) : 0;
  let y = b.y + drop + mm(5.6 * u);
  if (c.line) {
    const script = look.hand === 'script';
    y = b.y + drop + mm(7 * u);
    line(p, c.line, b.x, y, mm((script ? 6.6 : 5) * u), {
      face: look.hand,
      weight: script ? 600 : 500,
      color: ink,
      max: b.w,
    });
    y += mm(5.6 * u);
  }
  placeAndDate(p, c, b.x, y, b.w, mm(4 * u), ink, soft, look.pin ? look.accent : null);
}

export async function drawJournalPage(
  input: JournalInput,
  page: JournalPage,
  index: number,
  pxPerMm: number,
  bleedMm: number,
): Promise<AnyCanvas> {
  const p = openPage(input.trim, pxPerMm, bleedMm);
  const look = LOOKS[input.style];
  if (page.kind === 'cover' || page.kind === 'back') {
    if (page.kind === 'cover') await drawCover(p, input);
    else drawBack(p, input);
    return p.canvas;
  }
  const { ctx, W, H, mm } = p;
  const u = unit(input.trim);
  paintPaper(p, look.page, look.grain, 0, index);
  if (input.style === 'field') dots(p);
  if (page.kind === 'opening') drawOpening(p, input, page);
  else if (page.kind === 'notes') drawNotes(p, input);
  else {
    if (page.heading) drawHeading(p, input, page.heading);
    const cells = layoutPage(page, input.trim, input.style, input.captionOf);
    for (const [i, cell] of cells.entries()) await drawCell(p, input, cell, index * 7 + i);
    if (cells.some((c) => c.full)) return p.canvas;
  }
  const right = index % 2 === 0;
  const edge = mm(11 * u);
  line(p, String(index + 1), right ? W - edge : edge, H - mm(7 * u), mm(3.2 * u), {
    align: right ? 'right' : 'left',
    color: look.soft,
  });
  ctx.globalAlpha = 1;
  return p.canvas;
}

function dots(p: PageArt) {
  const { ctx, W, H, bleed, mm } = p;
  ctx.fillStyle = 'rgba(110,90,60,.3)';
  const step = mm(6);
  const r = Math.max(0.5, mm(0.24));
  for (let x = step; x < W + bleed; x += step)
    for (let y = step; y < H + bleed; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
}

async function drawCell(p: PageArt, input: JournalInput, cell: Cell, seed: number) {
  const { ctx, mm } = p;
  const look = LOOKS[input.style];
  const u = unit(input.trim);
  const item = input.photo(cell.id);
  const c = input.captionOf(cell.id);
  const b = px(p, cell.photo);
  if (cell.full) {
    await bleedPhoto(p, item);
    if (shown(c)) {
      shade(p, [
        [0, 0],
        [0.72, 0],
        [1, 0.62],
      ]);
      caption(p, look, cell, c, u);
    }
    return;
  }
  if (cell.frame) {
    // Tilt the whole frame, caption included, about the frame's middle.
    const f = px(p, cell.frame);
    ctx.save();
    ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
    ctx.rotate((cell.tilt * Math.PI) / 180);
    ctx.translate(-(f.x + f.w / 2), -(f.y + f.h / 2));
    ctx.save();
    ctx.shadowColor = 'rgba(35,40,38,.4)';
    ctx.shadowBlur = mm(2.4);
    ctx.shadowOffsetY = mm(1.1);
    ctx.fillStyle = '#fffefa';
    ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.restore();
    await mount(p, item, b);
    if (shown(c)) {
      const s = b.w;
      let y = b.y + s + s * 0.13;
      if (c.line) {
        line(p, c.line, b.x, y, s * 0.105, {
          face: 'script',
          weight: 600,
          color: look.ink,
          max: s,
        });
        placeAndDate(p, c, b.x, y + s * 0.075, s, s * 0.048, look.soft, look.soft, null);
      } else {
        // Without words of their own, the place is what's written by hand.
        y += s * 0.02;
        const both = c.place && c.date;
        line(p, c.place || c.date, b.x, y, s * 0.115, {
          face: 'script',
          weight: 600,
          color: look.ink,
          max: s,
        });
        if (both) line(p, c.date, b.x, y + s * 0.07, s * 0.048, { color: look.soft, max: s });
      }
    }
    ctx.restore();
    if (seed % 5 === 0)
      tape(
        p,
        f.x + f.w / 2,
        f.y - mm(0.5),
        mm(26 * u),
        cell.tilt - 3,
        'rgba(230,190,110,.75)',
        seed,
      );
    return;
  }
  if (input.style === 'travel') {
    // Every other photo is taped in, the rest lie flat on the paper.
    const loose = seed % 2 === 1;
    if (loose) {
      const m = mm(2.6 * u);
      const inner = { x: b.x + m, y: b.y + m, w: b.w - 2 * m, h: b.h - 2 * m };
      await mount(p, item, inner, { tilt: cell.tilt, border: m, shadow: 0.42 });
      tape(p, b.x + b.w * 0.5, b.y, mm(27 * u), cell.tilt * 2 - 1, TAPES[seed % 3]!, seed);
    } else await mount(p, item, b);
  } else if (input.style === 'field') {
    await mount(p, item, b, { shadow: 0.35 });
    photoCorners(p, b, '#2d2620');
  } else if (input.style === 'midnight')
    await mount(p, item, b, { border: mm(0.5), borderColor: '#d9d6cd' });
  else await mount(p, item, b);
  caption(p, look, cell, c, u);
}

function drawHeading(
  p: PageArt,
  input: JournalInput,
  h: NonNullable<Extract<JournalPage, { kind: 'photos' }>['heading']>,
) {
  const { W, mm } = p;
  const look = LOOKS[input.style];
  const u = unit(input.trim);
  const x = mm(18 * u);
  const w = W - 2 * x;
  let top = mm(14 * u);
  if (input.style === 'editorial') {
    line(p, String(h.number).padStart(2, '0'), x, top + mm(13 * u), mm(18 * u), {
      face: 'display',
      color: look.accent,
    });
    top += mm(16 * u);
  }
  const script = look.heading === 'script';
  const end = title(
    p,
    h.title,
    x,
    top,
    { w, h: mm(17 * u), lines: 1 },
    mm((script ? 17 : 14) * u),
    {
      face: look.heading,
      weight: script ? 700 : 600,
      color: look.ink,
    },
  );
  const sub = [h.where, h.when].filter(Boolean).join(', ');
  if (sub)
    line(p, sub, x, end + mm(4.6 * u), mm(4.2 * u), {
      italic: !script,
      color: look.soft,
      max: w,
    });
}

function drawOpening(
  p: PageArt,
  input: JournalInput,
  page: Extract<JournalPage, { kind: 'opening' }>,
) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  const u = unit(input.trim);
  const x = mm(24 * u);
  const w = W - 2 * x;
  const script = look.heading === 'script';
  const end = title(
    p,
    input.title,
    x,
    H * 0.14,
    { w, h: H * 0.24, lines: 3 },
    mm((script ? 22 : 17) * u),
    {
      face: look.heading,
      weight: script ? 700 : 600,
      color: look.ink,
    },
  );
  if (input.subtitle)
    line(p, input.subtitle, x, end + mm(6 * u), mm(5 * u), { color: look.soft, max: w });
  const list = page.chapters;
  if (list.length < 2) return;
  const step = mm(9.5 * u);
  let y = Math.max(end + mm(24 * u), H * 0.42);
  const fit = Math.max(1, Math.floor((H - mm(20 * u) - y) / step));
  const cols = list.length > fit ? 2 : 1;
  const colW = (w - (cols - 1) * mm(10 * u)) / cols;
  const y0 = y;
  list.slice(0, fit * cols).forEach((c, i) => {
    const left = x + Math.floor(i / fit) * (colW + mm(10 * u));
    y = y0 + (i % fit) * step;
    line(p, String(c.page), left + colW, y, mm(4.4 * u), { align: 'right', color: look.accent });
    line(p, c.title, left, y, mm(5 * u), {
      weight: 600,
      color: look.ink,
      max: colW - mm(14 * u),
    });
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = look.soft;
    ctx.fillRect(left, y + mm(2.8 * u), colW, Math.max(0.5, mm(0.15)));
    ctx.globalAlpha = 1;
  });
}

function drawNotes(p: PageArt, input: JournalInput) {
  const { ctx, W, H, mm } = p;
  const look = LOOKS[input.style];
  const u = unit(input.trim);
  line(p, 'Notes', mm(20 * u), mm(28 * u), mm(10 * u), {
    face: look.heading,
    weight: 600,
    color: look.ink,
  });
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = look.soft;
  for (let y = mm(44 * u); y < H - mm(20 * u); y += mm(10))
    ctx.fillRect(mm(20 * u), y, W - mm(40 * u), Math.max(0.5, mm(0.2)));
  ctx.globalAlpha = 1;
}

function material(p: PageArt, style: JournalStyleId) {
  const { ctx, canvas, mm } = p;
  const color = {
    travel: '#8d4a30',
    editorial: '#f3f1ec',
    field: '#b28a5c',
    midnight: '#141518',
    instant: '#5f8582',
  }[style];
  const over = (tile: AnyCanvas, a: number) => tileOver(ctx, tile, canvas.width, canvas.height, a);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (style === 'travel' || style === 'midnight') {
    over(noiseTile(90, 300, 320, mm(1.1)), 0.34);
    over(noiseTile(120, 240, 321, mm(0.45)), 0.22);
  } else over(noiseTile(256, 200, 322, mm(0.2)), style === 'field' ? 0.32 : 0.16);
  if (style === 'field') over(noiseTile(60, 200, 323, mm(1.4)), 0.2);
  ctx.restore();
}

async function drawCover(p: PageArt, input: JournalInput) {
  const { ctx, W, H, mm } = p;
  const u = unit(input.trim);
  const wide = W > H * 1.1;
  material(p, input.style);
  const small = Math.min(W, H);

  if (input.style === 'travel') {
    const spine = Math.min(W * 0.14, mm(30 * u));
    await bleedPhoto(p, input.cover, spine);
    shade(
      p,
      [
        [0, 0],
        [0.45, 0],
        [1, 0.72],
      ],
      spine,
    );
    ctx.save();
    ctx.translate(spine / 2 + mm(1), H / 2);
    ctx.rotate(-Math.PI / 2);
    line(p, 'MOMENTO JOURNAL', 0, mm(1.6 * u), mm(4.8 * u), {
      align: 'center',
      color: '#ecd2a4',
      spacing: mm(1.4 * u),
      max: H * 0.8,
    });
    ctx.restore();
    const x = spine + mm(11 * u);
    await words(p, input, x, W - x - mm(11 * u), H - mm(13 * u), '#fffaf0', 'serif', small * 0.1);
  } else if (input.style === 'editorial') {
    await bleedPhoto(p, input.cover);
    shade(p, [
      [0, 0.6],
      [0.4, 0],
      [0.7, 0],
      [1, 0.6],
    ]);
    title(
      p,
      input.title.toUpperCase(),
      W / 2,
      mm(16 * u),
      { w: W - mm(26 * u), h: H * 0.42, lines: 3 },
      W * (wide ? 0.17 : 0.3),
      { face: 'display', align: 'center', color: '#ffffff', spacing: mm(0.6) },
    );
    if (input.subtitle)
      line(p, input.subtitle, mm(16 * u), H - mm(16 * u), mm(6.4 * u), {
        color: '#ffffff',
        max: W - mm(32 * u),
      });
  } else if (input.style === 'field') {
    const band = mm(24 * u);
    const cx = (W - band) / 2 + mm(6 * u);
    const label = { w: Math.min(W * 0.64, mm(150 * u)), h: mm((input.subtitle ? 58 : 50) * u) };
    const lx = wide ? W * 0.56 : cx - label.w / 2;
    const lw = wide ? W * 0.44 - band - mm(4 * u) : label.w;
    const ly = wide ? (H - label.h) / 2 : H * 0.13;
    const space = wide
      ? { x: mm(24 * u), y: mm(26 * u), w: W * 0.56 - mm(40 * u), h: H - mm(52 * u) }
      : { x: mm(28 * u), y: ly + label.h + mm(20 * u), w: W - band - mm(42 * u), h: 0 };
    if (!wide) space.h = H - space.y - mm(24 * u);
    ctx.save();
    ctx.shadowColor = 'rgba(50,30,10,.35)';
    ctx.shadowBlur = mm(1.4);
    ctx.shadowOffsetY = mm(0.5);
    ctx.fillStyle = '#f6f0df';
    ctx.fillRect(lx, ly, lw, label.h);
    ctx.restore();
    ctx.strokeStyle = '#3b2a17';
    ctx.lineWidth = mm(0.45);
    ctx.strokeRect(lx + mm(2.4), ly + mm(2.4), lw - mm(4.8), label.h - mm(4.8));
    const tx = lx + lw / 2;
    line(p, 'FIELD JOURNAL', tx, ly + mm(14 * u), mm(7 * u), {
      face: 'display',
      align: 'center',
      color: '#3b2a17',
      spacing: mm(1.1 * u),
      max: lw - mm(14),
    });
    const end = title(
      p,
      input.title,
      tx,
      ly + mm(18 * u),
      { w: lw - mm(12), h: mm(24 * u), lines: 2 },
      mm(19 * u),
      { face: 'script', weight: 700, align: 'center', color: '#3b2a17' },
    );
    if (input.subtitle)
      line(
        p,
        input.subtitle,
        tx,
        Math.min(end + mm(7 * u), ly + label.h - mm(6 * u)),
        mm(4.6 * u),
        {
          align: 'center',
          color: '#7a5c38',
          max: lw - mm(12),
        },
      );
    const m = mm(3 * u);
    const box = fitBox(space, coverAspect(input.cover, 0.85, 1.4));
    await mount(p, input.cover, box, { border: m, tilt: -1.6, shadow: 0.5 });
    tape(p, box.x + box.w / 2, box.y - m, mm(30 * u), -4, TAPES[0]!, 9);
    ctx.fillStyle = 'rgba(32,26,22,.94)';
    ctx.fillRect(W - mm(16 * u), -p.bleed, mm(4.4 * u), H + 2 * p.bleed);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(W - mm(16 * u), -p.bleed, mm(0.7 * u), H + 2 * p.bleed);
  } else if (input.style === 'midnight') {
    const left = mm(16);
    const silver = foil(ctx, { x: left, y: 0, w: W - left, h: H }, 'silver');
    const i = mm(11 * u);
    ctx.strokeStyle = silver;
    ctx.lineWidth = mm(0.5);
    ctx.strokeRect(left + i * 0.7, i, W - left - i * 1.7, H - 2 * i);
    const r = wide ? H * 0.29 : Math.min((W - left) * 0.32, H * 0.25);
    const cx = left + (W - left - i * 0.3) * (wide ? 0.29 : 0.5);
    const cy = wide ? H / 2 : H * 0.4;
    if (input.cover)
      await withPhoto(input.cover, 2 * r, 2 * r, (photo, c) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 7);
        ctx.clip();
        ctx.drawImage(photo, c.sx, c.sy, c.sw, c.sh, cx - r, cy - r, 2 * r, 2 * r);
        ctx.restore();
      });
    ctx.beginPath();
    ctx.arc(cx, cy, r + mm(2), 0, 7);
    ctx.stroke();
    const tx = wide ? cx + r + (W - i - (cx + r)) / 2 : cx;
    const tw = wide ? W - i - (cx + r) - mm(18 * u) : W - left - i * 2 - mm(14 * u);
    const end = title(
      p,
      input.title,
      tx,
      wide ? H * 0.34 : cy + r + mm(16 * u),
      { w: tw, h: H * 0.2, lines: wide ? 3 : 2 },
      mm(17 * u),
      { weight: 600, align: 'center', color: silver },
    );
    if (input.subtitle)
      line(p, input.subtitle, tx, end + mm(7 * u), mm(5 * u), {
        align: 'center',
        color: silver,
        max: tw,
      });
  } else {
    const photos = [input.extras[0], input.extras[1], input.cover].filter((x) => !!x);
    const s = Math.min(W * (photos.length > 1 ? 0.34 : 0.5), H * 0.36);
    const spots =
      photos.length > 2
        ? [
            [0.32, 0.3, -8],
            [0.75, 0.33, 8],
            [0.535, 0.36, 1.5],
          ]
        : photos.length === 2
          ? [
              [0.36, 0.32, -6],
              [0.68, 0.36, 4],
            ]
          : [[0.53, 0.35, -2]];
    for (const [k, item] of photos.entries()) {
      const [fx, fy, tilt] = spots[k]!;
      await mount(
        p,
        item,
        { x: W * fx! - s / 2, y: H * fy! - s / 2, w: s, h: s },
        {
          tilt,
          border: s * 0.06,
          foot: s * 0.22,
          shadow: 0.5,
        },
      );
    }
    const end = title(
      p,
      input.title,
      W * 0.53,
      H * (wide ? 0.68 : 0.64),
      { w: W * 0.84, h: H * 0.2, lines: 2 },
      mm(28 * u),
      { face: 'script', weight: 700, align: 'center', color: '#fffdf5' },
    );
    if (input.subtitle)
      line(p, input.subtitle, W * 0.53, end + mm(8 * u), mm(5.4 * u), {
        align: 'center',
        color: '#fffdf5',
        max: W * 0.8,
      });
  }
  if (input.style !== 'editorial') spineFold(p, mm(13));
  coverLight(p);
}

const coverAspect = (item: MediaItem | null, least: number, most: number) =>
  item?.width && item.height ? Math.min(most, Math.max(least, item.width / item.height)) : 1;

/** Title and subtitle standing on a baseline at the bottom, left aligned. */
async function words(
  p: PageArt,
  input: JournalInput,
  x: number,
  w: number,
  bottom: number,
  color: string,
  face: 'serif',
  size: number,
) {
  const { ctx, mm } = p;
  const u = unit(input.trim);
  const sub = input.subtitle ? mm(11 * u) : 0;
  // Two lines when one would make the title small.
  ctx.font = font(face, size, 600);
  const two = ctx.measureText(input.title).width > w * 1.05;
  const h = size * (two ? 2.2 : 1.1);
  title(p, input.title, x, bottom - sub - h, { w, h, lines: two ? 2 : 1 }, size, {
    face,
    weight: 600,
    color,
  });
  if (input.subtitle) line(p, input.subtitle, x, bottom, mm(6 * u), { color, max: w });
}

function drawBack(p: PageArt, input: JournalInput) {
  const { ctx, W, H, mm, bleed } = p;
  material(p, input.style);
  const color = {
    travel: '#ecd2a4',
    editorial: '#6d6f75',
    field: '#3b2a17',
    midnight: '#b9bdc2',
    instant: '#fffdf5',
  }[input.style];
  if (input.style === 'field') {
    ctx.fillStyle = 'rgba(32,26,22,.94)';
    ctx.fillRect(mm(12), -bleed, mm(4.4), H + 2 * bleed);
  }
  line(p, 'Made with Momento', W / 2, H - mm(17), mm(3.4), { align: 'center', color });
  coverLight(p);
}
