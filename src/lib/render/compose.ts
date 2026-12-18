import {
  canvasToBlob,
  context2d,
  createCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../canvas.ts';
import { faceAwareCrop } from './crop.ts';
import { fontCss } from './fonts.ts';
import { applyLook } from './looks.ts';
import type { Cell, Page, TextBlock } from './recipe.ts';
import type { RenderSource } from './sources.ts';

export type SourceLookup = (itemId: string, longSide: number) => Promise<RenderSource | null>;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function cellRect(page: Page, cell: Cell, W: number, H: number): Rect {
  const m = page.margin * W;
  const cw = W - 2 * m;
  const ch = H - 2 * m;
  const g = (page.gap * W) / 2;
  // Gaps are applied on inner edges only.
  const left = cell.x <= 0.001 ? 0 : g;
  const right = cell.x + cell.w >= 0.999 ? 0 : g;
  const top = cell.y <= 0.001 ? 0 : g;
  const bottom = cell.y + cell.h >= 0.999 ? 0 : g;
  return {
    x: m + cell.x * cw + left,
    y: m + cell.y * ch + top,
    w: cell.w * cw - left - right,
    h: cell.h * ch - top - bottom,
  };
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function drawPaper(ctx: AnyContext2D, W: number, H: number) {
  // Soft fibres: low-contrast speckle that reads as paper at print size.
  const tile = createCanvas(256, 256);
  const t = context2d(tile);
  const img = t.createImageData(256, 256);
  let r = 12345;
  for (let i = 0; i < img.data.length; i += 4) {
    r = (r * 1103515245 + 12345) >>> 0;
    const v = (r >>> 24) % 24;
    img.data[i] = 0;
    img.data[i + 1] = 0;
    img.data[i + 2] = 0;
    img.data[i + 3] = v;
  }
  t.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

async function drawCell(
  ctx: AnyContext2D,
  page: Page,
  cell: Cell,
  rect: Rect,
  lookup: SourceLookup,
  W: number,
) {
  const src = await lookup(cell.itemId, Math.max(rect.w, rect.h));
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  if (cell.rotate) ctx.rotate((cell.rotate * Math.PI) / 180);

  // Photo area inside any frame.
  let pw = rect.w;
  let ph = rect.h;
  let offY = 0;
  if (cell.frame === 'border' || cell.frame === 'polaroid') {
    const border = W * (cell.frame === 'polaroid' ? 0.022 : 0.014);
    const bottomExtra = cell.frame === 'polaroid' ? W * 0.06 : 0;
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = W * 0.012;
    ctx.shadowOffsetY = W * 0.004;
    ctx.fillStyle = '#fdfcf9';
    ctx.fillRect(-rect.w / 2, -rect.h / 2, rect.w, rect.h);
    ctx.shadowColor = 'transparent';
    pw = rect.w - 2 * border;
    ph = rect.h - 2 * border - bottomExtra;
    offY = -bottomExtra / 2;
    if (cell.caption && cell.frame === 'polaroid') {
      ctx.fillStyle = '#3a3346';
      ctx.font = fontCss('script', bottomExtra * 0.72);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cell.caption, 0, rect.h / 2 - border / 2 - bottomExtra / 2, pw);
    }
  }

  const dw = Math.max(1, Math.round(pw));
  const dh = Math.max(1, Math.round(ph));
  const tmp = createCanvas(dw, dh);
  const t = context2d(tmp);
  if (src) {
    const { bitmap, faces } = src;
    const crop = faceAwareCrop(bitmap.width, bitmap.height, dw / dh, faces);
    t.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh);
    const data = t.getImageData(0, 0, dw, dh);
    applyLook(data.data, dw, dh, page.look, hashSeed(cell.itemId));
    t.putImageData(data, 0, 0);
  } else {
    t.fillStyle = '#ccc';
    t.fillRect(0, 0, dw, dh);
  }
  if (cell.frame === 'shadow') {
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = W * 0.014;
    ctx.shadowOffsetY = W * 0.005;
  }
  ctx.drawImage(tmp as CanvasImageSource, -pw / 2, -ph / 2 + offY, pw, ph);
  ctx.shadowColor = 'transparent';
  if (cell.tape) {
    // Washi tape: a translucent strip across the top edge, slightly askew.
    ctx.save();
    ctx.translate(0, -rect.h / 2);
    ctx.rotate(((hashSeed(cell.itemId) % 9) - 4) * (Math.PI / 180));
    ctx.fillStyle = 'rgba(244, 222, 170, 0.78)';
    const tw = Math.min(rect.w * 0.42, W * 0.16);
    const th = W * 0.032;
    ctx.fillRect(-tw / 2, -th / 2, tw, th);
    ctx.restore();
  }
  ctx.restore();
}

function luminance(color: string): number {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return 1;
  const n = parseInt(m[1]!, 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function wrap(ctx: AnyContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function drawText(
  ctx: AnyContext2D,
  page: Page,
  text: TextBlock,
  W: number,
  H: number,
  rects: Rect[],
) {
  if (!text.title && !text.subtitle) return;
  const basePx = Math.min(W, H) * 0.085 * text.size * (text.font === 'script' ? 1.25 : 1);
  const subPx = basePx * (text.font === 'script' ? 0.42 : 0.36);
  const padX = W * 0.07;
  const maxW = W - 2 * padX;

  // Long titles shrink (down to 60%) until they fit on two lines.
  let titlePx = basePx;
  ctx.font = fontCss(text.font, titlePx);
  let lines = text.title ? wrap(ctx, text.title, maxW) : [];
  while (lines.length > 2 && titlePx > basePx * 0.6) {
    titlePx *= 0.9;
    ctx.font = fontCss(text.font, titlePx);
    lines = wrap(ctx, text.title, maxW);
  }
  const lineH = titlePx * 1.12;
  const blockH = lines.length * lineH + (text.subtitle ? subPx * 1.8 : 0);
  const edge = H * 0.07;
  const top =
    text.position === 'top'
      ? edge
      : text.position === 'center'
        ? (H - blockH) / 2
        : H - edge - blockH;
  const box: Rect = { x: padX, y: top, w: maxW, h: blockH };

  const overPhoto = rects.some(
    (r) => r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y,
  );
  const ink = luminance(page.background) > 0.5 ? '#231e30' : '#fbf8f4';
  const color = text.color !== 'auto' ? text.color : overPhoto ? '#ffffff' : ink;

  if (overPhoto && text.color === 'auto') {
    // A soft scrim keeps white text readable on bright photos.
    const y0 =
      text.position === 'top'
        ? 0
        : text.position === 'center'
          ? top - blockH * 0.4
          : top - blockH * 0.6;
    const y1 =
      text.position === 'top'
        ? top + blockH * 1.6
        : text.position === 'center'
          ? top + blockH * 1.4
          : H;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    const dark = 'rgba(15,12,22,0.55)';
    const clear = 'rgba(15,12,22,0)';
    if (text.position === 'top') {
      g.addColorStop(0, dark);
      g.addColorStop(1, clear);
    } else if (text.position === 'bottom') {
      g.addColorStop(0, clear);
      g.addColorStop(1, dark);
    } else {
      g.addColorStop(0, clear);
      g.addColorStop(0.5, 'rgba(15,12,22,0.4)');
      g.addColorStop(1, clear);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, y1 - y0);
  }

  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = text.align === 'center' ? 'center' : 'left';
  const x = text.align === 'center' ? W / 2 : padX;
  ctx.font = fontCss(text.font, titlePx);
  lines.forEach((line, i) => ctx.fillText(line, x, top + titlePx + i * lineH));
  if (text.subtitle) {
    const subFont = text.font === 'script' ? 'script' : 'sans';
    ctx.font = fontCss(subFont, subPx);
    if ('letterSpacing' in ctx && subFont === 'sans')
      ctx.letterSpacing = `${Math.round(subPx * 0.08)}px`;
    const label = subFont === 'sans' ? text.subtitle.toUpperCase() : text.subtitle;
    ctx.globalAlpha = 0.9;
    ctx.fillText(
      label,
      x,
      top + lines.length * lineH + subPx * 1.5 + (lines.length ? 0 : titlePx * 0.2),
    );
    ctx.globalAlpha = 1;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
}

/** Render one page of a recipe to a canvas of W x H pixels. */
export async function renderPage(
  page: Page,
  W: number,
  H: number,
  lookup: SourceLookup,
): Promise<AnyCanvas> {
  const canvas = createCanvas(W, H);
  const ctx = context2d(canvas);
  ctx.fillStyle = page.background;
  ctx.fillRect(0, 0, W, H);
  if (page.texture === 'paper') drawPaper(ctx, W, H);

  const rects: Rect[] = [];
  for (const cell of page.cells) {
    const rect = cellRect(page, cell, W, H);
    rects.push(rect);
    await drawCell(ctx, page, cell, rect, lookup, W);
  }
  if (page.text) drawText(ctx, page, page.text, W, H, rects);
  return canvas;
}

export async function renderPageBlob(
  page: Page,
  W: number,
  H: number,
  lookup: SourceLookup,
  quality = 0.92,
) {
  const canvas = await renderPage(page, W, H, lookup);
  return canvasToBlob(canvas, 'image/jpeg', quality);
}
