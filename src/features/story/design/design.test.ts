import { describe, expect, it } from 'vitest';
import type { MusicClip, StoryMedia, StoryOptions } from '../plan.ts';
import { buildPlan } from '../plan.ts';
import { beatLength, blockOrder, buildDesignPlan, fillSlots } from './compile.ts';
import { DESIGNS, designById } from './library.ts';
import { sampleKeys } from './layers.ts';
import { buildProfile, type ProfileItem } from '../../suggest/profile.ts';
import { suggestStories, rankStories } from '../../suggest/story.ts';

const day = 864e5;
const media = (n: number, videos = 0): StoryMedia[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    kind: i < videos ? 'video' : 'image',
    takenAt: 1_700_000_000_000 + i * (day / 3),
    score: 40 + ((i * 37) % 60),
    aspect: i % 3 === 0 ? 1.5 : 0.75,
    ...(i < videos ? { duration: 8, moments: [{ start: 1, end: 4, score: 1 }] } : {}),
  }));

const music = (bpm: number, length = 30): MusicClip => {
  const step = 60 / bpm;
  const beats = Array.from({ length: Math.floor(length / step) }, (_, i) => +(i * step).toFixed(3));
  return {
    beats,
    downbeats: beats.filter((_, i) => i % 4 === 0),
    energy: Array.from({ length: length * 2 }, () => 0.5),
    energyStep: 0.5,
    pace: bpm >= 118 ? 'fast' : bpm < 92 ? 'slow' : 'medium',
    hasClearBeat: true,
  };
};

const opts = (o: Partial<StoryOptions> = {}): StoryOptions => ({
  variant: 'montage',
  vibe: 'cinematic',
  length: 20,
  fit: false,
  text: 'title',
  title: '',
  subtitle: 'Goa · 2026',
  speed: 1,
  mood: 'clean',
  font: 'bold',
  exclude: [],
  ...o,
});

