/**
 * Story effects with the photo's subject lifted out: the held cut-out over
 * photos flicking past (then the whole photo lands), an outline sticker pop,
 * depth (parallax) and a freeze with the subject glowing. Shots fall back to
 * a plain draw when no subject was found.
 */
import { createCanvas, type AnyCanvas, type AnyContext2D } from '../../../lib/canvas.ts';
import type { FontId } from '../../../lib/render/recipe.ts';
import type { SourceAt } from '../frame.ts';
import type { Shot } from '../plan.ts';

export type DrawShotFn = (
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  extraScale?: number,
  font?: FontId,
  mode?: 'subject' | 'plate',
) => void;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutBack = (p: number) => {
  const c = 1.7;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};

/** Whether the shot's main photo has a subject to lift out. */
export function hasSubject(shot: Shot, sourceAt: SourceAt, local: number): boolean {
  const it = shot.items[0];
  return !!(it && sourceAt(it, shot, local)?.subject);
}

let layer: { canvas: AnyCanvas; ctx: AnyContext2D } | null = null;
function scratch(W: number, H: number) {
  if (!layer || layer.canvas.width !== W || layer.canvas.height !== H) {
    const canvas = createCanvas(W, H);
    layer = { canvas, ctx: canvas.getContext('2d', { alpha: true }) as AnyContext2D };
  }
  layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
  layer.ctx.globalCompositeOperation = 'source-over';
  layer.ctx.globalAlpha = 1;
  layer.ctx.clearRect(0, 0, W, H);
  return layer;
}

/** The subject drawn into its own transparent layer, in the photo's place. */
function subjectLayer(
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  draw: DrawShotFn,
  font: FontId,
  scale = 1,
) {
  const s = scratch(W, H);
  draw(s.ctx, shot, t, W, H, sourceAt, scale, font, 'subject');
  return s.canvas;
}

/** A white outline: the subject's silhouette drawn around it, then the subject. */
function outlined(ctx: AnyContext2D, img: AnyCanvas, W: number, width: number) {
  const k = Math.max(2, width * W);
  const sil = createCanvas(img.width, img.height);
  const sx = sil.getContext('2d', { alpha: true }) as AnyContext2D;
  sx.drawImage(img, 0, 0);
  sx.globalCompositeOperation = 'source-in';
  sx.fillStyle = '#ffffff';
  sx.fillRect(0, 0, img.width, img.height);
  for (let a = 0; a < 16; a += 1) {
    const ang = (a / 16) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(ang) * k, Math.sin(ang) * k);
  }
  ctx.drawImage(img, 0, 0);
}

/**
 * Draws a shot that has a subject effect. Returns false when it has none (or
 * no subject was found), so the caller draws it plainly.
 */
export function drawCutoutShot(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  draw: DrawShotFn,
  font: FontId,
  scale = 1,
): boolean {
  const c = shot.cutout;
  if (!c) return false;
  const local = t - shot.start;
  const len = Math.max(0.001, shot.end - shot.start);
  const p = clamp01(local / len);
  if (!hasSubject(shot, sourceAt, local)) {
    if (c.kind === 'reveal' && p < c.until && c.backs.length) {
      // No subject found: the photos still flick past on the beat before the photo lands.
      const k = Math.min(c.backs.length - 1, Math.floor((p / c.until) * c.backs.length));
      draw(
        ctx,
        { ...shot, items: [c.backs[k]!], layout: 'single', cutout: undefined, match: false },
        t,
        W,
        H,
        sourceAt,
        scale,
        font,
      );
      return true;
    }
    if (c.kind === 'lift' && p >= c.at) {
      // A video without a subject still freezes, with a dim and a small zoom.
      draw(ctx, shot, t, W, H, sourceAt, scale * (1 + 0.06 * clamp01((p - c.at) * 6)), font);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, W, H);
      return true;
    }
    return false;
  }
  switch (c.kind) {
    case 'reveal': {
      if (p >= c.until || c.backs.length === 0) {
        draw(ctx, shot, t, W, H, sourceAt, scale, font);
        return true;
      }
      // The photos flick past behind, one per slice of the hold.
      const k = Math.min(c.backs.length - 1, Math.floor((p / c.until) * c.backs.length));
      const back: Shot = {
        ...shot,
        items: [c.backs[k]!],
        layout: 'single',
        cutout: undefined,
        match: false,
      };
      draw(ctx, back, t, W, H, sourceAt, scale, font);
      ctx.drawImage(subjectLayer(shot, t, W, H, sourceAt, draw, font, scale), 0, 0);
      return true;
    }
    case 'pop': {
      if (p >= c.until) {
        draw(ctx, shot, t, W, H, sourceAt, scale, font);
        return true;
      }
      // A dimmed, softened copy behind; the subject pops out with a bounce and a white edge.
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(6px) brightness(0.55) saturate(0.7)';
      draw(ctx, shot, t, W, H, sourceAt, scale * 1.06, font);
      ctx.restore();
      const q = clamp01(p / Math.min(c.until, 0.3));
      const s = 0.6 + 0.4 * easeOutBack(q);
      const img = subjectLayer(shot, t, W, H, sourceAt, draw, font, scale);
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(s, s);
      ctx.rotate(((1 - q) * -6 * Math.PI) / 180);
      ctx.translate(-W / 2, -H / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = W * 0.03;
      ctx.shadowOffsetY = W * 0.012;
      outlined(ctx, img, W, 0.008);
      ctx.restore();
      return true;
    }
    case 'parallax': {
      // The background (with the subject filled in) moves less; the subject moves more.
      draw(ctx, shot, t, W, H, sourceAt, scale, font, 'plate');
      const img = subjectLayer(shot, t, W, H, sourceAt, draw, font, scale * (1 + 0.07 * p));
      ctx.save();
      ctx.translate(-W * 0.02 * p, -H * 0.01 * p);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
      return true;
    }
    case 'lift': {
      draw(ctx, shot, t, W, H, sourceAt, scale, font);
      if (p < c.at) return true;
      const q = clamp01((p - c.at) / 0.15);
      ctx.fillStyle = `rgba(0,0,0,${0.5 * q})`;
      ctx.fillRect(0, 0, W, H);
      const img = subjectLayer(shot, t, W, H, sourceAt, draw, font, scale * (1 + 0.05 * q));
      ctx.save();
      ctx.shadowColor = `rgba(255,255,255,${0.9 * q})`;
      ctx.shadowBlur = W * 0.04;
      ctx.drawImage(img, 0, 0);
      ctx.restore();
      return true;
    }
  }
}

/** Shape paths for the shape reveal, centred, `r` across. */
export function shapePath(
  ctx: AnyContext2D,
  shape: 'circle' | 'heart' | 'arch',
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(cx, cy, r, 0, Math.PI * 2);
  else if (shape === 'arch') {
    const w = r * 1.1;
    ctx.moveTo(cx - w / 2, cy + r);
    ctx.lineTo(cx - w / 2, cy - r + w / 2);
    ctx.arc(cx, cy - r + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(cx + w / 2, cy + r);
    ctx.closePath();
  } else {
    const s = r / 16;
    ctx.moveTo(cx, cy + 14 * s);
    ctx.bezierCurveTo(cx - 22 * s, cy - 2 * s, cx - 12 * s, cy - 18 * s, cx, cy - 8 * s);
    ctx.bezierCurveTo(cx + 12 * s, cy - 18 * s, cx + 22 * s, cy - 2 * s, cx, cy + 14 * s);
    ctx.closePath();
  }
}
