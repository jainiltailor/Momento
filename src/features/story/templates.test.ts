import { describe, expect, it } from 'vitest';
import { buildPlan, type MusicClip, type StoryMedia, type StoryOptions } from './plan.ts';
import { chapters, totals } from './templates.ts';

const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
const song: MusicClip = {
  beats,
  downbeats: beats.filter((_, i) => i % 4 === 0),
  energy: Array.from({ length: 61 }, (_, i) => (i < 28 ? 0.5 : 0.95)),
  energyStep: 0.5,
  pace: 'medium',
  hasClearBeat: true,
  sections: [
    { start: 0, end: 14, kind: 'verse' },
    { start: 14, end: 30, kind: 'chorus' },
  ],
  hits: [14],
};

const opts = (o: Partial<StoryOptions> = {}): StoryOptions => ({
  variant: 'beat',
  vibe: 'energetic',
  length: 30,
  fit: false,
  text: 'title',
  title: "Riya's 21st",
  subtitle: 'Goa 2026',
  speed: 1,
  mood: 'clean',
  font: 'bold',
  exclude: [],
  ...o,
});

// Photos across three months, plus two videos.
const M = Date.UTC(2026, 0, 10, 12);
const DAY = 86_400_000;
const media: StoryMedia[] = [
  ...Array.from({ length: 18 }, (_, i) => ({
    id: `p${i}`,
    kind: 'image' as const,
    takenAt: M + Math.floor(i / 6) * 31 * DAY + (i % 6) * 3600e3,
    score: 40 + i,
    aspect: i % 4 === 0 ? 1.5 : 0.75,
  })),
  ...[0, 1].map((k) => ({
    id: `v${k}`,
    kind: 'video' as const,
    takenAt: M + k * 40 * DAY,
    score: 70,
    duration: 12,
    moments: [{ start: 2, end: 5, score: 1 }],
  })),
];

describe('reel templates', () => {
  it('wrapped: a card per chapter and a closing card with totals', () => {
    const plan = buildPlan(media, song, opts({ template: 'wrapped', variant: 'cinematic' }));
    const cards = plan.shots.filter((s) => s.layout === 'card');
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(cards.map((c) => c.card!.title)).toEqual(
      expect.arrayContaining(['January', 'February', 'March']),
    );
    const last = plan.shots.at(-1)!;
    expect(last.layout).toBe('card');
    expect(last.card!.subtitle).toBe('18 photos · 2 videos · 4 days');
    // Same timing as a normal plan.
    expect(plan.duration).toBe(30);
  });

  it('then and now: oldest first, a wipe to the newest, both side by side at the end', () => {
    const plan = buildPlan(media, song, opts({ template: 'thenandnow' }));
    const now = plan.shots.findIndex((s) => s.label === 'NOW');
    expect(plan.shots[0]!.label).toBe('THEN');
    expect(plan.shots[now]!.transition).toBe('wipe');
    expect(Math.abs(plan.shots[now]!.start - 14)).toBeLessThan(0.3);
    const last = plan.shots.at(-1)!;
    expect(last.layout).toBe('split2');
    const taken = (id: string) => media.find((m) => m.id === id)!.takenAt;
    const before = plan.shots.slice(0, now).flatMap((s) => s.items.map((x) => taken(x.id)));
    const after = plan.shots.slice(now, -1).flatMap((s) => s.items.map((x) => taken(x.id)));
    expect(Math.max(...before)).toBeLessThanOrEqual(Math.min(...after));
  });

  it('glitch and hype: glitches up front and big words on the beat', () => {
    const plan = buildPlan(media, song, opts({ template: 'hype' }));
    const early = plan.shots.filter((s, i) => i > 0 && s.start < 2);
    expect(early.every((s) => ['glitch', 'flash', 'cut'].includes(s.transition))).toBe(true);
    const words = plan.shots.flatMap((s) => (s.word ? [s.word] : []));
    expect(words.length).toBeGreaterThan(2);
    expect(words).toContain("RIYA'S");
  });

  it('slow motion: slowed videos with ramps, longer shots, no shake', () => {
    const plan = buildPlan(media, song, opts({ template: 'slowmo', variant: 'cinematic' }));
    const videos = plan.shots.filter((s) => s.items[0]?.kind === 'video');
    expect(videos.length).toBeGreaterThan(0);
    expect(videos.every((s) => s.ramp && s.ramp.to < 1)).toBe(true);
    expect(plan.shots.every((s) => !s.shake && !s.pulses)).toBe(true);
    expect(plan.shots.length).toBeLessThanOrEqual(11);
  });

  it('minimal: a few long shots, photos whole, quiet transitions', () => {
    const plan = buildPlan(media, song, opts({ template: 'minimal', variant: 'cinematic' }));
    expect(plan.shots.length).toBeLessThanOrEqual(10);
    expect(plan.shots.every((s) => ['fade', 'cut', 'lightleak'].includes(s.transition))).toBe(true);
    expect(
      plan.shots.filter((s) => s.items[0]?.kind === 'image').every((s) => s.fit === 'frame'),
    ).toBe(true);
    expect(plan.title?.style).toBe('clean');
  });

  it('photo dump: polaroid stacks and quick plain cuts', () => {
    const plan = buildPlan(media, song, opts({ template: 'photodump', variant: 'montage' }));
    expect(plan.shots.some((s) => s.layout === 'stack')).toBe(true);
    expect(plan.title?.style).toBe('boxed');
  });

  it('user video start points are used', () => {
    const plan = buildPlan(media, song, opts({ trims: { v0: 7.5 } }));
    const v0 = plan.shots.flatMap((s) => s.items).filter((x) => x.id === 'v0');
    expect(v0.length).toBeGreaterThan(0);
    expect(v0.every((x) => x.srcIn === 7.5)).toBe(true);
  });
});

describe('chapters', () => {
  const item = (t: number) => ({
    id: String(t),
    kind: 'image' as const,
    takenAt: t,
    score: 1,
    srcIn: 0,
    aspect: 1,
  });
  it('groups a trip by day and a day by part of the day', () => {
    const trip = [0, 1, 2].map((d) => item(M + d * DAY));
    expect(chapters(trip).map((g) => g.title)).toEqual(['Day 1', 'Day 2', 'Day 3']);
    const day = [9, 14, 20].map((h) =>
      item(Date.UTC(2026, 0, 10) + h * 3600e3 - new Date().getTimezoneOffset() * 6e4),
    );
    expect(chapters(day).map((g) => g.title)).toEqual(['Morning', 'Afternoon', 'Evening']);
  });

  it('counts photos, videos and days', () => {
    expect(totals([item(M), item(M + DAY)])).toBe('2 photos · 2 days');
  });
});
