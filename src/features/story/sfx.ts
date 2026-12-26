/**
 * Sound effects made on the device (no sound files): whooshes on fast
 * transitions, a shutter click on flashes, a low boom on the drop, a pop on
 * title cards and a riser into the chorus. `sfxCues` is pure.
 */
import type { StoryPlan } from './plan.ts';

export type SfxKind = 'whoosh' | 'click' | 'boom' | 'pop' | 'riser';

export interface SfxCue {
  t: number;
  kind: SfxKind;
  /** 0..1 before the user's volume. */
  gain: number;
}

const KIND_OF: Partial<Record<string, SfxKind>> = {
  whip: 'whoosh',
  slide: 'whoosh',
  zoomblur: 'whoosh',
  wipe: 'whoosh',
  zoom: 'whoosh',
  shutter: 'click',
  flash: 'click',
  glitch: 'click',
};

/** Where effects go, at most one every 0.3 s, none in the last half second. */
export function sfxCues(plan: StoryPlan): SfxCue[] {
  const cues: SfxCue[] = [];
  plan.shots.forEach((s, i) => {
    if (i === 0) return;
    if (s.shake) cues.push({ t: s.start, kind: 'boom', gain: 0.9 });
    else if (s.layout === 'card') cues.push({ t: s.start, kind: 'pop', gain: 0.6 });
    const k = KIND_OF[s.transition];
    // Whooshes peak at the cut, so they start a little before it.
    if (k === 'whoosh') cues.push({ t: Math.max(0, s.start - 0.14), kind: k, gain: 0.55 });
    else if (k) cues.push({ t: s.start, kind: k, gain: 0.5 });
  });
  for (const sec of plan.music?.sections ?? [])
    if ((sec.kind === 'chorus' || sec.kind === 'drop') && sec.start > 1.6)
      cues.push({ t: sec.start - 1.2, kind: 'riser', gain: 0.45 });
  cues.sort((a, b) => a.t - b.t);
  const out: SfxCue[] = [];
  for (const c of cues) {
    if (c.t > plan.duration - 0.5) continue;
    const last = out.at(-1);
    // A boom or riser wins over a smaller sound at the same moment.
    if (last && c.t - last.t < 0.3 && c.kind !== 'riser' && last.kind !== 'riser') {
      if (c.kind === 'boom' && last.kind !== 'boom') out[out.length - 1] = c;
      continue;
    }
    out.push({ ...c, t: Math.round(c.t * 1000) / 1000 });
  }
  return out;
}

let noise: { rate: number; buffer: AudioBuffer } | null = null;

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.rate === ctx.sampleRate) return noise.buffer;
  const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 1.5), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    d[i] = (seed / 4294967296) * 2 - 1;
  }
  noise = { rate: ctx.sampleRate, buffer: buf };
  return buf;
}

/** Play one effect into `out` at `when` (seconds on the context's clock). */
export function playSfx(ctx: BaseAudioContext, out: AudioNode, cue: SfxCue, when: number) {
  const g = ctx.createGain();
  g.connect(out);
  const peak = cue.gain;
  const t = Math.max(0, when);
  const noiseSrc = (dur: number) => {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer(ctx);
    n.start(t, 0, dur);
    return n;
  };
  switch (cue.kind) {
    case 'whoosh': {
      const n = noiseSrc(0.45);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(350, t);
      f.frequency.exponentialRampToValueAtTime(3200, t + 0.16);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.42);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
      n.connect(f).connect(g);
      break;
    }
    case 'click': {
      const n = noiseSrc(0.06);
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2500;
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      n.connect(f).connect(g);
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(1600, t);
      const og = ctx.createGain();
      og.gain.setValueAtTime(peak * 0.3, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.connect(og).connect(out);
      o.start(t);
      o.stop(t + 0.04);
      break;
    }
    case 'boom': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.72);
      break;
    }
    case 'pop': {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(1250, t + 0.06);
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.13);
      break;
    }
    case 'riser': {
      const n = noiseSrc(1.2);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 2;
      f.frequency.setValueAtTime(300, t);
      f.frequency.exponentialRampToValueAtTime(5000, t + 1.15);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 1.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      n.connect(f).connect(g);
      break;
    }
  }
}
