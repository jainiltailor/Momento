import { describe, expect, it } from 'vitest';
import { clusterFaces, type FaceVector } from './cluster.ts';
import { applyFocus, useFocus } from './focus.ts';
import { parseSearch, searchItems, type SearchItem } from './search.ts';

/** A face print near one of a few "people", with a little noise. */
function face(id: string, itemId: string, person: number, noise: number): FaceVector {
  const v = Array.from(
    { length: 128 },
    (_, i) => (i % 4 === person ? 0.2 : 0) + Math.sin(i * 7 + noise) * 0.01,
  );
  return { id, itemId, vector: v };
}

describe('grouping faces into people', () => {
  it('puts the same person together and keeps others apart', () => {
    const faces = [
      face('a1', 'p1', 0, 1),
      face('a2', 'p2', 0, 2),
      face('a3', 'p3', 0, 3),
      face('b1', 'p1', 1, 4),
      face('b2', 'p4', 1, 5),
      face('c1', 'p5', 2, 6),
    ];
    const groups = clusterFaces(faces);
    expect(groups.map((g) => g.map((f) => f.id).sort())).toEqual([
      ['a1', 'a2', 'a3'],
      ['b1', 'b2'],
      ['c1'],
    ]);
  });

  it('never puts two faces from one photo in the same person', () => {
    const groups = clusterFaces([face('x', 'p1', 0, 1), face('y', 'p1', 0, 1.01)]);
    expect(groups).toHaveLength(2);
  });
});

const day = (d: number, h: number) => new Date(2026, 6, d, h).getTime();
const items: SearchItem[] = [
  {
    id: '1',
    kind: 'image',
    takenAt: day(1, 10),
    theme: 'beach',
    labels: ['seashore'],
    people: ['riya'],
  },
  {
    id: '2',
    kind: 'image',
    takenAt: day(1, 12),
    theme: 'dog',
    labels: ['golden retriever'],
    people: [],
  },
  {
    id: '3',
    kind: 'image',
    takenAt: day(2, 19),
    theme: 'food',
    labels: ['pizza'],
    people: ['riya', 'arjun'],
  },
  { id: '4', kind: 'video', takenAt: day(2, 21), theme: 'general', labels: [], people: ['arjun'] },
  { id: '5', kind: 'image', takenAt: day(3, 9), theme: 'beach', labels: [], people: [] },
];
const people = [
  { id: 'riya', name: 'Riya' },
  { id: 'arjun', name: 'Arjun' },
];

describe('finding photos from a description', () => {
  it('reads themes, "<theme> day", people, times, days and videos', () => {
    const c = parseSearch("the beach day with Riya's dog in the evening", people);
    expect(c.dayThemes).toEqual(['beach']);
    expect(c.themes).toEqual(['dog']);
    expect(c.people).toEqual(['riya']);
    expect(c.times).toEqual(['evening']);
    expect(parseSearch('day 2 videos', people)).toMatchObject({ days: [2], videos: true });
    expect(parseSearch('last day', people).days).toEqual([-1]);
  });

  it('finds what matches every part, or else any part', () => {
    expect(searchItems(items, 'the beach day', people).ids).toEqual(['1', '2', '5']);
    expect(searchItems(items, 'Riya and Arjun', people).ids).toEqual(['3']);
    expect(searchItems(items, 'day 2 videos', people).ids).toEqual(['4']);
    expect(searchItems(items, 'dinner in the evening', people).ids).toEqual(['3']);
    const loose = searchItems(items, 'dog at night', people);
    expect(loose.loose).toBe(true);
    expect(loose.ids).toContain('2');
    expect(searchItems(items, 'zzz', people).ids).toEqual([]);
  });
});

describe('focus', () => {
  it('keeps only chosen items, unless fewer than two would be left', () => {
    useFocus.getState().set(['1', '3'], 'test');
    expect(applyFocus(items).map((i) => i.id)).toEqual(['1', '3']);
    useFocus.getState().set(['1'], 'test');
    expect(applyFocus(items)).toHaveLength(5);
    useFocus.getState().clear();
  });
});
