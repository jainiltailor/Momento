/**
 * Subjects for story effects: which photos of a plan need their subject
 * lifted out, and the lifted-out layer (and a background with the subject
 * filled in, for depth) made from a mask. Memory only.
 */
import { alphaContext2d, createCanvas } from '../../lib/canvas.ts';
import { maskCanvas } from '../../lib/render/subject.ts';
import type { Mask } from '../cutout/cutout.worker.ts';
import { inpaint, maskBounds } from '../cutout/mask.ts';
import type { FrameSource } from './frame.ts';
import type { StoryPlan } from './plan.ts';

/** Photo ids whose subject a plan uses, and whether it needs a filled-in background too. */
export function subjectNeeds(plan: StoryPlan): Map<string, { plate: boolean }> {
  const out = new Map<string, { plate: boolean }>();
  for (const shot of plan.shots) {
    const it = shot.items[0];
    if (!it || it.kind !== 'image') continue;
    const behind = shot.layers?.some((l) => l.kind === 'text' && l.behind);
    if (!shot.cutout && !shot.match && !behind) continue;
    const plate = shot.cutout?.kind === 'parallax';
    out.set(it.id, { plate: plate || (out.get(it.id)?.plate ?? false) });
  }
  return out;
}

/** The source with its subject layer, the subject's box and (if asked) a filled-in plate. */
export function attachSubject(src: FrameSource, mask: Mask, plate: boolean): FrameSource {
  const W = src.width;
  const H = src.height;
  const layer = createCanvas(W, H);
  const lc = alphaContext2d(layer);
  lc.drawImage(src.image, 0, 0, W, H);
  lc.globalCompositeOperation = 'destination-in';
  lc.drawImage(maskCanvas(mask) as CanvasImageSource, 0, 0, W, H);
  const b = maskBounds(mask.alpha, mask.width, mask.height);
  const out: FrameSource = {
    ...src,
    subject: layer as CanvasImageSource,
    ...(b
      ? {
          subjectBox: {
            x0: b.x / mask.width,
            y0: b.y / mask.height,
            x1: (b.x + b.w) / mask.width,
            y1: (b.y + b.h) / mask.height,
          },
        }
      : {}),
  };
  if (plate) out.plate = makePlate(src, mask) as CanvasImageSource;
  return out;
}

/** The photo with the subject replaced by what's around it (small, then scaled up and softened). */
function makePlate(src: FrameSource, mask: Mask) {
  const k = Math.min(1, 320 / Math.max(src.width, src.height));
  const w = Math.max(8, Math.round(src.width * k));
  const h = Math.max(8, Math.round(src.height * k));
  const small = createCanvas(w, h);
  const sc = alphaContext2d(small);
  sc.drawImage(src.image, 0, 0, w, h);
  const img = sc.getImageData(0, 0, w, h);
  // The hole: the subject, grown a little so no edge is left behind.
  const hole = new Uint8Array(w * h);
  const grow = 3;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const mx = Math.floor((x / w) * mask.width);
      const my = Math.floor((y / h) * mask.height);
      if (mask.alpha[my * mask.width + mx]! > 40)
        for (let dy = -grow; dy <= grow; dy += 1)
          for (let dx = -grow; dx <= grow; dx += 1) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h) hole[yy * w + xx] = 1;
          }
    }
  inpaint(img.data, w, h, hole);
  sc.putImageData(img, 0, 0);
  const out = createCanvas(src.width, src.height);
  const oc = alphaContext2d(out);
  oc.drawImage(src.image, 0, 0, src.width, src.height);
  if ('filter' in oc) oc.filter = 'blur(4px)';
  oc.drawImage(small, 0, 0, src.width, src.height);
  oc.filter = 'none';
  // Keep the original outside the hole.
  const keep = createCanvas(src.width, src.height);
  const kc = alphaContext2d(keep);
  kc.drawImage(src.image, 0, 0, src.width, src.height);
  kc.globalCompositeOperation = 'destination-out';
  kc.drawImage(maskCanvas(mask) as CanvasImageSource, 0, 0, src.width, src.height);
  oc.drawImage(keep, 0, 0);
  return out;
}
