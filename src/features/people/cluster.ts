/**
 * Group face descriptors into people. Faces closer than `threshold`
 * (Euclidean distance between 128-number descriptors) are the same person.
 * Pure and deterministic.
 */

export interface FaceVector {
  id: string;
  itemId: string;
  vector: ArrayLike<number>;
}

export function distance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    s += d * d;
  }
  return Math.sqrt(s);
}

function mean(vectors: ReadonlyArray<ArrayLike<number>>): number[] {
  const out = new Array<number>(vectors[0]?.length ?? 0).fill(0);
  for (const v of vectors) for (let i = 0; i < out.length; i++) out[i]! += v[i]! / vectors.length;
  return out;
}

interface Group {
  faces: FaceVector[];
  centre: number[];
  items: Set<string>;
}

/**
 * Each face joins the nearest group whose average is closer than the
 * threshold (else starts a new one); then groups whose averages are close
 * are joined. Two faces from the same photo are never the same person.
 * Fast enough for thousands of faces.
 */
export function clusterFaces(faces: readonly FaceVector[], threshold = 0.5): FaceVector[][] {
  const groups: Group[] = [];
  for (const f of faces) {
    let best: Group | null = null;
    let bestD = threshold;
    for (const g of groups) {
      if (g.items.has(f.itemId)) continue;
      const d = distance(g.centre, f.vector);
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    if (best) {
      best.faces.push(f);
      best.items.add(f.itemId);
      best.centre = mean(best.faces.map((x) => x.vector));
    } else groups.push({ faces: [f], centre: Array.from(f.vector), items: new Set([f.itemId]) });
  }
  // Join groups that turned out to be the same person.
  let joined = true;
  while (joined) {
    joined = false;
    outer: for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i]!;
        const b = groups[j]!;
        if ([...b.items].some((x) => a.items.has(x))) continue;
        if (distance(a.centre, b.centre) < threshold * 0.9) {
          a.faces.push(...b.faces);
          b.items.forEach((x) => a.items.add(x));
          a.centre = mean(a.faces.map((x) => x.vector));
          groups.splice(j, 1);
          joined = true;
          break outer;
        }
      }
    }
  }
  return groups
    .map((g) => g.faces)
    .sort((a, b) => b.length - a.length || a[0]!.id.localeCompare(b[0]!.id));
}
