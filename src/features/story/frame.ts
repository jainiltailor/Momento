/**
 * Drawing one frame of a story video at time t. Shared by the live preview
 * and the final render, so what you preview is what you download.
 *
 * Effects are drawn with plain canvas calls (no filters needed), so they work
 * the same in every browser: whip pans with motion smear, zoom punches with
 * radial blur, glitch slices, shutter bars, light leaks, beat pulses, shake,
 * blurred-background frames, photo-dump polaroids and kinetic titles.
 */
import { createCanvas, type AnyCanvas, type AnyContext2D } from '../../lib/canvas.ts';
import { cropCutsFaces, faceAwareCrop, faceBox } from '../../lib/render/crop.ts';
import { fontCss } from '../../lib/render/fonts.ts';
import { groupWords } from '../speech/words.ts';
import type { FontId, LookMood } from '../../lib/render/recipe.ts';
import type { FaceBox } from '../analysis/faces.ts';
import { transitionTime } from './timeline.ts';
import { drawLayers } from './design/layers.ts';
import { applyPost } from './fx/post.ts';
import { beatPulse, postFor } from './fx/schedule.ts';
import { drawCutoutShot, hasSubject, shapePath } from './fx/cutout.ts';
import type { Platform } from './plan.ts';
import { type Shot, type ShotItem, type StoryPlan } from './plan.ts';

export interface FrameSource {
  image: CanvasImageSource;
  width: number;
  height: number;
  faces: FaceBox[] | null;
  /** The photo's subject alone (transparent elsewhere), same size, when a story effect needs it. */
  subject?: CanvasImageSource;
  /** Where the subject is, 0..1 of the picture. */
  subjectBox?: { x0: number; y0: number; x1: number; y1: number };
  /** The photo with the subject filled in from around it (for depth). */
  plate?: CanvasImageSource;
  /** Drawn as a layer over something else: no blurred backdrop. */
  layer?: boolean;
}

/** Returns the picture for an item at `localTime` seconds into its shot. */
export type SourceAt = (item: ShotItem, shot: Shot, localTime: number) => FrameSource | null;

