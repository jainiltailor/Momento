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
import { faceAwareCrop } from '../../lib/render/crop.ts';
import { fontCss } from '../../lib/render/fonts.ts';
import type { LookMood } from '../../lib/render/recipe.ts';
import type { FaceBox } from '../analysis/faces.ts';
import { TRANSITION_TIME, type Shot, type ShotItem, type StoryPlan } from './plan.ts';

export interface FrameSource {
  image: CanvasImageSource;
  width: number;
  height: number;
  faces: FaceBox[] | null;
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
) {
  const crop = faceAwareCrop(src.width, src.height, r.w / r.h, src.faces);
  const sw = crop.sw / scale;
  const sh = crop.sh / scale;
  const cx = Math.min(src.width - sw / 2, Math.max(sw / 2, crop.sx + crop.sw / 2 + ox * crop.sw));
  const cy = Math.min(src.height - sh / 2, Math.max(sh / 2, crop.sy + crop.sh / 2 + oy * crop.sh));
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

function drawShot(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  extraScale = 1,
) {
  const local = t - shot.start;
  if (shot.layout === 'stack') {
    drawStack(ctx, shot, t, W, H, sourceAt);
    return;
  }
  const len = Math.max(0.001, shot.end - shot.start);
  const p = ease(clamp01(local / len));
  const m = shot.motion;
  const fx = beatFx(shot, local, W, H);
  const scale = (m.from.scale + (m.to.scale - m.from.scale) * p) * extraScale * fx.scale;
  const ox = m.from.x + (m.to.x - m.from.x) * p;
  const oy = m.from.y + (m.to.y - m.from.y) * p;
  ctx.save();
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
      drawBlurred(ctx, src, r);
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
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = W * 0.04;
      ctx.shadowOffsetY = W * 0.012;
      ctx.fillStyle = '#000';
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      ctx.save();
      roundedClip(ctx, x, y, w, h, W * 0.018);
      ctx.drawImage(src.image, 0, 0, src.width, src.height, x, y, w, h);
      ctx.restore();
      return;
    }
    drawCover(ctx, src, r, scale, ox, oy);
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
  const appear = words.map((_, k) => beats[k] ?? title.start + 0.15 + k * step);
  const lastIn = (appear.at(-1) ?? title.start) + 0.25;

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
  const px = W * 0.1 * (title.font === 'script' ? 1.25 : 1);
  let size = px;
  ctx.font = fontCss(title.font, size);
  const space = () => ctx.measureText(' ').width;
  const width = () =>
    words.reduce((a, w) => a + ctx.measureText(w).width, 0) + space() * (words.length - 1);
  while (words.length && width() > W * (1 - 2 * SAFE_ZONE.side - 0.04) && size > px * 0.45) {
    size *= 0.92;
    ctx.font = fontCss(title.font, size);
  }
  let x = (W - width()) / 2;
  ctx.textAlign = 'left';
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
  if (title.subtitle) {
    const p = easeOut(clamp01((t - lastIn) / 0.4));
    if (p > 0) {
      const sub = title.font === 'script' ? 'script' : 'sans';
      ctx.font = fontCss(sub, W * 0.042);
      if ('letterSpacing' in ctx && sub === 'sans')
        ctx.letterSpacing = `${Math.round(W * 0.006)}px`;
      ctx.textAlign = 'center';
      ctx.globalAlpha = p * fadeOut;
      const label = sub === 'sans' ? title.subtitle.toUpperCase() : title.subtitle;
      ctx.fillText(label, W / 2, y + W * 0.075 + (1 - p) * H * 0.02);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
  }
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
  const x = W * (SAFE_ZONE.side + 0.01) - (1 - inP) * W * 0.12;
  const top = H * (SAFE_ZONE.top + 0.01);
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
  const tt = TRANSITION_TIME[shot.transition];
  const raw = tt > 0 ? clamp01(local / tt) : 1;
  const q = ease(raw);
  const prev = plan.shots[index - 1];
  const active = raw < 1;
  const draw = (s: Shot, scale = 1) => drawShot(ctx, s, t, W, H, sourceAt, scale);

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
      default:
        draw(shot);
    }
  }
  setFilter(false);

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
    }
  }
  drawCaption(ctx, shot, t, W, H);
  drawTitle(ctx, plan, t, W, H);
  // Fade to black over the last 0.6 s.
  const tail = plan.duration - t;
  if (tail < 0.6) {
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
        entry.ranges.push([item.srcIn, item.srcIn + (shot.end - shot.start)]);
      out.set(item.id, entry);
    }
  }
  return out;
}
