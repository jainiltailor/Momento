/** Drawing one frame of a story video at time t. Shared by the live preview and the final render. */
import type { AnyContext2D } from '../../lib/canvas.ts';
import { faceAwareCrop } from '../../lib/render/crop.ts';
import { fontCss } from '../../lib/render/fonts.ts';
import type { LookMood } from '../../lib/render/recipe.ts';
import type { FaceBox } from '../analysis/faces.ts';
import type { Shot, ShotItem, StoryPlan, Transition } from './plan.ts';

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

const TRANSITION_TIME: Record<Transition, number> = {
  cut: 0,
  fade: 0.4,
  flash: 0.18,
  zoom: 0.3,
  slide: 0.35,
};

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type Rect = { x: number; y: number; w: number; h: number };

function cells(shot: Shot, W: number, H: number): Rect[] {
  const g = Math.round(W * 0.008);
  if (shot.layout === 'split2') {
    const h = (H - g) / 2;
    return [
      { x: 0, y: 0, w: W, h },
      { x: 0, y: h + g, w: W, h },
    ];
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

function drawShot(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  extraScale = 1,
) {
  const len = Math.max(0.001, shot.end - shot.start);
  const p = ease(clamp01((t - shot.start) / len));
  const m = shot.motion;
  const scale = (m.from.scale + (m.to.scale - m.from.scale) * p) * extraScale;
  const ox = m.from.x + (m.to.x - m.from.x) * p;
  const oy = m.from.y + (m.to.y - m.from.y) * p;
  const rects = cells(shot, W, H);
  rects.forEach((r, i) => {
    const item = shot.items[i] ?? shot.items[0]!;
    const src = sourceAt(item, shot, t - shot.start);
    if (!src) {
      ctx.fillStyle = '#111';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      return;
    }
    const crop = faceAwareCrop(src.width, src.height, r.w / r.h, src.faces);
    const sw = crop.sw / scale;
    const sh = crop.sh / scale;
    const cx = Math.min(src.width - sw / 2, Math.max(sw / 2, crop.sx + crop.sw / 2 + ox * crop.sw));
    const cy = Math.min(
      src.height - sh / 2,
      Math.max(sh / 2, crop.sy + crop.sh / 2 + oy * crop.sh),
    );
    ctx.drawImage(src.image, cx - sw / 2, cy - sh / 2, sw, sh, r.x, r.y, r.w, r.h);
  });
}

function drawTitle(ctx: AnyContext2D, plan: StoryPlan, t: number, W: number, H: number) {
  const title = plan.title;
  if (!title || t < title.start || t > title.end) return;
  const fadeIn = clamp01((t - title.start - 0.15) / 0.45);
  const fadeOut = clamp01((title.end - t) / 0.45);
  const a = Math.min(fadeIn, fadeOut);
  if (a <= 0) return;
  const px = W * 0.1 * (title.font === 'script' ? 1.25 : 1);
  const y = H * 0.72;
  const g = ctx.createLinearGradient(0, H * 0.5, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.55 * a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.5, W, H * 0.5);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = W * 0.02;
  // Shrink long titles to fit.
  let size = px;
  ctx.font = fontCss(title.font, size);
  while (ctx.measureText(title.text).width > W * 0.86 && size > px * 0.45) {
    size *= 0.92;
    ctx.font = fontCss(title.font, size);
  }
  const rise = (1 - fadeIn) * H * 0.02;
  if (title.text) ctx.fillText(title.text, W / 2, y + rise);
  if (title.subtitle) {
    const sub = title.font === 'script' ? 'script' : 'sans';
    ctx.font = fontCss(sub, W * 0.042);
    const label = sub === 'sans' ? title.subtitle.toUpperCase() : title.subtitle;
    ctx.fillText(label, W / 2, y + rise + W * 0.075);
  }
  ctx.restore();
}

function drawCaption(ctx: AnyContext2D, shot: Shot, t: number, W: number, H: number) {
  if (!shot.caption) return;
  const local = t - shot.start;
  const a = Math.min(
    clamp01(local / 0.25),
    clamp01((Math.min(1.8, shot.end - shot.start) - local) / 0.3),
  );
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = a;
  const px = W * 0.042;
  ctx.font = fontCss('sans', px);
  const text = shot.caption.toUpperCase();
  const w = ctx.measureText(text).width + px * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(W * 0.06, H * 0.08, w, px * 1.8);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W * 0.06 + px * 0.6, H * 0.08 + px * 0.9);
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
  if ('filter' in ctx) ctx.filter = LOOK_FILTER[plan.mood];

  const local = t - shot.start;
  const tt = TRANSITION_TIME[shot.transition];
  const q = tt > 0 ? ease(clamp01(local / tt)) : 1;
  const prev = plan.shots[index - 1];

  if (
    q < 1 &&
    (shot.transition === 'fade' || shot.transition === 'slide') &&
    (prev || index === 0)
  ) {
    if (prev) drawShot(ctx, prev, t, W, H, sourceAt);
    ctx.save();
    if (shot.transition === 'fade') {
      ctx.globalAlpha = q;
      drawShot(ctx, shot, t, W, H, sourceAt);
    } else {
      ctx.translate(W * (1 - q), 0);
      drawShot(ctx, shot, t, W, H, sourceAt);
    }
    ctx.restore();
  } else if (q < 1 && shot.transition === 'zoom') {
    drawShot(ctx, shot, t, W, H, sourceAt, 1 + 0.22 * (1 - q));
  } else {
    drawShot(ctx, shot, t, W, H, sourceAt);
  }
  if ('filter' in ctx) ctx.filter = 'none';
  if (q < 1 && shot.transition === 'flash') {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - q)})`;
    ctx.fillRect(0, 0, W, H);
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
