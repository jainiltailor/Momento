import type { MediaItem } from './types.ts';

/**
 * Ways to keep only some of the photos by when they were taken: the last
 * 7 days, this month, and each trip (a run of days with photos, split
 * where two or more whole days have no photos).
 */
export interface DateGroup {
  id: string;
  label: string;
  /** e.g. "4 days" for a trip. */
  detail?: string;
  ids: string[];
}

const DAY = 24 * 60 * 60 * 1000;
/** Calendar days between photos that start a new trip (2 = one empty day is fine). */
export const TRIP_GAP_DAYS = 2;
const MIN_TRIP = 3;

const fmt = (t: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(t).toLocaleDateString('en-GB', opts);

/** "12–15 Jul 2024", "30 Jun – 2 Jul 2024", "28 Dec 2023 – 2 Jan 2024", or one day. */
export function rangeLabel(from: number, to: number): string {
  const a = new Date(from);
  const b = new Date(to);
  const sameDay = a.toDateString() === b.toDateString();
  if (sameDay) return fmt(from, { day: 'numeric', month: 'short', year: 'numeric' });
  if (a.getFullYear() !== b.getFullYear())
    return `${fmt(from, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  if (a.getMonth() !== b.getMonth())
    return `${fmt(from, { day: 'numeric', month: 'short' })} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return `${a.getDate()}–${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** Split items, oldest first, wherever two photos are more than TRIP_GAP_DAYS days apart. */
export function trips(items: readonly MediaItem[]): MediaItem[][] {
  const sorted = [...items].sort((a, b) => a.takenAt - b.takenAt);
  const out: MediaItem[][] = [];
  for (const item of sorted) {
    const last = out[out.length - 1];
    const gap = last
      ? Math.round((startOfDay(item.takenAt) - startOfDay(last[last.length - 1]!.takenAt)) / DAY)
      : Infinity;
    if (last && gap <= TRIP_GAP_DAYS) last.push(item);
    else out.push([item]);
  }
  return out;
}

export function dateGroups(items: readonly MediaItem[], now = Date.now()): DateGroup[] {
  const out: DateGroup[] = [];
  const total = items.length;
  const add = (g: DateGroup) => {
    // Only offer choices that keep some photos but not all of them.
    if (g.ids.length > 0 && g.ids.length < total && !out.some((o) => same(o.ids, g.ids)))
      out.push(g);
  };
  add({
    id: 'week',
    label: 'Last 7 days',
    ids: items.filter((i) => i.takenAt >= now - 7 * DAY && i.takenAt <= now + DAY).map((i) => i.id),
  });
  const n = new Date(now);
  const monthStart = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
  add({
    id: 'month',
    label: 'This month',
    ids: items.filter((i) => i.takenAt >= monthStart && i.takenAt <= now + DAY).map((i) => i.id),
  });
  const runs = trips(items).filter((r) => r.length >= MIN_TRIP);
  if (runs.length >= 2) {
    // Newest trip first: that is usually the one people want to post.
    [...runs].reverse().forEach((r) => {
      const from = r[0]!.takenAt;
      const to = r[r.length - 1]!.takenAt;
      const days = Math.round((startOfDay(to) - startOfDay(from)) / DAY) + 1;
      add({
        id: `trip-${from}`,
        label: rangeLabel(from, to),
        detail: days > 1 ? `${days} days` : 'one day',
        ids: r.map((i) => i.id),
      });
    });
  }
  return out;
}

function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function same(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}
