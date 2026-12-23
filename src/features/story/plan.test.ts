import { describe, expect, it } from 'vitest';
import {
  buildPlan,
  cutTimes,
  pickSequence,
  type MusicClip,
  type StoryMedia,
  type StoryOptions,
} from './plan.ts';

const beatsAt = (bpm: number, length = 30) =>
  Array.from(
    { length: Math.floor((length * bpm) / 60) },
    (_, i) => Math.round(((i * 60) / bpm) * 1000) / 1000,
  );

const music = (bpm: number, pace: MusicClip['pace'], energy = 0.6): MusicClip => {
  const beats = beatsAt(bpm);
  return {
    beats,
    downbeats: beats.filter((_, i) => i % 4 === 0),
    energy: Array(61).fill(energy),
    energyStep: 0.5,
    pace,
    hasClearBeat: true,
  };
};

const opts = (o: Partial<StoryOptions> = {}): StoryOptions => ({
  variant: 'beat',
  vibe: 'cinematic',
  length: 30,
  fit: false,
  text: 'title',
  title: 'Goa',
  subtitle: 'July 2024',
  speed: 1,
  mood: 'clean',
  font: 'serif',
  exclude: [],
  ...o,
});

const T = Date.UTC(2024, 6, 1, 10);
const media: StoryMedia[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `p${i}`,
    kind: 'image' as const,
    takenAt: T + i * 3600e3 * (i > 8 ? 30 : 1),
    score: 40 + i,
  })),
  {
    id: 'v1',
    kind: 'video',
    takenAt: T + 5 * 3600e3,
    score: 80,
    duration: 20,
    moments: [
      { start: 2, end: 5, score: 1 },
      { start: 12, end: 15, score: 0.7 },
    ],
  },
];

describe('cutTimes', () => {
  it('cuts on beats, every beat or two for fast songs', () => {
    const cuts = cutTimes(music(128, 'fast'), 30, opts());
    const beats = new Set(beatsAt(128));
    expect(cuts[0]).toBe(0);
    expect(cuts.at(-1)).toBe(30);
    for (const c of cuts.slice(1, -1)) expect(beats.has(c)).toBe(true);
    const gap = (cuts[2]! - cuts[1]!) / (60 / 128);
    expect(Math.round(gap)).toBe(1);
  });

  it('cuts less often for cinematic and emotional, more with speed', () => {
    const m = music(100, 'medium');
    const beat = cutTimes(m, 30, opts()).length;
    const cinematic = cutTimes(m, 30, opts({ variant: 'cinematic' })).length;
    const emotional = cutTimes(m, 30, opts({ variant: 'cinematic', vibe: 'emotional' })).length;
    const faster = cutTimes(m, 30, opts({ variant: 'cinematic', speed: 2 })).length;
    expect(beat).toBeGreaterThan(cinematic);
    expect(cinematic).toBeGreaterThan(emotional);
    expect(faster).toBeGreaterThan(cinematic);
  });

  it('follows the energy in montage: fast at the drop, slow when calm', () => {
    const m = music(120, 'medium');
    m.energy = Array.from({ length: 61 }, (_, i) => (i >= 30 ? 0.95 : 0.2));
    const cuts = cutTimes(m, 30, opts({ variant: 'montage' }));
    const calm = cuts.filter((c) => c > 0 && c < 15).length;
    const drop = cuts.filter((c) => c >= 15 && c < 30).length;
    expect(drop).toBeGreaterThan(calm * 2);
  });

  it('uses steady cuts without a beat and never makes shots longer than 6 s', () => {
    const steady = cutTimes(null, 30, opts({ variant: 'cinematic' }));
    const gaps = steady.slice(1).map((c, i) => c - steady[i]!);
    expect(new Set(gaps.slice(0, -1).map((g) => g.toFixed(2))).size).toBe(1);
    const slow = cutTimes(music(60, 'slow'), 30, opts({ variant: 'cinematic', vibe: 'emotional' }));
    for (let i = 1; i < slow.length; i += 1)
      expect(slow[i]! - slow[i - 1]!).toBeLessThanOrEqual(6.01);
  });
});

describe('pickSequence', () => {
  it('uses the best items once, in time order, and video moments as separate shots', () => {
    const seq = pickSequence(media, 6, { exclude: [] });
    expect(seq).toHaveLength(6);
    const times = seq.map((s) => s.takenAt);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(seq.filter((s) => s.id === 'v1').map((s) => s.srcIn)).toEqual([2, 12]);
  });

  it('repeats the best items when there are too few, never twice in a row', () => {
    const seq = pickSequence(media.slice(0, 3), 7, { exclude: [] });
    expect(seq).toHaveLength(7);
    for (let i = 1; i < seq.length; i += 1) expect(seq[i]!.id).not.toBe(seq[i - 1]!.id);
  });

  it('honours "first" and exclusions from edits', () => {
    const seq = pickSequence(media, 5, { exclude: ['p11'], firstId: 'p0' });
    expect(seq[0]!.id).toBe('p0');
    expect(seq.some((s) => s.id === 'p11')).toBe(false);
  });
});

