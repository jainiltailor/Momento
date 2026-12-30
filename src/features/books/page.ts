/** A page canvas measured in millimetres, with room for bleed. */
import type { Trim } from '../album/layouts.ts';
import {
  alphaContext2d,
  createCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../../lib/canvas.ts';
import { FONT_FAMILY } from '../../lib/render/fonts.ts';
import { noiseTile, tileOver } from '../../lib/render/paper.ts';
import { drawSpaced, fitFont, spacedWidth } from '../stamps/text.ts';

export interface PageArt {
  canvas: AnyCanvas;
  ctx: AnyContext2D;
  /** Trim size in pixels; (0, 0) is the trimmed corner. */
  W: number;
  H: number;
  /** Bleed in pixels: paint backgrounds this far past the edge. */
  bleed: number;
  /** Millimetres to pixels. */
  mm: (v: number) => number;
  trim: Trim;
}

export function openPage(trim: Trim, pxPerMm: number, bleedMm = 0): PageArt {
  const full = (v: number) => Math.round((v + 2 * bleedMm) * pxPerMm);
  const canvas = createCanvas(full(trim.w), full(trim.h));
  const ctx = alphaContext2d(canvas);
  const bleed = bleedMm * pxPerMm;
  ctx.translate(bleed, bleed);
  return {
    canvas,
    ctx,
    bleed,
    trim,
    W: trim.w * pxPerMm,
    H: trim.h * pxPerMm,
    mm: (v) => v * pxPerMm,
  };
}

/** Paper colour to the very edge, with grain and a few cloudy marks. */
export function paintPaper(p: PageArt, color: string, grain: number, clouds: number, seed: number) {
  const { ctx, canvas } = p;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const s = seed % 3;
  // About the same grain on paper whatever the resolution.
  const fine = p.mm(0.17);
  if (grain) tileOver(ctx, noiseTile(256, 90, 300 + s, fine), canvas.width, canvas.height, grain);
  if (clouds)
    tileOver(ctx, noiseTile(64, 150, 310 + s, p.mm(2.6)), canvas.width, canvas.height, clouds);
  ctx.restore();
}

type Face = 'serif' | 'script' | 'display' | 'sans';

/** A font at an exact, possibly fractional, pixel size. */
export const font = (face: Face, px: number, weight = 500, italic = false) =>
  `${italic ? 'italic ' : ''}${face === 'display' ? 400 : weight} ${px.toFixed(2)}px ${FONT_FAMILY[face]}`;

export interface TextOptions {
  face?: Face;
  weight?: number;
  italic?: boolean;
  /** Letter spacing in pixels. */
  spacing?: number;
  align?: 'left' | 'center' | 'right';
  color?: string | CanvasGradient;
  /** Shrink to this width. */
  max?: number;
}

/** One line of text on its baseline; returns the size used. */
export function line(
  p: PageArt,
  text: string,
  x: number,
  y: number,
  px: number,
  o: TextOptions = {},
) {
  const { ctx } = p;
  const css = (z: number) => font(o.face ?? 'serif', z, o.weight, o.italic);
  ctx.textBaseline = 'alphabetic';
  if (o.color) ctx.fillStyle = o.color;
  let used = px;
  if (o.max) used = fitFont(ctx, text, css, px, o.max, o.spacing);
  else ctx.font = css(px);
  drawSpaced(ctx, text, x, y, o.spacing ?? 0, o.align ?? 'left');
  return used;
}

/** Break text into lines that fit, the last one cut with "…" when there are too many. */
export function wrap(
  ctx: AnyContext2D,
  text: string,
  max: number,
  lines: number,
  spacing = 0,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let now = '';
  const fits = (t: string) => spacedWidth(ctx, t, spacing) <= max;
  for (const w of words) {
    const next = now ? `${now} ${w}` : w;
    if (fits(next) || !now) now = next;
    else {
      out.push(now);
      now = w;
    }
  }
  if (now) out.push(now);
  if (out.length <= lines) return out;
  let last = out.slice(lines - 1).join(' ');
  while (last && !fits(`${last}…`)) last = last.slice(0, -1).trimEnd();
  return [...out.slice(0, lines - 1), `${last}…`];
}

/**
 * A title that may take several lines: the largest size at which it fits the
 * box. Returns where the text ends.
 */
export function title(
  p: PageArt,
  text: string,
  x: number,
  top: number,
  box: { w: number; h: number; lines: number },
  px: number,
  o: TextOptions = {},
): number {
  const { ctx } = p;
  const css = (z: number) => font(o.face ?? 'serif', z, o.weight, o.italic);
  let size = px;
  let rows: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    ctx.font = css(size);
    rows = wrap(ctx, text, box.w, 99, o.spacing);
    const wide = rows.some((r) => spacedWidth(ctx, r, o.spacing ?? 0) > box.w);
    if (!wide && rows.length <= box.lines && rows.length * size * 1.08 <= box.h) break;
    size *= 0.94;
  }
  let y = top + size * 0.86;
  for (const r of rows.slice(0, box.lines)) {
    line(p, r, x, y, size, { ...o, max: undefined });
    y += size * 1.08;
  }
  return y - size * 0.86;
}

/** The fold beside a hard cover's spine, drawn on the front. */
export function spineFold(p: PageArt, width: number) {
  const { ctx, H, bleed } = p;
  const g = ctx.createLinearGradient(0, 0, width, 0);
  g.addColorStop(0, 'rgba(0,0,0,.25)');
  g.addColorStop(0.5, 'rgba(255,255,255,.08)');
  g.addColorStop(0.75, 'rgba(0,0,0,.35)');
  g.addColorStop(0.88, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-bleed, -bleed, width + bleed, H + 2 * bleed);
}

/** Soft light from the top left, so a cover isn't flat. */
export function coverLight(p: PageArt) {
  const { ctx, W, H, bleed } = p;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,255,255,.15)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,.22)');
  ctx.fillStyle = g;
  ctx.fillRect(-bleed, -bleed, W + 2 * bleed, H + 2 * bleed);
}
