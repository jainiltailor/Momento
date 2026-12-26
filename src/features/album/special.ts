/**
 * Special album pages: a route map of where the photos were taken, "by the
 * numbers", short quote pages, a notes and wishes page to write on, and the
 * stop list for the map. Pure.
 */
import type { Occasion } from '../context/context.ts';
import type { PhotoInfo } from '../post/layouts.ts';

/** Stops along the way (photos taken close together are one stop), in time order, placed 0..1 in a box. */
export function routePoints(
  photos: readonly PhotoInfo[],
  boxAspect: number,
): { points: Array<[number, number]>; stops: number } | null {
  const geo = photos
    .filter((p) => p.gps)
    .sort((a, b) => a.takenAt - b.takenAt)
    .map((p) => p.gps!);
  if (geo.length < 2) return null;
  const meanLat = geo.reduce((s, g) => s + g.lat, 0) / geo.length;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const xy = geo.map((g) => [g.lon * k, -g.lat] as [number, number]);
  const minX = Math.min(...xy.map((p) => p[0]));
  const maxX = Math.max(...xy.map((p) => p[0]));
  const minY = Math.min(...xy.map((p) => p[1]));
  const maxY = Math.max(...xy.map((p) => p[1]));
  const span = Math.max(maxX - minX, maxY - minY);
  // Under about 300 m apart: one place, no map.
  if (span < 0.003) return null;
  // Group into stops: a new stop when far from the last one.
  const stops: Array<[number, number]> = [];
  for (const p of xy) {
    const last = stops.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > span * 0.06) stops.push(p);
  }
  const keep =
    stops.length > 12 ? stops.filter((_, i) => i % Math.ceil(stops.length / 12) === 0) : stops;
  if (keep.length < 2) return null;
  // Fit inside the box, keeping the shape, with room around.
  const w = maxX - minX || 1e-6;
  const h = maxY - minY || 1e-6;
  const scale = Math.min(0.8 / w, (0.8 * boxAspect) / h);
  const ox = (1 - w * scale) / 2;
  const oy = (1 - (h * scale) / boxAspect) / 2;
  const points = keep.map(
    ([x, y]) =>
      [ox + (x - minX) * scale, oy + ((y - minY) * scale) / boxAspect] as [number, number],
  );
  return { points, stops: points.length };
}

export interface AlbumNumbers {
  photos: number;
  days: number;
  places: number;
  smiles: number;
}

export function albumNumbers(photos: readonly PhotoInfo[], places: number): AlbumNumbers {
  return {
    photos: photos.length,
    days: new Set(photos.map((p) => new Date(p.takenAt).toDateString())).size,
    places,
    smiles: photos.filter((p) => (p.faces ?? 0) > 0).length,
  };
}

/** Our own short lines for quote pages, by occasion. */
const LINES: Record<Occasion, string[]> = {
  wedding: ['Two hearts, one story', 'And so it begins', 'The best day, in pieces'],
  anniversary: ['Still choosing you', 'Another year of us', 'Love, on repeat'],
  birthday: ['Another trip around the sun', 'Make a wish', 'The best is yet to come'],
  graduation: ['We did it', 'Onwards and upwards', 'The start of something'],
  trip: ['Wander often', 'Not all who roam are lost', 'Somewhere, worth remembering'],
  festival: ['Lights, colour and us', 'Days worth celebrating', 'Together, in the glow'],
  baby: ['Tiny hands, big love', 'Our little adventure', 'Every day a first'],
  party: ['The night we danced', 'Good times, loud music', 'Best night ever'],
  family: ['Home is people', 'All of us', 'Where the stories start'],
  friends: ['Friends like these', 'Remember this?', 'The good old days are now'],
  general: ['Moments worth keeping', 'Little things, big memories', 'Here we are'],
};

export function quoteLines(occasion: Occasion | undefined): string[] {
  return LINES[occasion ?? 'general'] ?? LINES.general;
}

/** Occasions where people like to write in the album. */
export const NOTES_OCCASIONS: Occasion[] = [
  'wedding',
  'anniversary',
  'birthday',
  'baby',
  'graduation',
  'family',
];