const LOOK_FILTER: Record<LookMood, string> = {
  clean: 'contrast(1.04) saturate(1.04)',
  vibrant: 'saturate(1.25) contrast(1.08)',
  vintage: 'sepia(0.25) contrast(0.95) saturate(0.85) brightness(1.02)',
  pastel: 'brightness(1.06) saturate(0.8) contrast(0.9)',
  mono: 'grayscale(1) contrast(1.12)',
};

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const easeOut = (p: number) => 1 - (1 - p) ** 3;
const easeOutBack = (p: number) => {
  const c = 1.6;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Small deterministic noise for glitches, the same in preview and render. */
function noise(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

type Rect = { x: number; y: number; w: number; h: number };

/**
 * The part of a 9:16 frame that Reels and Stories don't cover with buttons,
 * the caption and the account name, as shares of the frame. Meta's Reels
 * margins: 14% top, 35% bottom, 6% each side.
 */
export const SAFE_ZONE = { top: 0.14, bottom: 0.35, side: 0.06 } as const;

export interface SafeZone {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * The parts of a 9:16 video each app covers with its buttons and text, as
 * shares of the frame. Instagram, TikTok and Shorts follow the platforms'
 * own templates (1080 x 1920: Reels 269/672/65 px, TikTok 240/660/120 px
 * with its buttons, Shorts 288/672/48 and 192 px). WhatsApp Status is our
 * own estimate: the progress bar on top and the reply bar below.
 */
export const SAFE_ZONES: Record<Platform, SafeZone> = {
  instagram: { top: 0.14, bottom: 0.35, left: 0.06, right: 0.06 },
  tiktok: { top: 0.125, bottom: 0.344, left: 0.111, right: 0.16 },
  shorts: { top: 0.15, bottom: 0.35, left: 0.044, right: 0.178 },
  whatsapp: { top: 0.1, bottom: 0.15, left: 0.05, right: 0.05 },
};

/** The zone of the plan being drawn (set by drawFrame). */
let zone: SafeZone = SAFE_ZONES.instagram;
/** Margin for centred text: the larger side, so text stays clear of buttons on either side. */
const side = () => Math.max(zone.left, zone.right);

/** Where a video is, seconds, `local` seconds into its shot, following the shot's speed ramp. */
export function videoTime(shot: Shot, item: ShotItem, local: number): number {
  if (shot.freezeAt !== undefined)
    local = Math.min(local, shot.freezeAt * Math.max(0.001, shot.end - shot.start));
  const r = shot.ramp;
  if (!r) return item.srcIn + local;
  const len = Math.max(0.001, shot.end - shot.start);
  return item.srcIn + r.from * local + ((r.to - r.from) * local * local) / (2 * len);
}

/** Playback speed at `local` seconds into a shot. */
export function rateAt(shot: Shot, local: number): number {
  const r = shot.ramp;
  if (!r) return 1;
  const len = Math.max(0.001, shot.end - shot.start);
  return r.from + (r.to - r.from) * clamp01(local / len);
}

/** A good moment for the cover: the title fully shown, else just after the opening fade. */
export function coverTime(plan: StoryPlan): number {
  const t = plan.title;
  const at = t ? Math.min(t.end - 0.5, t.start + 1.9) : 1.2;
  return Math.max(0, Math.min(at, plan.duration - 0.05));
}

function cells(shot: Shot, W: number, H: number): Rect[] {
  const g = Math.round(W * 0.008);
  if (shot.layout === 'split2') {
    const h = (H - g) / 2;
    return [
      { x: 0, y: 0, w: W, h },
      { x: 0, y: h + g, w: W, h },
    ];
  }
  if (shot.layout === 'split3') {
    const w = (W - 2 * g) / 3;
    return [0, 1, 2].map((k) => ({ x: k * (w + g), y: 0, w, h: H }));
  }
  if (shot.layout === 'grid4') {
    const w = (W - g) / 2;
    const h = (H - g) / 2;
    return [
      { x: 0, y: 0, w, h },
      { x: w + g, y: 0, w, h },
      { x: 0, y: h + g, w, h },
      { x: w + g, y: h + g, w, h },
    ];
  }
  return [{ x: 0, y: 0, w: W, h: H }];
}

/** Zoom pulse on the beats inside a shot, and a short shake as it lands. */
function beatFx(shot: Shot, local: number, W: number, H: number) {
  let bump = 0;
  for (const b of shot.pulses ?? []) {
    if (b > local) break;
    const d = local - b;
    if (d < 0.4) bump = Math.max(bump, Math.exp(-d / 0.09));
  }
  let dx = 0;
  let dy = 0;
  let rot = 0;
  if (shot.fx?.some((f) => f.kind === 'beatShake')) {
    const k = beatPulse(shot, local, 0.08);
    dx += Math.sin(local * 97) * W * 0.012 * k;
    dy += Math.cos(local * 73) * H * 0.008 * k;
    rot += Math.sin(local * 51) * 0.01 * k;
  }
  if (shot.shake && local < 0.4) {
    const decay = (1 - local / 0.4) ** 2;
    dx = Math.sin(local * 95) * W * 0.016 * decay;
    dy = Math.cos(local * 71) * H * 0.01 * decay;
    rot = Math.sin(local * 53) * 0.012 * decay;
  }
  return { scale: 1 + 0.045 * bump, dx, dy, rot };
}

// One small reusable canvas pair for blurred backgrounds (downscale, then upscale).
let blurA: { canvas: AnyCanvas; ctx: AnyContext2D } | null = null;
let blurB: { canvas: AnyCanvas; ctx: AnyContext2D } | null = null;
function scratch(w: number, h: number, which: 'a' | 'b') {
  const cur = which === 'a' ? blurA : blurB;
  if (cur && cur.canvas.width === w && cur.canvas.height === h) return cur;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d') as AnyContext2D;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const made = { canvas, ctx };
  if (which === 'a') blurA = made;
  else blurB = made;
  return made;
}

/** A soft, darkened copy of the picture filling the rect. */
function drawBlurred(ctx: AnyContext2D, src: FrameSource, r: Rect, darken = 0.3) {
  const a = scratch(96, Math.max(1, Math.round((96 * r.h) / r.w)), 'a');
  const b = scratch(24, Math.max(1, Math.round((24 * r.h) / r.w)), 'b');
  const crop = faceAwareCrop(src.width, src.height, r.w / r.h, null);
  a.ctx.drawImage(
    src.image,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    0,
    0,
    a.canvas.width,
    a.canvas.height,
  );
  b.ctx.drawImage(a.canvas as CanvasImageSource, 0, 0, b.canvas.width, b.canvas.height);
  ctx.drawImage(
    b.canvas as CanvasImageSource,
    r.x - r.w * 0.05,
    r.y - r.h * 0.05,
    r.w * 1.1,
    r.h * 1.1,
  );
  ctx.fillStyle = `rgba(0,0,0,${darken})`;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function roundedClip(ctx: AnyContext2D, x: number, y: number, w: number, h: number, rad: number) {
  ctx.beginPath();
  // roundRect is missing in some older browsers.
  const c = ctx as AnyContext2D & { roundRect?: (...a: number[]) => void };
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, rad);
  else ctx.rect(x, y, w, h);
  ctx.clip();
}

/** Cover-crop a source into a rect, with Ken Burns scale and offset. */
function drawCover(
  ctx: AnyContext2D,
  src: FrameSource,
  r: Rect,
  scale: number,
  ox: number,
  oy: number,
  anchor?: { x: number; y: number },
) {
  if (!anchor && cropCutsFaces(src.width, src.height, r.w / r.h, src.faces)) {
    // A crop would cut someone: show the whole picture on a soft copy instead.
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    if (!src.layer) drawBlurred(ctx, src, r, 0.25);
    const k = Math.min(r.w / src.width, r.h / src.height) * (1 + (scale - 1) * 0.4);
    const w = src.width * k;
    const h = src.height * k;
    ctx.drawImage(src.image, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
    ctx.restore();
    return;
  }
  const crop = faceAwareCrop(src.width, src.height, r.w / r.h, src.faces);
  const sw = crop.sw / scale;
  const sh = crop.sh / scale;
  let cx = Math.min(src.width - sw / 2, Math.max(sw / 2, crop.sx + crop.sw / 2 + ox * crop.sw));
  let cy = Math.min(src.height - sh / 2, Math.max(sh / 2, crop.sy + crop.sh / 2 + oy * crop.sh));
  if (anchor && src.subjectBox) {
    // Match cut: the subject's centre goes to the same spot of the frame every time.
    const b = src.subjectBox;
    const sx = ((b.x0 + b.x1) / 2) * src.width;
    const sy = ((b.y0 + b.y1) / 2) * src.height;
    cx = Math.min(src.width - sw / 2, Math.max(sw / 2, sx - (anchor.x - 0.5) * sw));
    cy = Math.min(src.height - sh / 2, Math.max(sh / 2, sy - (anchor.y - 0.5) * sh));
  } else if (src.faces?.length) {
    // Pans and push-ins never move faces out of the frame.
    const b = faceBox(src.width, src.height, src.faces);
    if (b.x1 - b.x0 <= sw) cx = Math.min(Math.max(cx, b.x1 - sw / 2), b.x0 + sw / 2);
    if (b.y1 - b.y0 <= sh) cy = Math.min(Math.max(cy, b.y1 - sh / 2), b.y0 + sh / 2);
  }
  ctx.drawImage(src.image, cx - sw / 2, cy - sh / 2, sw, sh, r.x, r.y, r.w, r.h);
}

const STACK_SPOTS = [
  { x: 0.42, y: 0.36, rot: -7 },
  { x: 0.6, y: 0.52, rot: 6 },
  { x: 0.45, y: 0.66, rot: -3 },
];

/** Photo dump: polaroids land one after another over a blurred background. */
function drawStack(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
) {
  const local = t - shot.start;
  const len = Math.max(0.001, shot.end - shot.start);
  const first = sourceAt(shot.items[0]!, shot, local);
  if (first) drawBlurred(ctx, first, { x: 0, y: 0, w: W, h: H }, 0.45);
  const n = shot.items.length;
  shot.items.forEach((item, k) => {
    const at = (len * 0.8 * k) / n;
    if (local < at) return;
    const p = clamp01((local - at) / 0.24);
    const src = sourceAt(item, shot, local);
    if (!src) return;
    const spot = STACK_SPOTS[k % STACK_SPOTS.length]!;
    const pw = W * 0.6;
    const border = pw * 0.04;
    const photo = pw - 2 * border;
    const ph = photo + border + pw * 0.16;
    const s = 1.35 - 0.35 * easeOutBack(p);
    ctx.save();
    ctx.globalAlpha = clamp01(p * 2);
    ctx.translate(spot.x * W, spot.y * H);
    ctx.rotate(((spot.rot + (1 - p) * 8) * Math.PI) / 180);
    ctx.scale(s, s);
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = W * 0.03;
    ctx.shadowOffsetY = W * 0.01;
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.shadowColor = 'transparent';
    drawCover(ctx, src, { x: -pw / 2 + border, y: -ph / 2 + border, w: photo, h: photo }, 1, 0, 0);
    ctx.restore();
  });
}

const CARD_COLOURS = ['#1d2a5c', '#5c1d3f', '#1d5c4b', '#5c3d1d', '#3b1d5c'];

/** A chapter or closing card: big words over a blurred photo (or a deep colour). */
function drawCard(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  font: FontId,
) {
  const local = t - shot.start;
  const item = shot.items[0];
  const src = item ? sourceAt(item, shot, local) : null;
  if (src) drawBlurred(ctx, src, { x: 0, y: 0, w: W, h: H }, 0.5);
  else {
    ctx.fillStyle = CARD_COLOURS[Math.floor(shot.start * 7) % CARD_COLOURS.length]!;
    ctx.fillRect(0, 0, W, H);
  }
  const c = shot.card;
  if (!c) return;
  const p = clamp01(local / 0.32);
  const s = 1.25 - 0.25 * easeOutBack(p);
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = W * 0.02;
  let size = W * 0.13;
  ctx.font = fontCss(font, size);
  while (ctx.measureText(c.title).width > W * 0.84 && size > W * 0.05) {
    size *= 0.92;
    ctx.font = fontCss(font, size);
  }
  const y = H * 0.44;
  ctx.globalAlpha = clamp01(p * 2);
  ctx.translate(W / 2, y);
  ctx.scale(s, s);
  ctx.fillText(c.title, 0, 0);
  ctx.restore();
  if (c.subtitle) {
    const q = easeOut(clamp01((local - 0.2) / 0.35));
    ctx.save();
    ctx.globalAlpha = q;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.font = fontCss('sans', W * 0.045);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(W * 0.004)}px`;
    ctx.fillText(c.subtitle.toUpperCase(), W / 2, y + W * 0.1 + (1 - q) * H * 0.015);
    ctx.restore();
  }
}

/** One big word on the beat (glitch and hype). */
function drawWord(ctx: AnyContext2D, shot: Shot, t: number, W: number, H: number, font: FontId) {
  if (!shot.word) return;
  const local = t - shot.start;
  const p = clamp01(local / 0.14);
  const out = clamp01((shot.end - t) / 0.08);
  ctx.save();
  ctx.globalAlpha = Math.min(p * 1.5, out);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = W * 0.03;
  let size = W * 0.2;
  ctx.font = fontCss(font, size);
  while (ctx.measureText(shot.word).width > W * 0.84 && size > W * 0.06) {
    size *= 0.9;
    ctx.font = fontCss(font, size);
  }
  const s = 1.6 - 0.6 * easeOut(p);
  ctx.translate(W / 2, H * 0.42);
  ctx.scale(s, s);
  ctx.fillText(shot.word, 0, size * 0.35);
  ctx.restore();
}

/** A label at the top for a run of shots, e.g. "THEN" / "NOW"; it fades in where the run starts. */
function drawLabel(
  ctx: AnyContext2D,
  shot: Shot,
  prev: Shot | undefined,
  t: number,
  W: number,
  H: number,
) {
  if (!shot.label) return;
  const local = t - shot.start;
  const a = prev?.label === shot.label ? 1 : easeOut(clamp01(local / 0.3));
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  const px = W * 0.085;
  ctx.font = fontCss('serif', px);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(px * 0.2)}px`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = W * 0.025;
  ctx.fillText(shot.label, W / 2, H * (zone.top + 0.075));
  ctx.restore();
}

function drawShot(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAtIn: SourceAt,
  extraScale = 1,
  font: FontId = 'bold',
  mode?: 'subject' | 'plate',
) {
  const local = t - shot.start;
  // Subject mode draws only the lifted-out subject, in exactly the photo's place.
  const sourceAt: SourceAt = mode
    ? (item, s, l) => {
        const src = sourceAtIn(item, s, l);
        const img = mode === 'subject' ? src?.subject : (src?.plate ?? src?.image);
        return src && img ? { ...src, image: img, layer: mode === 'subject' } : null;
      }
    : sourceAtIn;
  const anchor = shot.match ? { x: 0.5, y: 0.44 } : undefined;
  if (shot.layout === 'stack') {
    drawStack(ctx, shot, t, W, H, sourceAt);
    return;
  }
  if (shot.layout === 'card') {
    drawCard(ctx, shot, t, W, H, sourceAt, font);
    return;
  }
  const len = Math.max(0.001, shot.end - shot.start);
  const p = ease(clamp01(local / len));
  const m = shot.motion;
  const fx = beatFx(shot, local, W, H);
  const scale = (m.from.scale + (m.to.scale - m.from.scale) * p) * extraScale * fx.scale;
  const ox = m.from.x + (m.to.x - m.from.x) * p;
  const oy = m.from.y + (m.to.y - m.from.y) * p;
  const tilt = (((m.from.rot ?? 0) + ((m.to.rot ?? 0) - (m.from.rot ?? 0)) * p) * Math.PI) / 180;
  ctx.save();
  if (tilt) {
    // A tilted frame, zoomed just enough that no corner shows.
    const k = Math.abs(Math.cos(tilt)) + Math.abs(Math.sin(tilt)) * Math.max(W / H, H / W);
    ctx.translate(W / 2, H / 2);
    ctx.rotate(tilt);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -H / 2);
  }
  if (fx.dx || fx.dy || fx.rot) {
    ctx.translate(W / 2 + fx.dx, H / 2 + fx.dy);
    ctx.rotate(fx.rot);
    ctx.scale(1.04, 1.04); // hide the edges while shaking
    ctx.translate(-W / 2, -H / 2);
  }
  const rects = cells(shot, W, H);
  rects.forEach((r, i) => {
    const item = shot.items[i] ?? shot.items[0]!;
    const src = sourceAt(item, shot, local);
    if (!src) {
      if (mode) return;
      ctx.fillStyle = '#111';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      return;
    }
    if (shot.layout === 'split3') {
      // Strips slide in one after another, alternating up and down.
      const q = easeOut(clamp01((local - i * 0.07) / 0.28));
      if (q <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.translate(0, (1 - q) * H * (i % 2 === 0 ? -1 : 1));
      drawCover(ctx, src, r, scale, 0, oy);
      ctx.restore();
      return;
    }
    if (shot.layout === 'single' && shot.fit === 'frame') {
      if (!src.layer) drawBlurred(ctx, src, r);
      const ratio = src.width / src.height;
      const s = 1 + (scale - 1) * 0.5;
      let w = W * 0.9 * s;
      let h = w / ratio;
      if (h > H * 0.78) {
        h = H * 0.78 * s;
        w = h * ratio;
      }
      const x = (W - w) / 2 + ox * W * 0.5;
      const y = (H - h) / 2 - H * 0.02;
      if (!src.layer) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = W * 0.04;
        ctx.shadowOffsetY = W * 0.012;
        ctx.fillStyle = '#000';
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
      ctx.save();
      roundedClip(ctx, x, y, w, h, W * 0.018);
      ctx.drawImage(src.image, 0, 0, src.width, src.height, x, y, w, h);
      ctx.restore();
      return;
    }
    drawCover(ctx, src, r, scale, ox, oy, anchor);
  });
  ctx.restore();
}

/** Title words pop in one by one, on the beat when there is one. */
function drawTitle(ctx: AnyContext2D, plan: StoryPlan, t: number, W: number, H: number) {
  const title = plan.title;
  if (!title || t < title.start || t > title.end) return;
  const fadeOut = clamp01((title.end - t) / 0.45);
  if (fadeOut <= 0) return;
  const words = title.text.split(/\s+/).filter(Boolean);
  const beats = (title.beats ?? []).filter((b) => b >= title.start + 0.1 && b < title.end - 0.6);
  const step = Math.min(
    0.22,
    Math.max(0.12, (title.end - title.start - 1) / Math.max(1, words.length)),
  );
  const style = title.style ?? 'pop';
  const appear = words.map((_, k) => beats[k] ?? title.start + 0.15 + k * step);
  const chars = title.text.length;
  const typeStep = Math.min(
    0.07,
    Math.max(0.03, (title.end - title.start - 1.2) / Math.max(1, chars)),
  );
  const lastIn =
    style === 'pop'
      ? (appear.at(-1) ?? title.start) + 0.25
      : style === 'typewriter'
        ? title.start + 0.2 + chars * typeStep
        : style === 'wave'
          ? title.start + 0.45 + chars * 0.035
          : title.start + 0.5;

  // The title sits in the lower part of the safe zone, above Instagram's caption area.
  const y = H * 0.56;
  const g = ctx.createLinearGradient(0, H * 0.32, 0, H * 0.8);
  const shade = 0.5 * fadeOut * clamp01((t - title.start) / 0.3);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, `rgba(0,0,0,${shade})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.32, W, H * 0.48);

  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = W * 0.02;
  const px = W * (style === 'clean' ? 0.066 : 0.1) * (title.font === 'script' ? 1.25 : 1);
  let size = px;
  ctx.font = fontCss(title.font, size);
  const space = () => ctx.measureText(' ').width;
  const width = () =>
    words.reduce((a, w) => a + ctx.measureText(w).width, 0) + space() * (words.length - 1);
  while (words.length && width() > W * (1 - 2 * side() - 0.04) && size > px * 0.45) {
    size *= 0.92;
    ctx.font = fontCss(title.font, size);
  }
  const fullW = width();
  const since = t - title.start;
  ctx.textAlign = 'left';
  if (style === 'pop') {
    let x = (W - fullW) / 2;
    words.forEach((word, k) => {
      const w = ctx.measureText(word).width;
      const p = clamp01((t - appear[k]!) / 0.28);
      if (p > 0) {
        const s = 1.45 - 0.45 * easeOutBack(p);
        ctx.save();
        ctx.globalAlpha = clamp01(p * 2) * fadeOut;
        ctx.translate(x + w / 2, y - size * 0.35);
        ctx.scale(s, s);
        ctx.fillText(word, -w / 2, size * 0.35);
        ctx.restore();
      }
      x += w + space();
    });
  } else if (style === 'typewriter') {
    // Letters appear one at a time with a blinking cursor.
    const shown = Math.max(0, Math.min(chars, Math.floor((since - 0.2) / typeStep)));
    const text = title.text.slice(0, shown);
    const x = (W - fullW) / 2;
    ctx.globalAlpha = fadeOut;
    ctx.fillText(text, x, y);
    if (Math.floor(since * 2.5) % 2 === 0 || shown < chars) {
      const cx = x + ctx.measureText(text).width + size * 0.06;
      ctx.fillRect(cx, y - size * 0.78, size * 0.07, size * 0.92);
    }
  } else if (style === 'slide') {
    // The whole title rises out of a mask.
    const p = easeOut(clamp01((since - 0.1) / 0.5));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y - size * 1.05, W, size * 1.35);
    ctx.clip();
    ctx.globalAlpha = fadeOut;
    ctx.fillText(title.text, (W - fullW) / 2, y + (1 - p) * size * 1.2);
    ctx.restore();
  } else if (style === 'boxed') {
    // Sticker-like boxes, one per word, popping in together with a slight tilt.
    const p = clamp01((since - 0.1) / 0.3);
    const s = 1.3 - 0.3 * easeOutBack(p);
    ctx.save();
    ctx.globalAlpha = clamp01(p * 2) * fadeOut;
    ctx.translate(W / 2, y - size * 0.35);
    ctx.rotate(-0.035);
    ctx.scale(s, s);
    let x = -fullW / 2;
    ctx.shadowColor = 'transparent';
    words.forEach((word, k) => {
      const w = ctx.measureText(word).width;
      ctx.fillStyle = k % 2 ? '#ffe45c' : '#fff';
      ctx.fillRect(x - size * 0.12, -size * 0.62, w + size * 0.24, size * 1.12);
      ctx.fillStyle = '#111';
      ctx.fillText(word, x, size * 0.3);
      x += w + space();
    });
    ctx.restore();
  } else if (style === 'neon') {
    // A glowing sign that flickers on, then hums.
    const on = since < 0.12 ? 0 : since < 0.2 ? 1 : since < 0.28 ? 0.25 : since < 0.4 ? 1 : 1;
    const hum = 0.9 + 0.1 * Math.sin(since * 23);
    ctx.globalAlpha = on * hum * fadeOut;
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = size * 0.45;
    ctx.strokeStyle = '#ff9df0';
    ctx.lineWidth = Math.max(1, size * 0.045);
    const x = (W - fullW) / 2;
    ctx.strokeText(title.text, x, y);
    ctx.shadowBlur = size * 0.2;
    ctx.fillStyle = '#fff3fd';
    ctx.fillText(title.text, x, y);
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = W * 0.02;
    ctx.fillStyle = '#fff';
  } else if (style === 'wave') {
    // Letters rise in one after another and keep a gentle wave.
    let x = (W - fullW) / 2;
    const letters = [...title.text];
    letters.forEach((ch, k) => {
      const w = ctx.measureText(ch).width;
      const p = easeOut(clamp01((since - 0.1 - k * 0.035) / 0.35));
      if (p > 0) {
        const dy = (1 - p) * size * 0.8 + Math.sin(since * 4 + k * 0.6) * size * 0.05;
        ctx.globalAlpha = p * fadeOut;
        ctx.fillText(ch, x, y + dy);
      }
      x += w;
    });
    ctx.globalAlpha = 1;
  } else {
    // Clean: small, spaced, left-aligned at the safe margin, fading in.
    const p = easeOut(clamp01((since - 0.1) / 0.6));
    ctx.globalAlpha = p * fadeOut;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(size * 0.04)}px`;
    ctx.fillText(title.text, W * (zone.left + 0.02), y + (1 - p) * H * 0.01);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  if (title.subtitle) {
    const p = easeOut(clamp01((t - lastIn) / 0.4));
    if (p > 0) {
      const sub = title.font === 'script' ? 'script' : 'sans';
      ctx.font = fontCss(sub, W * 0.042);
      if ('letterSpacing' in ctx && sub === 'sans')
        ctx.letterSpacing = `${Math.round(W * 0.006)}px`;
      const left = style === 'clean';
      ctx.textAlign = left ? 'left' : 'center';
      ctx.globalAlpha = p * fadeOut;
      const label = sub === 'sans' ? title.subtitle.toUpperCase() : title.subtitle;
      const sx = left ? W * (zone.left + 0.02) : W / 2;
      ctx.fillText(label, sx, y + W * (left ? 0.06 : 0.075) + (1 - p) * H * 0.02);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
  }
  ctx.restore();
}

/**
 * What people say in the video, a few words at a time, in the lower part of
 * the safe zone. Styles: pop (the spoken word grows and turns yellow),
 * karaoke (words light up as they're said), boxed (white on a black box),
 * clean (a quiet line) and bold (one big word at a time).
 */
function drawSpeech(
  ctx: AnyContext2D,
  plan: StoryPlan,
  shot: Shot,
  t: number,
  W: number,
  H: number,
) {
  if (!shot.speech?.length) return;
  const local = t - shot.start;
  const style = plan.captionStyle ?? 'pop';
  const groups = groupWords(shot.speech, style === 'bold' ? 1 : style === 'clean' ? 6 : 3);
  const g = groups.find((x) => local >= x.start && local < x.end);
  if (!g) return;
  const titleOn = !!plan.title && t >= plan.title.start && t <= plan.title.end;
  const y = H * (titleOn ? 0.64 : 0.615);
  const big = style === 'bold';
  const px = W * (big ? 0.095 : style === 'clean' ? 0.044 : 0.062) * (titleOn ? 0.85 : 1);
  const font: FontId = style === 'clean' ? 'sans' : 'bold';
  ctx.save();
  ctx.font = fontCss(font, px);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const words = g.words.map((w) => (big ? w.text.toUpperCase() : w.text));
  const space = ctx.measureText(' ').width;
  const widths = words.map((w) => ctx.measureText(w).width);
  let total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  const maxW = W * (1 - 2 * side() - 0.06);
  let scale = 1;
  if (total > maxW) {
    scale = maxW / total;
    ctx.font = fontCss(font, px * scale);
    total *= scale;
  }
  const appear = easeOut(clamp01((local - g.start) / 0.12));
  if (style === 'boxed') {
    const padX = px * 0.4;
    const padY = px * 0.28;
    ctx.globalAlpha = appear;
    ctx.fillStyle = 'rgba(10,10,14,0.82)';
    ctx.beginPath();
    ctx.roundRect(
      (W - total) / 2 - padX,
      y - px * scale * 0.55 - padY,
      total + 2 * padX,
      px * scale * 1.1 + 2 * padY,
      px * 0.3,
    );
    ctx.fill();
  }
  let x = (W - total) / 2;
  words.forEach((word, k) => {
    const w = widths[k]! * scale;
    const spoken = g.words[k]!;
    const now = local >= spoken.start && local < spoken.end;
    const said = local >= spoken.start;
    ctx.save();
    ctx.globalAlpha = appear;
    if (style !== 'boxed') {
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = px * 0.25;
      ctx.lineWidth = Math.max(1, px * scale * 0.12);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineJoin = 'round';
    }
    let fill = '#ffffff';
    let s = 1;
    if (style === 'pop' && now) {
      fill = '#ffe45c';
      s = 1 + 0.15 * (1 - easeOut(clamp01((local - spoken.start) / 0.15)));
      s += 0.08;
    } else if (style === 'karaoke') {
      fill = now ? '#ff6b8b' : said ? '#ffffff' : 'rgba(255,255,255,0.55)';
    } else if (big) {
      s = 1.25 - 0.25 * easeOutBack(clamp01((local - spoken.start) / 0.18));
    }
    ctx.translate(x + w / 2, y);
    ctx.scale(s, s);
    if (style !== 'boxed' && style !== 'clean') ctx.strokeText(word, -w / 2, 0);
    ctx.fillStyle = fill;
    ctx.fillText(word, -w / 2, 0);
    ctx.restore();
    x += w + space * scale;
  });
  ctx.restore();
}

/** Date label that slides in from the left. */
function drawCaption(ctx: AnyContext2D, shot: Shot, t: number, W: number, H: number) {
  if (!shot.caption) return;
  const local = t - shot.start;
  const inP = easeOut(clamp01(local / 0.3));
  const a = Math.min(inP, clamp01((Math.min(1.8, shot.end - shot.start) - local) / 0.3));
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  const px = W * 0.042;
  ctx.font = fontCss('sans', px);
  const text = shot.caption.toUpperCase();
  const w = ctx.measureText(text).width + px * 1.2;
  // Just inside the safe zone, below the account name and close button.
  const x = W * (zone.left + 0.01) - (1 - inP) * W * 0.12;
  const top = H * (zone.top + 0.01);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x, top, w, px * 1.8);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + px * 0.6, top + px * 0.9);
  ctx.restore();
}

/** Glitch: offset slices and colour fringes that settle as the transition ends. */
function glitchOverlay(ctx: AnyContext2D, raw: number, seed: number, W: number, H: number) {
  const strength = 1 - raw;
  const frame = Math.floor(raw * 8);
  const canvas = ctx.canvas as CanvasImageSource;
  for (let k = 0; k < 7; k += 1) {
    const y = noise(seed + k, frame) * H;
    const h = H * (0.02 + noise(k, seed + frame) * 0.08);
    const dx = (noise(seed * 3 + k, frame + 1) - 0.5) * W * 0.16 * strength;
    ctx.drawImage(canvas, 0, y, W, h, dx, y, W, h);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 4; k += 1) {
    const y = noise(seed + 9 + k, frame) * H;
    const h = H * (0.01 + noise(k + 4, frame) * 0.05);
    ctx.fillStyle =
      k % 2 ? `rgba(0,220,255,${0.22 * strength})` : `rgba(255,0,110,${0.22 * strength})`;
    ctx.fillRect(0, y, W, h);
  }
  ctx.restore();
}

/** A warm light leak sweeping across the frame. */
let letters: { canvas: AnyCanvas; ctx: AnyContext2D } | null = null;
function lettersScratch(W: number, H: number) {
  if (!letters || letters.canvas.width !== W || letters.canvas.height !== H) {
    const canvas = createCanvas(W, H);
    letters = { canvas, ctx: canvas.getContext('2d', { alpha: true }) as AnyContext2D };
  }
  letters.ctx.setTransform(1, 0, 0, 1, 0, 0);
  letters.ctx.clearRect(0, 0, W, H);
  return letters;
}

function firstText(shot: Shot): string | undefined {
  const l = shot.layers?.find((x) => x.kind === 'text');
  return l?.kind === 'text' ? l.text.replace(/\*/g, '') : undefined;
}

/** A warm film burn: hot orange blooms that flare and fade across the cut. */
function filmBurn(ctx: AnyContext2D, raw: number, seed: number, W: number, H: number) {
  const a = Math.sin(Math.PI * raw);
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k += 1) {
    const x = W * (0.2 + 0.6 * noise(seed + k, 1.7)) + W * 0.3 * (raw - 0.5) * (k % 2 ? 1 : -1);
    const y = H * (0.15 + 0.7 * noise(seed + k, 4.1));
    const r = Math.max(W, H) * (0.35 + 0.3 * raw);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,236,190,${0.95 * a})`);
    g.addColorStop(0.35, `rgba(255,140,40,${0.7 * a})`);
    g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function lightLeak(ctx: AnyContext2D, raw: number, W: number, H: number) {
  const a = Math.sin(Math.PI * raw);
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const cx = W * (-0.2 + 1.4 * raw);
  const g1 = ctx.createRadialGradient(cx, H * 0.35, 0, cx, H * 0.35, W * 0.9);
  g1.addColorStop(0, `rgba(255,180,90,${0.85 * a})`);
  g1.addColorStop(0.5, `rgba(255,110,70,${0.35 * a})`);
  g1.addColorStop(1, 'rgba(255,110,70,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);
  const cx2 = W * (1.1 - 1.2 * raw);
  const g2 = ctx.createRadialGradient(cx2, H * 0.75, 0, cx2, H * 0.75, W * 0.6);
  g2.addColorStop(0, `rgba(255,120,170,${0.45 * a})`);
  g2.addColorStop(1, 'rgba(255,120,170,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Draw the frame at time t (seconds) into a W x H context. */
export function drawFrame(
  ctx: AnyContext2D,
  plan: StoryPlan,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
) {
  zone = SAFE_ZONES[plan.platform ?? 'instagram'];
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const i = plan.shots.findIndex((s) => t >= s.start && t < s.end);
  const index = i >= 0 ? i : plan.shots.length - 1;
  const shot = plan.shots[index];
  if (!shot) {
    ctx.restore();
    return;
  }
  const filter = LOOK_FILTER[plan.mood];
  const setFilter = (on: boolean) => {
    if ('filter' in ctx) ctx.filter = on ? filter : 'none';
  };
  setFilter(true);

  const local = t - shot.start;
  const tt = shot.transition === 'cut' ? 0 : transitionTime(shot);
  const raw = tt > 0 ? clamp01(local / tt) : 1;
  const q = ease(raw);
  const prev = plan.shots[index - 1];
  const active = raw < 1;
  const font = plan.title?.font ?? 'bold';
  const draw = (s: Shot, scale = 1) => {
    if (!drawCutoutShot(ctx, s, t, W, H, sourceAt, drawShot, font, scale))
      drawShot(ctx, s, t, W, H, sourceAt, scale, font);
  };

  if (!active) {
    draw(shot);
  } else {
    switch (shot.transition) {
      case 'fade':
      case 'lightleak': {
        if (prev) draw(prev);
        ctx.save();
        ctx.globalAlpha = q;
        draw(shot);
        ctx.restore();
        break;
      }
      case 'slide': {
        if (prev) draw(prev);
        ctx.save();
        ctx.translate(W * (1 - q), 0);
        draw(shot);
        ctx.restore();
        break;
      }
      case 'whip': {
        // Pan from the old shot to the new one, smeared by the speed.
        const off = ease(raw);
        const smear = Math.sin(Math.PI * raw);
        const pair = (dx: number) => {
          ctx.save();
          ctx.translate(-W * off + dx, 0);
          if (prev) draw(prev);
          ctx.translate(W, 0);
          draw(shot);
          ctx.restore();
        };
        pair(0);
        if (smear > 0.05) {
          ctx.save();
          ctx.globalAlpha = 0.35 * smear;
          pair(W * 0.05 * smear);
          pair(-W * 0.05 * smear);
          ctx.restore();
        }
        break;
      }
      case 'zoomblur': {
        const s = 1 + 0.32 * (1 - q);
        draw(shot, s);
        ctx.save();
        ctx.globalAlpha = 0.3 * (1 - raw);
        draw(shot, s * 1.06);
        draw(shot, s * 1.13);
        ctx.restore();
        break;
      }
      case 'zoom':
        draw(shot, 1 + 0.22 * (1 - q));
        break;
      case 'pageturn': {
        // The old page turns away from right to left, showing the new one beneath.
        draw(shot);
        const e = ease(raw);
        const edge = W * (1 - e);
        // Shadow of the turning page on the new one.
        const sh = ctx.createLinearGradient(edge, 0, edge + W * 0.14, 0);
        sh.addColorStop(0, `rgba(0,0,0,${0.35 * (1 - e)})`);
        sh.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sh;
        ctx.fillRect(edge, 0, W * 0.14, H);
        if (prev) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, edge, H);
          ctx.clip();
          draw(prev);
          ctx.restore();
        }
        // The back of the turning page: a light strip that narrows as it lands.
        const flap = W * 0.22 * Math.sin(Math.PI * e);
        const g = ctx.createLinearGradient(edge - flap, 0, edge, 0);
        g.addColorStop(0, 'rgba(250,248,244,0.95)');
        g.addColorStop(1, 'rgba(205,200,192,0.95)');
        ctx.fillStyle = g;
        ctx.fillRect(edge - flap, 0, flap, H);
        break;
      }
      case 'wipe': {
        // A hard edge sweeps from left to right.
        if (prev) draw(prev);
        const x = W * q;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, x, H);
        ctx.clip();
        draw(shot);
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(x - W * 0.004, 0, W * 0.008, H);
        break;
      }
      case 'dip': {
        if (raw < 0.5) {
          if (prev) draw(prev);
          ctx.fillStyle = `rgba(0,0,0,${raw * 2})`;
        } else {
          draw(shot);
          ctx.fillStyle = `rgba(0,0,0,${(1 - raw) * 2})`;
        }
        ctx.fillRect(0, 0, W, H);
        break;
      }
      case 'whipUp':
      case 'whipDown': {
        // A vertical whip: the old shot leaves, the new one follows, smeared by the speed.
        const dir = shot.transition === 'whipUp' ? -1 : 1;
        const off = ease(raw);
        ctx.save();
        ctx.translate(0, dir * H * off);
        if (prev) draw(prev);
        ctx.translate(0, -dir * H);
        draw(shot);
        ctx.restore();
        break;
      }
      case 'stretch': {
        // The old shot stretches upward and away; the new one lands from the stretch.
        const s = raw < 0.5 ? prev : shot;
        const k = raw < 0.5 ? raw * 2 : (1 - raw) * 2;
        ctx.save();
        ctx.translate(W / 2, raw < 0.5 ? 0 : H);
        ctx.scale(1 + 0.05 * k, 1 + 0.9 * k * k);
        ctx.translate(-W / 2, raw < 0.5 ? 0 : -H);
        if (s) draw(s);
        ctx.restore();
        break;
      }
      case 'ripple': {
        if (raw < 0.42 && prev) draw(prev);
        else draw(shot);
        break;
      }
      case 'blink': {
        if (raw >= 0.6) draw(shot);
        break;
      }
      case 'snap':
        draw(shot, 1 + 0.2 * (1 - easeOut(raw)));
        break;
      case 'shape': {
        // The new shot opens inside a growing shape (or the title's letters).
        if (prev) draw(prev);
        const shape = shot.maskShape ?? 'circle';
        const e = ease(raw);
        if (shape === 'letters') {
          const word = (plan.title?.text ?? firstText(shot) ?? '★').toUpperCase();
          const s2 = lettersScratch(W, H);
          drawShot(s2.ctx, shot, t, W, H, sourceAt, 1, font);
          s2.ctx.globalCompositeOperation = 'destination-in';
          s2.ctx.fillStyle = '#fff';
          const px =
            Math.min(H * 0.5, (W * 1.1) / Math.max(1, word.length * 0.55)) * (1 + 5 * e * e);
          s2.ctx.font = fontCss('display', px);
          s2.ctx.textAlign = 'center';
          s2.ctx.textBaseline = 'middle';
          s2.ctx.fillText(word, W / 2, H / 2);
          if (e > 0.7) {
            s2.ctx.globalAlpha = (e - 0.7) / 0.3;
            s2.ctx.fillRect(0, 0, W, H);
          }
          s2.ctx.globalCompositeOperation = 'source-over';
          s2.ctx.globalAlpha = 1;
          ctx.drawImage(s2.canvas, 0, 0);
        } else {
          ctx.save();
          shapePath(ctx, shape, W / 2, H / 2, Math.hypot(W, H) * 0.75 * e + 1);
          ctx.clip();
          draw(shot);
          ctx.restore();
        }
        break;
      }
      case 'burn': {
        if (prev) draw(prev);
        ctx.save();
        ctx.globalAlpha = q;
        draw(shot);
        ctx.restore();
        break;
      }
      default:
        draw(shot);
    }
  }
  setFilter(false);
  applyPost(ctx, W, H, postFor(shot, t, raw, active));

  if (active) {
    if (shot.transition === 'flash') {
      ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - q)})`;
      ctx.fillRect(0, 0, W, H);
    } else if (shot.transition === 'glitch') {
      glitchOverlay(ctx, raw, index * 7.31, W, H);
    } else if (shot.transition === 'shutter') {
      const bar = (1 - easeOut(raw)) * (H / 2);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, bar);
      ctx.fillRect(0, H - bar, W, bar);
      ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - raw)})`;
      ctx.fillRect(0, bar - H * 0.003, W, H * 0.003);
      ctx.fillRect(0, H - bar, W, H * 0.003);
    } else if (shot.transition === 'lightleak') {
      lightLeak(ctx, raw, W, H);
    } else if (shot.transition === 'ripple') {
      // The white flash at the middle of the ripple.
      const a = Math.max(0, 1 - Math.abs(raw - 0.42) / 0.3);
      ctx.fillStyle = `rgba(255,255,255,${0.85 * a})`;
      ctx.fillRect(0, 0, W, H);
    } else if (shot.transition === 'burn') {
      filmBurn(ctx, raw, index, W, H);
    }
  }
  if (active && prev?.layers?.length) {
    // The old shot's text stays on top while the pictures change, then fades;
    // through a dip it stays bright while the photo goes dark.
    ctx.save();
    ctx.globalAlpha = shot.transition === 'dip' ? (raw < 0.5 ? 1 : 1 - (raw - 0.5) * 2) : 1 - q;
    drawLayers(ctx, prev, Math.min(t, prev.end - 0.001), W, H, sourceAt);
    ctx.restore();
  }
  // Text behind the subject: the text, then the subject drawn again on top of it.
  if (shot.layers?.some((l) => l.kind === 'text' && l.behind) && !active) {
    drawLayers(ctx, shot, t, W, H, sourceAt, 'behind');
    if (hasSubject(shot, sourceAt, t - shot.start)) {
      setFilter(true);
      drawShot(ctx, shot, t, W, H, sourceAt, 1, font, 'subject');
      setFilter(false);
    }
    drawLayers(ctx, shot, t, W, H, sourceAt, 'front');
  } else drawLayers(ctx, shot, t, W, H, sourceAt);
  // The reveal lands with a flash.
  if (shot.cutout?.kind === 'reveal') {
    const d = t - shot.start - shot.cutout.until * (shot.end - shot.start);
    if (d >= 0 && d < 0.22) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - d / 0.22)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  drawCaption(ctx, shot, t, W, H);
  drawLabel(ctx, shot, prev, t, W, H);
  drawWord(ctx, shot, t, W, H, font);
  drawSpeech(ctx, plan, shot, t, W, H);
  drawTitle(ctx, plan, t, W, H);
  // Fade to black over the last 0.6 s.
  const tail = plan.duration - t;
  if (tail < 0.6 && !plan.loop) {
    ctx.fillStyle = `rgba(0,0,0,${clamp01(1 - tail / 0.6)})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Every distinct item a plan shows, with the time range used of each video. */
export function itemsInPlan(
  plan: StoryPlan,
): Map<string, { kind: 'image' | 'video'; ranges: Array<[number, number]> }> {
  const out = new Map<string, { kind: 'image' | 'video'; ranges: Array<[number, number]> }>();
  for (const shot of plan.shots) {
    for (const item of shot.items) {
      const entry = out.get(item.id) ?? { kind: item.kind, ranges: [] };
      if (item.kind === 'video')
        entry.ranges.push([item.srcIn, videoTime(shot, item, shot.end - shot.start)]);
      out.set(item.id, entry);
    }
    // Photos drawn on layers (polaroid drops) and behind cut-outs.
    const extra = [
      ...(shot.layers ?? []).flatMap((l) => (l.kind === 'photo' ? [l.item] : [])),
      ...(shot.cutout?.kind === 'reveal' ? shot.cutout.backs : []),
    ];
    for (const item of extra) {
      const entry = out.get(item.id) ?? { kind: item.kind, ranges: [] };
      if (item.kind === 'video')
        entry.ranges.push([item.srcIn, item.srcIn + (shot.end - shot.start)]);
      out.set(item.id, entry);
    }
  }
  return out;
}