describe('buildPlan', () => {
  it('fills the whole clip with back-to-back shots and an opening title', () => {
    const plan = buildPlan(media, music(124, 'fast'), opts());
    expect(plan.duration).toBe(30);
    expect(plan.shots[0]!.start).toBe(0);
    for (let i = 1; i < plan.shots.length; i += 1)
      expect(plan.shots[i]!.start).toBe(plan.shots[i - 1]!.end);
    expect(plan.shots.at(-1)!.end).toBe(30);
    expect(plan.title).toMatchObject({ text: 'Goa', start: 0 });
    expect(plan.shots[0]!.transition).toBe('fade');
  });

  it('adds split screens at the drop in montage, and date captions when asked', () => {
    const m = music(128, 'fast', 0.95);
    const plan = buildPlan(media, m, opts({ variant: 'montage', text: 'captions' }));
    expect(plan.shots.some((s) => s.layout !== 'single')).toBe(true);
    const captions = plan.shots.filter((s) => s.caption).map((s) => s.caption);
    expect(captions.length).toBeGreaterThanOrEqual(2);
  });

  it('gets shorter with few photos when allowed', () => {
    const few = media.slice(0, 3);
    expect(buildPlan(few, music(128, 'fast'), opts({ fit: true })).duration).toBeLessThan(30);
    expect(buildPlan(few, music(128, 'fast'), opts({ fit: false })).duration).toBe(30);
  });
});

describe('song-aware, modern edits', () => {
  // Verse 0–10 s, build 10–14 s, chorus 14–30 s at 120 BPM.
  const song = (): MusicClip => ({
    ...music(120, 'medium'),
    energy: Array.from({ length: 61 }, (_, i) => (i < 28 ? 0.5 : 0.95)),
    sections: [
      { start: 0, end: 10, kind: 'verse' },
      { start: 10, end: 14, kind: 'build' },
      { start: 14, end: 30, kind: 'chorus' },
    ],
    hits: [14],
  });

  it('starts a new shot exactly where the chorus starts, and cuts faster in it', () => {
    const cuts = cutTimes(song(), 30, opts({ variant: 'cinematic' }));
    expect(cuts).toContain(14);
    const verse = cuts.filter((c) => c > 0 && c < 10).length / 10;
    const chorus = cuts.filter((c) => c > 14 && c < 30).length / 16;
    expect(chorus).toBeGreaterThan(verse);
  });

  it('marks the chorus with a punch and a shake, and pulses on the beat', () => {
    const plan = buildPlan(media, song(), opts({ variant: 'beat', vibe: 'energetic' }));
    const onChorus = plan.shots.find((s) => s.start === 14)!;
    expect(onChorus.section).toBe('chorus');
    expect(['zoomblur', 'flash']).toContain(onChorus.transition);
    expect(onChorus.shake).toBe(true);
    expect(plan.title?.beats?.length).toBeGreaterThan(0);
    // Shots longer than a beat pulse on the beats inside them.
    const montage = buildPlan(media, song(), opts({ variant: 'montage', vibe: 'cinematic' }));
    expect(montage.shots.some((s) => (s.pulses?.length ?? 0) > 0)).toBe(true);
  });

  it('varies transitions, never repeats an effect back to back, and fits each in its shot', () => {
    for (const variant of ['beat', 'cinematic', 'montage'] as const) {
      const plan = buildPlan(media, song(), opts({ variant, vibe: 'energetic' }));
      const kinds = new Set(plan.shots.map((s) => s.transition));
      expect(kinds.size).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < plan.shots.length; i += 1) {
        const a = plan.shots[i - 1]!.transition;
        const b = plan.shots[i]!.transition;
        if (b !== 'cut' && b !== 'flash') expect(b).not.toBe(a);
        const len = plan.shots[i]!.end - plan.shots[i]!.start;
        const times = { fade: 0.4, lightleak: 0.8, dip: 0.5, whip: 0.3, zoomblur: 0.32 } as const;
        const tt = times[b as keyof typeof times];
        if (tt) expect(len).toBeGreaterThanOrEqual(tt * 1.4 - 1e-9);
      }
    }
  });

  it('keeps emotional edits soft', () => {
    const plan = buildPlan(media, song(), opts({ variant: 'beat', vibe: 'emotional' }));
    const hard = plan.shots.filter((s) =>
      ['glitch', 'whip', 'zoomblur', 'shutter', 'flash'].includes(s.transition),
    );
    expect(hard).toEqual([]);
    expect(plan.shots.every((s) => !s.shake && !s.pulses)).toBe(true);
  });

  it('montage uses photo dumps and strips; landscape photos get a blurred frame', () => {
    const wide = media.map((m, i) => ({ ...m, aspect: i % 2 ? 1.5 : 0.75 }));
    const montage = buildPlan(wide, song(), opts({ variant: 'montage', vibe: 'energetic' }));
    const layouts = new Set(montage.shots.map((s) => s.layout));
    expect(layouts.has('stack') || layouts.has('split3') || layouts.has('grid4')).toBe(true);
    for (const s of montage.shots) {
      if (s.layout === 'stack' || s.layout === 'split3') expect(s.items.length).toBe(3);
      if (s.layout === 'grid4') expect(s.items.length).toBe(4);
      expect(new Set(s.items.map((x) => x.id)).size).toBe(s.items.length);
    }
    const cinematic = buildPlan(wide, song(), opts({ variant: 'cinematic' }));
    expect(cinematic.shots.some((s) => s.fit === 'frame')).toBe(true);
  });
});

describe('cover and safe zone', () => {
  it('picks a cover moment with the whole title shown', async () => {
    const { coverTime, SAFE_ZONE } = await import('./frame.ts');
    const plan = buildPlan(media, music(120, 'medium'), opts({ variant: 'cinematic' }));
    const t = coverTime(plan);
    expect(t).toBeGreaterThan(plan.title!.start + 1);
    expect(t).toBeLessThan(plan.title!.end);
    expect(SAFE_ZONE.top + SAFE_ZONE.bottom).toBeLessThan(0.55);
  });
});
