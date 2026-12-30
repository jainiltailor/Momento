import { describe, expect, it } from 'vitest';
import { captionFrom } from './model.ts';
import { ideasFor, writeLines, type LineInput } from './lines.ts';

const at = (h: number) => new Date(2026, 4, 3, h).getTime();
const photo = (id: string, o: Partial<LineInput> & { label?: string; faces?: number } = {}) =>
  ({
    insight: {
      id,
      takenAt: at(9),
      faces: o.faces ?? 0,
      labels: o.label ? [{ name: o.label, score: 0.8 }] : null,
      scene: null,
    },
    place: o.place ?? '',
    city: o.city ?? '',
    timed: o.timed ?? false,
  }) satisfies LineInput;
const all = (p: LineInput) => ideasFor(p).map((i) => i.text);

describe('journal captions', () => {
  it('use what the photo shows, where it was taken', () => {
    const [first] = all(photo('a', { label: 'espresso', place: 'Nottingham' }));
    expect(['Coffee stop in Nottingham', 'Slow coffee in Nottingham']).toContain(first);
    expect(all(photo('b', { faces: 4, place: 'Surat' }))[0]).toBe('All of us in Surat');
  });
  it('name the landmark first at an exact place', () => {
    const ideas = all(photo('a', { place: 'Tower Bridge', city: 'London' }));
    expect(ideas[0]).toContain('Tower Bridge');
    expect(ideas.some((t) => t.includes('London'))).toBe(true);
  });
  it('claim nothing that is not known', () => {
    for (const t of all(photo('a'))) expect(t).not.toMatch(/\{p\}|morning|coffee|sunny/i);
    expect(all(photo('a', { place: 'Surat' })).join()).not.toMatch(/morning/i);
    expect(all(photo('a', { place: 'Surat', timed: true }))[0]).toBe('A morning in Surat');
    expect(all(photo('a', { place: 'My balcony', city: 'Surat' })).join()).not.toMatch(/balcony/);
  });
  it('do not take warm colours alone for a sunset', () => {
    const scene = {
      brightness: 0.45,
      topBrightness: 0.6,
      bottomBrightness: 0.3,
      sunset: 0.6,
      warmth: 0.4,
      sand: 0,
      sky: 0,
      water: 0,
      white: 0,
      saturation: 0.5,
      green: 0,
    } as unknown as LineInput['insight']['scene'];
    const p = photo('a', { place: 'Nottingham' });
    p.insight.scene = scene as never;
    expect(all(p).join()).not.toMatch(/sun|golden/i);
  });
  it('do not repeat a line, and stay the same for the same photos', () => {
    const photos = Array.from({ length: 24 }, (_, i) =>
      photo(`p${i}`, { place: i < 12 ? 'London' : 'Surat', timed: true }),
    );
    const lines = writeLines(photos);
    const first = [...lines.values()].map((l) => l[0]!);
    expect(new Set(first).size).toBe(24);
    expect(writeLines(photos)).toEqual(lines);
    for (const l of lines.values()) {
      expect(l.length).toBeGreaterThan(5);
      expect(new Set(l).size).toBe(l.length);
      for (const t of l) expect(t.length).toBeLessThanOrEqual(80);
    }
  });
  it('give way to the user, also when they want no words', () => {
    const label = { place: '', region: '', country: '', date: null };
    expect(captionFrom(label, undefined, 'Written').line).toBe('Written');
    expect(captionFrom(label, { line: 'Mine' }, 'Written').line).toBe('Mine');
    expect(captionFrom(label, { line: '' }, 'Written').line).toBe('');
  });
});
