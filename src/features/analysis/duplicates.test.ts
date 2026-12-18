import { describe, expect, it } from 'vitest';
import { findDuplicates } from './duplicates.ts';

const T = Date.UTC(2024, 6, 1);

describe('findDuplicates', () => {
  it('groups near-identical photos and keeps the best one', () => {
    const dupes = findDuplicates([
      { id: 'a', hash: 'ffff0000ffff0000', takenAt: T, score: 70 },
      { id: 'b', hash: 'ffff0000ffff0001', takenAt: T + 5 * 3600e3, score: 90 },
      { id: 'c', hash: '0000ffff0000ffff', takenAt: T, score: 50 },
    ]);
    expect(Object.fromEntries(dupes)).toEqual({ a: 'b' });
  });

  it('uses a looser threshold for burst shots taken close together', () => {
    const items = [
      { id: 'a', hash: 'ffff0000ffff0000', takenAt: T, score: 80 },
      { id: 'b', hash: 'ffff0000ffff0fff', takenAt: T + 30e3, score: 60 }, // 12 bits apart
    ];
    expect(Object.fromEntries(findDuplicates(items))).toEqual({ b: 'a' });
    const apart = items.map((i, n) => ({ ...i, takenAt: T + n * 86400e3 }));
    expect(findDuplicates(apart).size).toBe(0);
  });
});