describe('story designs', () => {
  it('has 20+ designs with unique ids and something in each part', () => {
    expect(DESIGNS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length);
    for (const d of DESIGNS) {
      expect(d.intro.length + d.body.length).toBeGreaterThan(0);
      for (const b of [...d.intro, ...d.body, ...d.outro]) expect(b.beats).toBeGreaterThan(0);
    }
  });

  it('reads the beat length from the song', () => {
    expect(beatLength(music(120))).toBeCloseTo(0.5, 2);
    expect(beatLength(music(120), 2)).toBeCloseTo(0.25, 2);
    expect(beatLength(null)).toBeCloseTo(0.6, 2);
  });

  it('repeats the body to fill the song, with intro first and outro last', () => {
    const d = designById('recap')!;
    const order = blockOrder(d, 0.5, 30);
    expect(order[0]!.part).toBe('intro');
    expect(order.at(-1)!.part).toBe('outro');
    const secs = order.reduce((s, x) => s + x.block.beats * 0.5, 0);
    expect(secs).toBeGreaterThan(26);
    expect(secs).toBeLessThan(31);
  });

  it('builds a full-length plan whose cuts sit on beats', () => {
    const m = music(100, 25);
    for (const d of DESIGNS) {
      const plan = buildDesignPlan(d, media(14, 3), m, opts({ length: 20 }));
      expect(plan.shots.length, d.id).toBeGreaterThan(2);
      expect(plan.duration, d.id).toBeCloseTo(20, 0);
      for (let i = 1; i < plan.shots.length; i += 1) {
        expect(plan.shots[i]!.start).toBe(plan.shots[i - 1]!.end);
        const onBeat = m.beats.some((b) => Math.abs(b - plan.shots[i]!.start) < 0.01);
        expect(onBeat, `${d.id} shot ${i}`).toBe(true);
      }
    }
  });

  it('fills the text slots and drops title text when asked for no text', () => {
    const d = designById('travel-title')!;
    const plan = buildDesignPlan(d, media(10), music(100), opts({ title: 'Goa' }));
    const t = plan.shots[0]!.layers!.find((l) => l.kind === 'text')!;
    expect(t.kind === 'text' && t.text).toBe('Goa');
    const none = buildDesignPlan(d, media(10), music(100), opts({ text: 'none' }));
    expect(none.shots[0]!.layers ?? []).toHaveLength(0);
    expect(fillSlots('Day {day} · {nope}', { day: '2' } as never)).toBe('Day 2 ·');
  });

  it('counts down in the countdown design', () => {
    const plan = buildDesignPlan(designById('countdown')!, media(12), music(110), opts());
    const nums = plan.shots.flatMap((s) =>
      (s.layers ?? []).flatMap((l) => (l.kind === 'text' ? [l.text] : [])),
    );
    const body = nums.filter((x) => /^\d+$/.test(x)).map(Number);
    expect(body.length).toBeGreaterThan(1);
    expect(body).toEqual([...body].sort((a, b) => b - a));
    expect(nums.at(-1)).toBe('#1');
  });

  it('puts the best photo first and resolves polaroid photo layers', () => {
    const m = media(10);
    const best = [...m].sort((a, b) => b.score - a.score)[0]!.id;
    const plan = buildDesignPlan(designById('polaroid-drop')!, m, music(96), opts());
    expect(plan.shots[0]!.items[0]!.id).toBe(best);
    const photo = plan.shots.flatMap((s) => s.layers ?? []).find((l) => l.kind === 'photo');
    expect(photo && photo.kind === 'photo' && photo.item.id).toBeTruthy();
  });

  it('is used by buildPlan when the options name a design', () => {
    const plan = buildPlan(media(10), music(100), opts({ design: 'cinematic-bars' }));
    expect(plan.shots.some((s) => s.layers?.some((l) => l.kind === 'shape'))).toBe(true);
  });

  it('samples keyframes with easing and carries values forward', () => {
    const keys = [
      { at: 0, opacity: 0, scale: 0.5 },
      { at: 0.5, opacity: 1, ease: 'linear' as const },
      { at: 1, scale: 2, ease: 'linear' as const },
    ];
    expect(sampleKeys(keys, 0.25).opacity).toBeCloseTo(0.5);
    expect(sampleKeys(keys, 0.5).scale).toBeCloseTo(0.5);
    expect(sampleKeys(keys, 0.75).scale).toBeCloseTo(1.25);
    expect(sampleKeys(keys, 0.75).opacity).toBe(1);
  });
});

