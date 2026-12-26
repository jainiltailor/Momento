/**
 * Which picture effects (fx/post.ts) apply at a moment of a shot: from the
 * shot's own effects (black and white into colour, exposure settling, beat
 * pulses) and from the transition it comes in with. Pure.
 */
import type { Shot } from '../plan.ts';
import type { PostParams } from './post.ts';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (p: number) => 1 - (1 - p) ** 3;

/** Strength 0..1 of a short pulse after the latest beat inside the shot. */
export function beatPulse(shot: Shot, local: number, decay = 0.09): number {
  let v = 0;
  for (const b of shot.pulses ?? []) {
    if (b > local) break;
    v = Math.max(v, Math.exp(-(local - b) / decay));
  }
  return v;
}

export function postFor(shot: Shot, t: number, raw: number, active: boolean): PostParams {
  const local = t - shot.start;
  const p = clamp01(local / Math.max(0.001, shot.end - shot.start));
  const out: PostParams = {};
  for (const fx of shot.fx ?? []) {
    if (fx.kind === 'bw') out.sat = clamp01(easeOut(p / Math.max(0.01, fx.until)));
    else if (fx.kind === 'mono') out.sat = 0;
    else if (fx.kind === 'settle')
      out.exposure = 1 + 1.1 * (1 - easeOut(clamp01(p / Math.max(0.01, fx.until))));
    else if (fx.kind === 'beatRgb')
      out.rgb = Math.max(out.rgb ?? 0, 0.008 * beatPulse(shot, local, 0.07));
  }
  if (shot.cutout?.kind === 'reveal') {
    // The whole photo lands after the hold with a ripple, bright, and settles.
    const d = local - shot.cutout.until * (shot.end - shot.start);
    if (d >= 0 && d < 0.45) {
      const k = 1 - d / 0.45;
      out.ripple = { amp: 0.012 * k, freq: 22, phase: d * 30 };
      out.exposure = (out.exposure ?? 1) * (1 + 0.9 * k);
    }
  }
  if (!active) return out;
  const bump = Math.sin(Math.PI * raw);
  switch (shot.transition) {
    case 'ripple':
      out.ripple = { amp: 0.014 * bump, freq: 22, phase: raw * 18 };
      out.exposure = (out.exposure ?? 1) * (raw < 0.45 ? 1 + raw * 2.6 : 1 + (1 - raw) * 2.1);
      break;
    case 'stretch':
      out.stretch = 0.28 * bump;
      break;
    case 'whipUp':
    case 'whipDown':
      out.stretch = 0.16 * bump;
      break;
    case 'snap':
      out.radial = 0.2 * (1 - raw);
      break;
    case 'rgbsplit':
      out.rgb = Math.max(out.rgb ?? 0, 0.014 * (1 - raw));
      break;
  }
  return out;
}
