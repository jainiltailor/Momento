/**
 * Reel templates: named formats people recognise (photo dump, Wrapped, slow
 * motion, hype, minimal, then and now). Pacing, transitions and effects come
 * from TEMPLATE_RULES in plan.ts; the structure that a format needs (chapter
 * cards, a then/now split, words on the beat) is applied here, after the
 * normal plan is built.
 *
 * Type-only imports from plan.ts keep this file free of import cycles.
 */
import type {
  MusicClip,
  Shot,
  ShotItem,
  StoryMedia,
  StoryOptions,
  StoryPlan,
  TemplateId,
} from './plan.ts';

export interface TemplateInfo {
  id: TemplateId;
  name: string;
  hint: string;
}

export const TEMPLATES: TemplateInfo[] = [
  { id: 'auto', name: 'Auto', hint: 'Three styles from your vibe' },
  { id: 'photodump', name: 'Photo dump', hint: 'Quick cuts and polaroids landing' },
  { id: 'wrapped', name: 'Wrapped', hint: 'Month by month or day by day, with totals' },
  { id: 'slowmo', name: 'Slow-motion moment', hint: 'Slowed videos, soft and dreamy' },
  { id: 'hype', name: 'Glitch & hype', hint: 'Glitches and big words on the beat' },
  { id: 'minimal', name: 'Minimal', hint: 'One photo per phrase, clean and calm' },
  { id: 'thenandnow', name: 'Then & now', hint: 'Oldest photos, then a wipe to the newest' },
  { id: 'velocity', name: 'Velocity edit', hint: 'Clips rush in fast and land slow on the beat' },
  {
    id: 'vlog',
    name: 'Mini vlog',
    hint: 'Clips in order with the time of day, like a day in the life',
  },
];

export const templateName = (id: TemplateId | undefined) =>
  TEMPLATES.find((t) => t.id === (id ?? 'auto'))?.name ?? 'Auto';

interface Item {
  id: string;
  kind: 'image' | 'video';
  takenAt: number;
  score: number;
  srcIn: number;
  aspect: number;
}

function itemsOf(media: readonly StoryMedia[], o: StoryOptions): Item[] {
  return media
    .filter((m) => !o.exclude.includes(m.id))
    .map((m) => ({
      id: m.id,
      kind: m.kind,
      takenAt: m.takenAt,
      score: m.score,
      srcIn: o.trims?.[m.id] ?? m.moments?.[0]?.start ?? 0,
      aspect: m.aspect ?? 0.5625,
    }))
    .sort((a, b) => a.takenAt - b.takenAt);
}

const asShotItem = (i: Item): ShotItem => ({ id: i.id, kind: i.kind, srcIn: i.srcIn });

/** A shot showing one item, keeping the timing and motion of the shot it replaces. */
function single(base: Shot, item: Item): Shot {
  const rest: Shot = { ...base };
  delete rest.caption;
  delete rest.fit;
  return {
    ...rest,
    layout: 'single',
    items: [asShotItem(item)],
    ...(item.aspect > 1.15 ? { fit: 'frame' as const } : {}),
  };
}

function card(base: Shot, title: string, subtitle: string | undefined, bg: Item | undefined): Shot {
  return {
    start: base.start,
    end: base.end,
    layout: 'card',
    items: bg && bg.kind === 'image' ? [asShotItem(bg)] : [],
    motion: { from: { scale: 1.05, x: 0, y: 0 }, to: { scale: 1.12, x: 0, y: 0 } },
    transition: base.start === 0 ? 'fade' : base.end - base.start >= 0.45 ? 'zoomblur' : 'cut',
    accent: base.accent,
    card: { title, ...(subtitle ? { subtitle } : {}) },
    ...(base.section ? { section: base.section } : {}),
  };
}

/** Takes `n` items from a group: its best, shown in time order, repeating if needed. */
function take(group: readonly Item[], n: number): Item[] {
  if (n <= 0 || group.length === 0) return [];
  const best = [...group].sort((a, b) => b.score - a.score).slice(0, n);
  const ordered = best.sort((a, b) => a.takenAt - b.takenAt);
  const out: Item[] = [];
  for (let k = 0; out.length < n; k += 1) out.push(ordered[k % ordered.length]!);
  return out;
}

const DAY = 86_400_000;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function partOfDay(t: number): string {
  const h = new Date(t).getHours();
  return h < 5
    ? 'Late night'
    : h < 12
      ? 'Morning'
      : h < 17
        ? 'Afternoon'
        : h < 21
          ? 'Evening'
          : 'Night';
}

interface Group {
  title: string;
  subtitle?: string;
  items: Item[];
}

