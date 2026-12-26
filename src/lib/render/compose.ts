import {
  canvasToBlob,
  context2d,
  createCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../canvas.ts';
import { cropCutsFaces, faceAwareCrop, manualCrop } from './crop.ts';
import { fontCss } from './fonts.ts';
import { applyLook } from './looks.ts';
import type { Cell, Page, TextBlock, TextBox } from './recipe.ts';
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

/** Fine woven threads, for wedding linen. */
function drawLinen(ctx: AnyContext2D, W: number, H: number) {
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.strokeStyle = '#6b5a3a';
  ctx.lineWidth = Math.max(1, W / 1400);
  const step = Math.max(3, W / 260);
  ctx.beginPath();
  for (let x = 0; x < W; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = 0; y < H; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** Light film grain over a dark page. */
function drawGrain(ctx: AnyContext2D, W: number, H: number) {
  const tile = createCanvas(192, 192);
  const t = context2d(tile);
  const img = t.createImageData(192, 192);
  let r = 987654;
  for (let i = 0; i < img.data.length; i += 4) {
    r = (r * 1103515245 + 12345) >>> 0;
    const v = (r >>> 24) & 255;
    // Sparse, faint light specks: reads as film grain without looking like static.
    img.data[i] = 255;
    img.data[i + 1] = 245;
    img.data[i + 2] = 230;
    img.data[i + 3] = v > 236 ? 26 : v > 200 ? 9 : 0;
  }
  t.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(tile as CanvasImageSource, 'repeat');
  if (pattern) {
    ctx.save();
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

/**
 * Small decorations for album designs. 'under' ones sit on the paper behind
 * the photos; 'over' ones (a travel stamp) overlap them a little.
 */
function drawOrnament(
  ctx: AnyContext2D,
  page: Page,
  W: number,
  H: number,
  layer: 'under' | 'over',
) {
  const kind = page.ornament ?? 'none';
  if (kind === 'none') return;
  const accent = page.accent ?? '#999';
  ctx.save();
  if (layer === 'under' && kind === 'frame') {
    // A fine double rule inside the page edge.
    ctx.strokeStyle = accent;
    const m = W * 0.035;
    ctx.lineWidth = Math.max(1, W * 0.0022);
    ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
    ctx.lineWidth = Math.max(1, W * 0.0009);
    const m2 = m + W * 0.008;
    ctx.strokeRect(m2, m2, W - 2 * m2, H - 2 * m2);
  } else if (layer === 'under' && kind === 'rule') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(W * 0.09, H * 0.055, W * 0.08, Math.max(1, W * 0.002));
  } else if (layer === 'under' && kind === 'confetti') {
    // Scattered dots and short streamers in the margins, the same on every render.
    let r = 4242 + Math.round(W);
    const rand = () => ((r = (r * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;
    const colours = [accent, '#ffd166', '#6ec6ff', '#9be2b0', '#c9b6e8'];
    for (let i = 0; i < 46; i += 1) {
      const edge = rand();
      // Keep to a band around the edges so photos are clear.
      const band = W * 0.07;
      let x = rand() * W;
      let y = rand() * H;
      if (edge < 0.25) y = rand() * band;
      else if (edge < 0.5) y = H - rand() * band;
      else if (edge < 0.75) x = rand() * band;
      else x = W - rand() * band;
      ctx.fillStyle = colours[i % colours.length]!;
      ctx.globalAlpha = 0.75;
      const s = W * (0.004 + rand() * 0.006);
      if (i % 3 === 0) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-s * 1.6, -s * 0.4, s * 3.2, s * 0.8);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (layer === 'under' && kind === 'sprockets') {
    // Film strip edges with sprocket holes, down both sides.
    const bw = W * 0.055;
    ctx.fillStyle = '#0b0a0c';
    ctx.fillRect(0, 0, bw, H);
    ctx.fillRect(W - bw, 0, bw, H);
    ctx.fillStyle = 'rgba(240,235,225,0.85)';
    const hw = bw * 0.42;
    const hh = bw * 0.3;
    const step = bw * 0.75;
    for (let y = step / 2; y < H; y += step) {
      ctx.fillRect((bw - hw) / 2, y - hh / 2, hw, hh);
      ctx.fillRect(W - bw + (bw - hw) / 2, y - hh / 2, hw, hh);
    }
  } else if (layer === 'over' && kind === 'stamp' && page.stampText) {
    // A round postmark in the top corner, slightly faded.
    const cx = W * 0.83;
    const cy = H * 0.085;
    const rad = W * 0.075;
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = Math.max(1, W * 0.003);
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let px = rad * 0.34;
    ctx.font = fontCss('sans', px);
    while (ctx.measureText(page.stampText).width > rad * 1.45 && px > rad * 0.15) {
      px *= 0.9;
      ctx.font = fontCss('sans', px);
    }
    ctx.fillText(page.stampText, 0, 0);
    // Wavy cancellation lines to the left.
    ctx.beginPath();
    for (let k = -1; k <= 1; k += 1) {
      const y = k * rad * 0.35;
      ctx.moveTo(-rad * 2.6, y);
      for (let x = -rad * 2.6; x < -rad * 1.1; x += rad * 0.2)
        ctx.quadraticCurveTo(x + rad * 0.05, y - rad * 0.12, x + rad * 0.1, y);
    }
    ctx.stroke();
  }
  ctx.restore();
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
    if (cell.crop) {
      // Cropped by hand: show exactly what the user chose.
      const c = manualCrop(bitmap.width, bitmap.height, dw / dh, cell.crop);
      t.drawImage(bitmap, c.sx, c.sy, c.sw, c.sh, 0, 0, dw, dh);
    } else if (cropCutsFaces(bitmap.width, bitmap.height, dw / dh, faces)) {
      // Cropping would cut someone: show the whole photo on a soft copy of itself.
      const cover = faceAwareCrop(bitmap.width, bitmap.height, dw / dh, null);
      const small = createCanvas(
        Math.max(1, Math.round(dw / 16)),
        Math.max(1, Math.round(dh / 16)),
      );
      const sc = context2d(small);
      sc.drawImage(bitmap, cover.sx, cover.sy, cover.sw, cover.sh, 0, 0, small.width, small.height);
      t.imageSmoothingEnabled = true;
      t.imageSmoothingQuality = 'high';
      t.drawImage(small as CanvasImageSource, 0, 0, dw, dh);
      t.fillStyle = 'rgba(0,0,0,0.18)';
      t.fillRect(0, 0, dw, dh);
      const k = Math.min(dw / bitmap.width, dh / bitmap.height);
      const w = bitmap.width * k;
      const h = bitmap.height * k;
      t.drawImage(bitmap, (dw - w) / 2, (dh - h) / 2, w, h);
    } else {
      const crop = faceAwareCrop(bitmap.width, bitmap.height, dw / dh, faces);
      t.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh);
    }
    const data = t.getImageData(0, 0, dw, dh);
    applyLook(data.data, dw, dh, page.look, hashSeed(cell.itemId));
    t.putImageData(data, 0, 0);
  } else {
    t.fillStyle = '#ccc';
    t.fillRect(0, 0, dw, dh);
  }
  const shape = cell.shape ?? 'rect';
  const x0 = -pw / 2;
  const y0 = -ph / 2 + offY;
  if (shape !== 'rect') {
    // Shaped photos: the shadow follows the outline, then the photo is clipped to it.
    shapePath(ctx, shape, x0, y0, pw, ph, W);
    if (cell.frame === 'shadow') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = W * 0.014;
      ctx.shadowOffsetY = W * 0.005;
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.clip();
    ctx.drawImage(tmp as CanvasImageSource, x0, y0, pw, ph);
    ctx.restore();
    if (shape === 'circle' || shape === 'oval') {
      // A thin light ring gives round photos a finished edge.
      shapePath(ctx, shape, x0, y0, pw, ph, W);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(1, W * 0.004);
      ctx.stroke();
    }
  } else {
    if (cell.frame === 'shadow') {
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = W * 0.014;
      ctx.shadowOffsetY = W * 0.005;
    }
    ctx.drawImage(tmp as CanvasImageSource, x0, y0, pw, ph);
  }
  ctx.shadowColor = 'transparent';
  if (cell.corners && (shape === 'rect' || shape === 'rounded'))
    drawCorners(ctx, x0, y0, pw, ph, W);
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

/** The outline of a shaped photo, as the current path. */
function shapePath(
  ctx: AnyContext2D,
  shape: Exclude<NonNullable<Cell['shape']>, 'rect'>,
  x: number,
  y: number,
  w: number,
  h: number,
  W: number,
) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
  } else if (shape === 'oval') {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (shape === 'arch') {
    // A window arch: a half circle on top of a rectangle.
    const r = Math.min(w / 2, h * 0.6);
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    const r = Math.min(w, h, W) * 0.06;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

/** Photo-mount corners: small dark triangles holding each corner. */
function drawCorners(ctx: AnyContext2D, x: number, y: number, w: number, h: number, W: number) {
  const s = Math.min(w, h) * 0.12;
  const inset = W * 0.002;
  ctx.save();
  ctx.fillStyle = 'rgba(38,34,40,0.9)';
  const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  };
  tri(x - inset, y - inset, x + s, y - inset, x - inset, y + s);
  tri(x + w + inset, y - inset, x + w - s, y - inset, x + w + inset, y + s);
  tri(x - inset, y + h + inset, x + s, y + h + inset, x - inset, y + h - s);
  tri(x + w + inset, y + h + inset, x + w - s, y + h + inset, x + w + inset, y + h - s);
  ctx.restore();
}

function luminance(color: string): number {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return 1;
  const n = parseInt(m[1]!, 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function wrap(ctx: AnyContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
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
  return lines.slice(0, maxLines);
}

interface TextMetrics {
  lines: string[];
  titlePx: number;
  subPx: number;
  lineH: number;
  blockH: number;
  padX: number;
  maxW: number;
  body: string[];
  bodyPx: number;
}

/** Story paragraphs: an italic serif (or the handwriting), a little smaller than the subtitle. */
const bodyFont = (text: TextBlock) => (text.font === 'script' ? 'script' : 'serif');

function measureText(ctx: AnyContext2D, text: TextBlock, W: number, H: number): TextMetrics {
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
  const bodyPx = basePx * (text.font === 'script' ? 0.36 : 0.3);
  let body: string[] = [];
  if (text.body) {
    ctx.font = fontCss(bodyFont(text), bodyPx);
    body = wrap(ctx, text.body, maxW * 0.86, 6);
  }
  const blockH =
    lines.length * lineH +
    (text.subtitle ? subPx * 1.8 : 0) +
    (body.length ? bodyPx * (0.9 + body.length * 1.45) : 0);
  return { lines, titlePx, subPx, lineH, blockH, padX, maxW, body, bodyPx };
}

/** Space between the photos and a caption placed 'below' them. */
const BELOW_GAP = 0.035;

/** Where a page's text block sits, in pixels; `moved` when placed by hand. */
function textRect(
  ctx: AnyContext2D,
  text: TextBlock,
  W: number,
  H: number,
  rects: readonly Rect[],
): { box: Rect; moved: boolean } {
  const { blockH, padX, maxW } = measureText(ctx, text, W, H);
  if (text.x !== undefined || text.y !== undefined) {
    const cx = (text.x ?? 0.5) * W;
    const cy = (text.y ?? 0.5) * H;
    const x = Math.min(W - maxW * 0.3, Math.max(-maxW * 0.7, cx - maxW / 2));
    // Keep the whole block on the page, top to bottom.
    const y = Math.min(H - blockH, Math.max(0, cy - blockH / 2));
    return { box: { x, y, w: maxW, h: blockH }, moved: true };
  }
  const edge = H * 0.07;
  const photosBottom = rects.length ? Math.max(...rects.map((r) => r.y + r.h)) : H - edge;
  const top =
    text.position === 'top'
      ? edge
      : text.position === 'center'
        ? (H - blockH) / 2
        : text.position === 'below'
          ? Math.min(photosBottom + H * BELOW_GAP, H - edge - blockH)
          : H - edge - blockH;
  return { box: { x: padX, y: top, w: maxW, h: blockH }, moved: false };
}

/** Free text boxes: lines of text centred on (x, y), with a shadow or a pill for contrast. */
function boxMetrics(ctx: AnyContext2D, b: TextBox, W: number) {
  const px = Math.max(6, b.size * W);
  ctx.font = fontCss(b.font, px);
  const lines = (b.text || ' ').split('\n');
  const widths = lines.map((l) => ctx.measureText(l).width);
  const w = Math.max(...widths, px);
  const lineH = px * 1.18;
  return { px, lines, w, h: lines.length * lineH, lineH };
}

function drawBoxes(ctx: AnyContext2D, page: Page, W: number, H: number) {
  for (const b of page.boxes ?? []) {
    if (!b.text.trim()) continue;
    const { px, lines, w, h, lineH } = boxMetrics(ctx, b, W);
    ctx.save();
    ctx.translate(b.x * W, b.y * H);
    if (b.rotate) ctx.rotate((b.rotate * Math.PI) / 180);
    if (b.pill) {
      const padX = px * 0.55;
      const padY = px * 0.3;
      ctx.fillStyle = luminance(b.color) > 0.5 ? 'rgba(20,16,28,0.72)' : 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.roundRect(-w / 2 - padX, -h / 2 - padY, w + 2 * padX, h + 2 * padY, px * 0.5);
      ctx.fill();
    } else if (luminance(b.color) > 0.6) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = px * 0.25;
      ctx.shadowOffsetY = px * 0.05;
    }
    ctx.fillStyle = b.color;
    ctx.font = fontCss(b.font, px);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + lineH * (i + 0.5)));
    ctx.restore();
  }
}

/** The photo inside a cell's frame (borders and the polaroid strip taken off). */
export function photoRect(cell: Cell, rect: Rect, W: number): Rect {
  if (cell.frame !== 'border' && cell.frame !== 'polaroid') return rect;
  const border = W * (cell.frame === 'polaroid' ? 0.022 : 0.014);
  const bottomExtra = cell.frame === 'polaroid' ? W * 0.06 : 0;
  return {
    x: rect.x + border,
    y: rect.y + border,
    w: rect.w - 2 * border,
    h: rect.h - 2 * border - bottomExtra,
  };
}

export interface PageLayout {
  cells: Rect[];
  /** The photo area of each cell, inside any frame. */
  photos: Rect[];
  text: Rect | null;
  boxes: Rect[];
}

/** Where everything on a page is drawn, in pixels, for the hand editor's overlays. */
export function layoutPage(page: Page, W: number, H: number): PageLayout {
  const ctx = context2d(createCanvas(4, 4));
  const rects = page.cells.map((cell) => cellRect(page, cell, W, H));
  if (page.text?.position === 'below' && page.text.y === undefined && rects.length)
    centreWithCaption(ctx, page, rects, W, H);
  const text =
    page.text && (page.text.title || page.text.subtitle)
      ? textRect(ctx, page.text, W, H, rects).box
      : null;
  const boxes = (page.boxes ?? []).map((b) => {
    const m = boxMetrics(ctx, b, W);
    const pad = b.pill ? m.px * 0.55 : m.px * 0.15;
    return {
      x: b.x * W - m.w / 2 - pad,
      y: b.y * H - m.h / 2 - pad,
      w: m.w + 2 * pad,
      h: m.h + 2 * pad,
    };
  });
  const photos = page.cells.map((c, i) => photoRect(c, rects[i]!, W));
  return { cells: rects, photos, text, boxes };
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
  const { lines, titlePx, subPx, lineH, blockH, maxW, body, bodyPx } = measureText(ctx, text, W, H);
  const { box, moved } = textRect(ctx, text, W, H, rects);
  const top = box.y;
  const padX = box.x;
  const overPhoto = rects.some(
    (r) => r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y,
  );
  const ink = luminance(page.background) > 0.5 ? '#231e30' : '#fbf8f4';
  const color = text.color !== 'auto' ? text.color : overPhoto ? '#ffffff' : ink;

  if (overPhoto && text.color === 'auto') {
    // A soft scrim keeps white text readable on bright photos.
    const pos = moved ? 'center' : text.position;
    const y0 =
      pos === 'top'
        ? 0
        : pos === 'center' || pos === 'below'
          ? top - blockH * 0.4
          : top - blockH * 0.6;
    const y1 =
      pos === 'top'
        ? top + blockH * 1.6
        : pos === 'center' || pos === 'below'
          ? top + blockH * 1.4
          : H;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    const dark = 'rgba(15,12,22,0.55)';
    const clear = 'rgba(15,12,22,0)';
    if (pos === 'top') {
      g.addColorStop(0, dark);
      g.addColorStop(1, clear);
    } else if (pos === 'bottom') {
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
  const x = text.align === 'center' ? padX + maxW / 2 : padX;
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
  if (body.length) {
    ctx.font = fontCss(bodyFont(text), bodyPx);
    ctx.globalAlpha = 0.88;
    const y0 = top + lines.length * lineH + (text.subtitle ? subPx * 1.8 : 0) + bodyPx * 1.35;
    body.forEach((line, i) => ctx.fillText(line, x, y0 + i * bodyPx * 1.45));
    ctx.globalAlpha = 1;
  }
}

function drawPageNumber(ctx: AnyContext2D, page: Page, W: number, H: number, rects: Rect[]) {
  const px = Math.max(9, W * 0.017);
  const x = W / 2;
  const y = H - Math.max(H * 0.022, page.margin * W * 0.45);
  const onPhoto = rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  ctx.save();
  ctx.font = fontCss('sans', px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = onPhoto ? '#ffffff' : luminance(page.background) > 0.5 ? '#231e30' : '#fbf8f4';
  ctx.globalAlpha = onPhoto ? 0.85 : 0.5;
  if (onPhoto) {
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = px * 0.6;
  }
  ctx.fillText(String(page.pageNumber), x, y);
  ctx.restore();
}

/**
 * Book-style pages: the photos and the caption under them are centred together,
 * so a single photo doesn't float in the middle with its caption far below.
 */
function centreWithCaption(ctx: AnyContext2D, page: Page, rects: Rect[], W: number, H: number) {
  const text = page.text!;
  const { blockH } = measureText(ctx, text, W, H);
  const top = Math.min(...rects.map((r) => r.y));
  const bottom = Math.max(...rects.map((r) => r.y + r.h));
  const m = Math.max(page.margin * W, H * 0.05);
  const free = H - 2 * m - H * 0.03; // keep room for the page number
  const groupH = bottom - top + H * BELOW_GAP + blockH;
  if (groupH >= free) return;
  const dy = m + (free - groupH) / 2 - top;
  for (const r of rects) r.y += dy;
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
  else if (page.texture === 'linen') drawLinen(ctx, W, H);
  else if (page.texture === 'grain') drawGrain(ctx, W, H);
  drawOrnament(ctx, page, W, H, 'under');

  const rects = page.cells.map((cell) => cellRect(page, cell, W, H));
  if (page.text?.position === 'below' && page.text.y === undefined && rects.length)
    centreWithCaption(ctx, page, rects, W, H);
  for (const [i, cell] of page.cells.entries()) {
    await drawCell(ctx, page, cell, rects[i]!, lookup, W);
  }
  drawOrnament(ctx, page, W, H, 'over');
  if (page.text) drawText(ctx, page, page.text, W, H, rects);
  drawBoxes(ctx, page, W, H);
  if (page.pageNumber) drawPageNumber(ctx, page, W, H, rects);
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