describe('smart options with designs', () => {
  const items = (n: number, theme: ProfileItem['theme'], days = 1): ProfileItem[] =>
    Array.from({ length: n }, (_, i) => ({
      kind: 'image',
      takenAt: 1_700_000_000_000 + (i % days) * day + i * 1000,
      orientation: 'portrait',
      faces: 1,
      theme,
    }));
  const song = { bpm: 128, pace: 'fast' as const, hits: 2, energy: 0.7 };

  it('offers different designs for different photos and songs', () => {
    const food = suggestStories(buildProfile(items(10, 'food'), 'general', song));
    const pets = suggestStories(buildProfile(items(10, 'dog'), 'general', song));
    const wedding = suggestStories(
      buildProfile(items(10, 'couple'), 'wedding', { bpm: 72, pace: 'slow', hits: 0, energy: 0.3 }),
    );
    expect(food.map((x) => x.value.design)).toContain('foodie');
    expect(pets.map((x) => x.value.design)).toContain('pet-cam');
    expect(wedding.map((x) => x.value.design)).toContain('wedding-film');
    const key = (l: typeof food) => l.map((x) => x.value.design ?? x.value.template).join();
    expect(key(food)).not.toBe(key(pets));
  });

  it('ranks many options for browsing', () => {
    const all = rankStories(buildProfile(items(14, 'beach', 4), 'trip', song), 12);
    expect(all.length).toBeGreaterThanOrEqual(8);
    const ids = all.map((x) => x.value.design ?? `${x.value.template}:${x.value.variant}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('kinetic text', () => {
  it('splits accent words marked with stars', async () => {
    const { textRuns } = await import('./layers.ts');
    expect(textRuns('The kingdom *of Krishna*')).toEqual([
      { text: 'The kingdom ', accent: false },
      { text: 'of Krishna', accent: true },
    ]);
  });

  it('lands letters on the beats, and all before the shot ends', async () => {
    const { unitTimes, textUnits } = await import('./compile.ts');
    expect(textUnits('DW A', 'letter')).toEqual(['D', 'W', 'A']);
    const l = { anim: { by: 'letter', style: 'blur', onBeats: true, at: 0 } } as never;
    expect(unitTimes(l, 'DWA', { len: 4, beats: [0.5, 1, 1.5, 2] })).toEqual([0.5, 1, 1.5]);
    const many = unitTimes(l, 'DWARKAKINGDOM', { len: 2, beats: [] });
    expect(many.at(-1)!).toBeLessThanOrEqual(1.6 + 1e-9);
  });

  it('gives the travel title letter-by-letter landing and a gold accent subtitle', () => {
    const plan = buildDesignPlan(
      designById('travel-title')!,
      media(10),
      music(100),
      opts({ title: 'Dwarka', subtitle: 'The kingdom of Krishna' }),
    );
    const texts = plan.shots[0]!.layers!.filter((l) => l.kind === 'text');
    const title = texts.find((l) => l.kind === 'text' && l.text === 'Dwarka')!;
    expect(title.kind === 'text' && title.times?.length).toBe(6);
    const sub = texts.find((l) => l.kind === 'text' && l.text.includes('*'))!;
    expect(sub.kind === 'text' && sub.text).toBe('The kingdom *of Krishna*');
  });
});

describe('subject effects', () => {
  it('holds the subject over the photos just shown, then reveals', async () => {
    const plan = buildDesignPlan(
      designById('cutout-reveal')!,
      media(14),
      music(100, 40),
      opts({ length: 30 }),
    );
    const k = plan.shots.findIndex((s) => s.cutout?.kind === 'reveal');
    expect(k).toBeGreaterThan(0);
    const shot = plan.shots[k]!;
    if (shot.cutout?.kind !== 'reveal') throw new Error('no reveal');
    expect(shot.cutout.backs.length).toBe(3);
    expect(shot.cutout.backs.every((b) => b.id !== shot.items[0]!.id)).toBe(true);
    expect(shot.items[0]!.kind).toBe('image');
    expect(shot.match).toBe(true);
    const { itemsInPlan } = await import('../frame.ts');
    for (const b of shot.cutout.backs) expect(itemsInPlan(plan).has(b.id)).toBe(true);
    const { subjectNeeds } = await import('../subjects.ts');
    expect(subjectNeeds(plan).has(shot.items[0]!.id)).toBe(true);
  });

  it('freezes a video for the lift, and gives depth a filled-in background', async () => {
    const lift = buildDesignPlan(
      designById('velocity-flash')!,
      media(10, 6),
      music(128, 40),
      opts({ length: 30 }),
    );
    const s = lift.shots.find((x) => x.cutout?.kind === 'lift');
    expect(s?.freezeAt).toBe(0.5);
    const { videoTime } = await import('../frame.ts');
    const it = s!.items[0]!;
    const len = s!.end - s!.start;
    expect(videoTime({ ...s!, ramp: undefined }, it, len)).toBeCloseTo(it.srcIn + len / 2);
    const depth = buildDesignPlan(designById('depth')!, media(8), music(80), opts());
    const { subjectNeeds } = await import('../subjects.ts');
    expect([...subjectNeeds(depth).values()].some((v) => v.plate)).toBe(true);
    expect(depth.shots.some((x) => x.transition === 'shape' && x.maskShape)).toBe(true);
  });
});