/** Chapters: by month for long spans, by day for trips, else by part of the day. */
export function chapters(items: readonly Item[]): Group[] {
  if (items.length === 0) return [];
  const span = items.at(-1)!.takenAt - items[0]!.takenAt;
  const groups: Group[] = [];
  const first = new Date(items[0]!.takenAt);
  const dayIndex = (t: number) => {
    const d = new Date(t);
    const a = Date.UTC(first.getFullYear(), first.getMonth(), first.getDate());
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - a) / DAY);
  };
  for (const it of items) {
    const d = new Date(it.takenAt);
    let key: string;
    let subtitle: string | undefined;
    if (span > 45 * DAY) {
      key = MONTHS[d.getMonth()]!;
      if (d.getFullYear() !== first.getFullYear()) key += ` ${d.getFullYear()}`;
    } else if (span > DAY * 0.75) {
      key = `Day ${dayIndex(it.takenAt) + 1}`;
      subtitle = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    } else {
      key = partOfDay(it.takenAt);
    }
    const last = groups.at(-1);
    if (last?.title === key) last.items.push(it);
    else groups.push({ title: key, ...(subtitle ? { subtitle } : {}), items: [it] });
  }
  return groups;
}

/** Merge the smallest neighbouring chapters until there are at most `max`. */
function mergeTo(groups: Group[], max: number): Group[] {
  const g = groups.map((x) => ({ ...x, items: [...x.items] }));
  while (g.length > Math.max(1, max)) {
    let best = 0;
    for (let i = 1; i < g.length - 1; i += 1)
      if (
        g[i]!.items.length + g[i + 1]!.items.length <
        g[best]!.items.length + g[best + 1]!.items.length
      )
        best = i;
    const a = g[best]!;
    const b = g[best + 1]!;
    g.splice(best, 2, {
      title: `${a.title.split(' – ')[0]} – ${b.title.split(' – ').at(-1)}`,
      items: [...a.items, ...b.items],
    });
  }
  return g;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Totals for the closing card, e.g. "128 photos · 6 videos · 12 days". */
export function totals(items: readonly Item[]): string {
  const photos = items.filter((i) => i.kind === 'image').length;
  const videos = items.length - photos;
  const days = new Set(items.map((i) => new Date(i.takenAt).toDateString())).size;
  const parts = [plural(photos, 'photo')];
  if (videos) parts.push(plural(videos, 'video'));
  if (days > 1) parts.push(plural(days, 'day'));
  return parts.join(' · ');
}

function wrapped(plan: StoryPlan, media: readonly StoryMedia[], o: StoryOptions): StoryPlan {
  const items = itemsOf(media, o);
  if (items.length < 2 || plan.shots.length < 5) return plan;
  const timing = plan.shots;
  const n = timing.length;
  // The opening title shows over the best photos, so chapters start after it.
  // The last shot is the totals card.
  const titleEnd = plan.title?.end ?? 0;
  let opening = 1;
  while (opening < n - 4 && timing[opening]!.start < titleEnd - 0.05) opening += 1;
  const slots = n - 1 - opening;
  const groups = mergeTo(chapters(items), Math.floor(slots / 3));
  const cards = groups.length > 1 ? groups.length : 0;
  const photoSlots = slots - cards;
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  const counts = groups.map((g) => Math.max(1, Math.round((g.items.length / total) * photoSlots)));
  // Fix rounding so the counts fill the slots exactly.
  let diff = photoSlots - counts.reduce((a, b) => a + b, 0);
  for (let k = 0; diff !== 0 && k < 1000; k += 1) {
    const i = k % counts.length;
    if (diff > 0) {
      counts[i]! += 1;
      diff -= 1;
    } else if (counts[i]! > 1) {
      counts[i]! -= 1;
      diff += 1;
    }
  }
  const best = [...items].sort((a, b) => b.score - a.score);
  const shots: Shot[] = [];
  for (let i = 0; i < opening; i += 1) shots.push(single(timing[i]!, best[i % best.length]!));
  let k = opening;
  groups.forEach((g, gi) => {
    const bg = [...g.items].filter((i) => i.kind === 'image').sort((a, b) => b.score - a.score)[0];
    if (cards && k < n - 1) {
      // A card lasts at least 1.2 s; the shots it covers are not used for photos.
      const slot = { ...timing[k]! };
      let used = 1;
      while (slot.end - slot.start < 1.2 && k + used < n - 1) {
        slot.end = timing[k + used]!.end;
        used += 1;
      }
      shots.push(card(slot, g.title, g.subtitle ?? totals(g.items), bg));
      k += used;
    }
    for (const it of take(g.items, counts[gi]!)) {
      if (k >= n - 1) break;
      shots.push(single(timing[k]!, it));
      k += 1;
    }
  });
  while (k < n - 1) {
    shots.push(single(timing[k]!, best[k % best.length]!));
    k += 1;
  }
  const year = new Date(items.at(-1)!.takenAt).getFullYear();
  const closing = o.title ? o.title : `${year} wrapped`;
  const bgBest = best.find((i) => i.kind === 'image');
  shots.push(card(timing[n - 1]!, closing, totals(items), bgBest));
  return { ...plan, shots };
}

function thenAndNow(
  plan: StoryPlan,
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  const items = itemsOf(media, o);
  const n = plan.shots.length;
  if (items.length < 4 || n < 4) return plan;
  // Split at the first big moment of the song, else halfway.
  const hit = music?.hits?.find((h) => h > 2 && h < plan.duration - 3);
  let m = Math.floor(n / 2);
  if (hit !== undefined) {
    const at = plan.shots.findIndex((s) => Math.abs(s.start - hit) < 0.3);
    if (at > 1 && at < n - 2) m = at;
  }
  const half = Math.floor(items.length / 2);
  const old = items.slice(0, half);
  const recent = items.slice(half);
  const shots: Shot[] = [];
  const oldTake = take(old, m);
  const newTake = take(recent, n - 1 - m);
  for (let i = 0; i < n - 1; i += 1) {
    const it = i < m ? oldTake[i]! : newTake[i - m]!;
    const s = single(plan.shots[i]!, it);
    s.label = i < m ? 'THEN' : 'NOW';
    if (i === m) s.transition = 'wipe';
    shots.push(s);
  }
  // Close on both side by side.
  const last = plan.shots[n - 1]!;
  const a = [...old].sort((x, y) => y.score - x.score)[0]!;
  const b = [...recent].sort((x, y) => y.score - x.score)[0]!;
  const rest: Shot = { ...last };
  delete rest.caption;
  delete rest.fit;
  shots.push({
    ...rest,
    layout: 'split2',
    items: [asShotItem(a), asShotItem(b)],
    label:
      new Date(a.takenAt).getFullYear() !== new Date(b.takenAt).getFullYear()
        ? `${new Date(a.takenAt).getFullYear()} · ${new Date(b.takenAt).getFullYear()}`
        : 'THEN · NOW',
    transition: last.end - last.start >= 0.6 ? 'wipe' : 'cut',
  });
  return { ...plan, shots };
}

/** Big words from the title, one per energetic shot; the first two seconds glitch. */
function hype(plan: StoryPlan, o: StoryOptions): StoryPlan {
  const words = `${o.title} ${o.subtitle}`
    .split(/[\s·,]+/)
    .map((w) => w.trim().toUpperCase())
    .filter((w) => w.length > 0 && w.length <= 12);
  let w = 0;
  const shots = plan.shots.map((s, i) => {
    const out = { ...s };
    if (i > 0 && s.start < 2 && s.end - s.start >= 0.3) out.transition = i % 2 ? 'glitch' : 'flash';
    const title = plan.title;
    const afterTitle = !title || s.start >= title.end;
    if (
      words.length &&
      afterTitle &&
      (s.accent || ((s.section === 'chorus' || s.section === 'drop') && i % 2 === 0)) &&
      s.end - s.start >= 0.4
    ) {
      out.word = words[w % words.length];
      w += 1;
    }
    return out;
  });
  return { ...plan, shots };
}

/** Merge the last shots so the ending lasts at least `seconds` (closing cards, the then/now split). */
function longEnding(plan: StoryPlan, seconds: number): StoryPlan {
  const shots = [...plan.shots];
  while (shots.length > 3 && plan.duration - shots.at(-1)!.start < seconds) {
    const last = shots.pop()!;
    shots[shots.length - 1] = { ...shots.at(-1)!, end: last.end };
  }
  return { ...plan, shots };
}

/** Clock time, as a vlog shows it: "9:14 am". */
export function clockLabel(t: number): string {
  const d = new Date(t);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * Mini vlog: shots in the order they were taken, each with the time of day
 * in the corner when it moves on by ten minutes or more.
 */
function vlog(plan: StoryPlan, media: readonly StoryMedia[]): StoryPlan {
  const at = new Map(media.map((m) => [m.id, m.takenAt]));
  let last = -Infinity;
  const shots = plan.shots.map((s) => {
    const t = s.items[0] ? at.get(s.items[0].id) : undefined;
    if (t === undefined || s.layout === 'card') return s;
    if (t - last < 10 * 60e3) return s;
    last = t;
    return { ...s, label: clockLabel(t) };
  });
  return { ...plan, shots };
}

export function applyTemplate(
  plan: StoryPlan,
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  if (plan.shots.length === 0) return plan;
  switch (o.template) {
    case 'wrapped':
      return wrapped(longEnding(plan, 2.2), media, o);
    case 'thenandnow':
      return thenAndNow(longEnding(plan, 2.5), media, music, o);
    case 'hype':
      return hype(plan, o);
    case 'vlog':
      return vlog(longEnding(plan, 2.2), media);
    default:
      return plan;
  }
}
