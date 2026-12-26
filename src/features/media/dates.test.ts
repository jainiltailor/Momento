import { describe, expect, it } from 'vitest';
import { dateGroups, rangeLabel, trips } from './dates';
import type { MediaItem } from './types';

const at = (id: string, iso: string) => ({ id, takenAt: new Date(iso).getTime() }) as MediaItem;

const items = [
  at('a', '2024-07-12T10:00'),
  at('b', '2024-07-13T10:00'),
  at('c', '2024-07-15T09:00'),
  at('d', '2026-12-01T10:00'),
  at('e', '2026-12-02T10:00'),
  at('f', '2026-12-20T12:00'),
  at('g', '2026-12-21T12:00'),
  at('h', '2026-12-22T12:00'),
];
const now = new Date('2026-12-24T12:00').getTime();

describe('dates', () => {
  it('splits trips where two whole days have no photos', () => {
    expect(trips(items).map((t) => t.map((i) => i.id).join(''))).toEqual(['abc', 'de', 'fgh']);
  });

  it('labels ranges compactly', () => {
    expect(rangeLabel(items[0]!.takenAt, items[2]!.takenAt)).toBe('12–15 Jul 2024');
    expect(rangeLabel(items[0]!.takenAt, items[0]!.takenAt)).toBe('12 Jul 2024');
  });

  it('offers last 7 days, this month and each trip of 3+, newest first', () => {
    const g = dateGroups(items, now);
    expect(g.map((x) => [x.label, x.ids.join('')])).toEqual([
      ['Last 7 days', 'fgh'],
      ['This month', 'defgh'],
      ['12–15 Jul 2024', 'abc'],
    ]);
    expect(g[2]!.detail).toBe('4 days');
  });

  it('offers nothing that keeps every photo', () => {
    expect(dateGroups(items.slice(5), now)).toEqual([]);
  });
});
