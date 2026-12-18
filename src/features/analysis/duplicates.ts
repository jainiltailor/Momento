import { hammingDistance } from './metrics.ts';

export interface HashedItem {
  id: string;
  hash: string;
  takenAt: number;
  score: number;
}

export interface DuplicateOptions {
  /** Always similar at or below this distance (out of 64 bits). Dark or plain areas make
   * neighbouring cells nearly equal, so re-saved copies can differ by up to ~10 bits. */
  strict: number;
  /** Similar at or below this distance when taken close together (bursts). */
  loose: number;
  /** "Close together" window in ms. */
  burstMs: number;
}

const DEFAULTS: DuplicateOptions = { strict: 10, loose: 14, burstMs: 2 * 60 * 1000 };

/**
 * Group near-identical photos. Returns, for each item that is not the best of
 * its group, the id of the best one. The best is the highest score.
 */
export function findDuplicates(
  items: readonly HashedItem[],
  options: Partial<DuplicateOptions> = {},
): Map<string, string> {
  const opts = { ...DEFAULTS, ...options };
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i]!;
      const b = items[j]!;
      const d = hammingDistance(a.hash, b.hash);
      const close = Math.abs(a.takenAt - b.takenAt) <= opts.burstMs;
      if (d <= opts.strict || (close && d <= opts.loose)) parent[find(i)] = find(j);
    }
  }

  const groups = new Map<number, number[]>();
  items.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });

  const result = new Map<string, string>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const best = members.reduce((b, i) => (items[i]!.score > items[b]!.score ? i : b), members[0]!);
    for (const i of members) if (i !== best) result.set(items[i]!.id, items[best]!.id);
  }
  return result;
}
