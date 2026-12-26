/**
 * Turns a design (design/types.ts), the user's photos and their song into a
 * StoryPlan. Blocks are timed in beats, so the same design fits a fast or a
 * slow song; block edges snap to the song's real beats. Pure.
 */
import {
  TRANSITION_TIME,
  candidates,
  type Candidate,
  type Motion,
  type MusicClip,
  type Shot,
  type ShotItem,
  type ShotLayout,
  type StoryMedia,
  type StoryOptions,
  type StoryPlan,
  type Transition,
} from '../plan.ts';
import type {
  BlockSpec,
  Camera,
  Design,
  LayerSpec,
  PickRule,
  ShotLayer,
  TextLayer,
  TextRole,
} from './types.ts';

const round = (v: number) => Math.round(v * 1000) / 1000;
const MIN_SHOT = 0.3;

/** Seconds per beat: the song's own when it has a clear beat, else a steady pulse by pace. */
export function beatLength(music: MusicClip | null, speed = 1): number {
  let b = 0.6;
  if (music?.hasClearBeat && music.beats.length >= 4) {
    const gaps = music.beats
      .slice(1)
      .map((x, i) => x - music.beats[i]!)
      .filter((g) => g > 0.2 && g < 1.5)
      .sort((a, c) => a - c);
    if (gaps.length) b = gaps[Math.floor(gaps.length / 2)]!;
  } else if (music) {
    b = 60 / (music.pace === 'fast' ? 124 : music.pace === 'slow' ? 80 : 100);
  }
  return Math.min(1.2, Math.max(0.25, b)) / Math.max(0.25, speed);
}

const CAMERA: Record<Camera, Motion> = {
  push: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1.16, x: 0, y: 0 } },
  pull: { from: { scale: 1.18, x: 0, y: 0 }, to: { scale: 1.02, x: 0, y: 0 } },
  panLeft: { from: { scale: 1.16, x: 0.06, y: 0 }, to: { scale: 1.16, x: -0.06, y: 0 } },
  panRight: { from: { scale: 1.16, x: -0.06, y: 0 }, to: { scale: 1.16, x: 0.06, y: 0 } },
  panUp: { from: { scale: 1.16, x: 0, y: 0.06 }, to: { scale: 1.16, x: 0, y: -0.06 } },
  panDown: { from: { scale: 1.16, x: 0, y: -0.06 }, to: { scale: 1.16, x: 0, y: 0.06 } },
  tilt: { from: { scale: 1.18, x: 0, y: 0, rot: -4 }, to: { scale: 1.1, x: 0, y: 0, rot: 0 } },
  punch: { from: { scale: 1.32, x: 0, y: 0 }, to: { scale: 1.06, x: 0, y: 0 } },
  still: { from: { scale: 1.03, x: 0, y: 0 }, to: { scale: 1.03, x: 0, y: 0 } },
  drift: { from: { scale: 1.08, x: -0.02, y: 0.01 }, to: { scale: 1.13, x: 0.02, y: -0.01 } },
  reframe: {
    from: { scale: 1.3, x: 0.05, y: -0.03, rot: 2 },
    to: { scale: 1.1, x: -0.03, y: 0.02, rot: 0 },
  },
};

const NEED: Record<ShotLayout, number> = {
  single: 1,
  split2: 2,
  split3: 3,
  grid4: 4,
  stack: 3,
  card: 1,
};

/** The order of blocks that fills `length` seconds: intro, the body repeated, outro. */
export function blockOrder(
  d: Design,
  beat: number,
  length: number,
  maxBody = Infinity,
): Array<{ block: BlockSpec; part: 'intro' | 'body' | 'outro'; round: number; rounds: number }> {
  const secs = (b: BlockSpec) => b.beats * beat;
  const introLen = d.intro.reduce((s, b) => s + secs(b), 0);
  const outroLen = d.outro.reduce((s, b) => s + secs(b), 0);
  const body: BlockSpec[] = [];
  let t = introLen;
  for (let k = 0; d.body.length > 0 && k < 600 && body.length < maxBody; k += 1) {
    const b = d.body[k % d.body.length]!;
    // Stop when the next block would overshoot by more than half of it.
    if (t + secs(b) * 0.5 + outroLen > length && body.length > 0) break;
    body.push(b);
    t += secs(b);
  }
  const rounds = Math.max(1, Math.ceil(body.length / Math.max(1, d.body.length)));
  return [
    ...d.intro.map((block) => ({ block, part: 'intro' as const, round: 0, rounds })),
    ...body.map((block, k) => ({
      block,
      part: 'body' as const,
      round: Math.floor(k / Math.max(1, d.body.length)),
      rounds,
    })),
    ...d.outro.map((block) => ({ block, part: 'outro' as const, round: 0, rounds })),
  ];
}

/** Snaps t to the nearest song beat within reach, never before `after`. */
function snap(t: number, beats: readonly number[], reach: number, after: number): number {
  let best = t;
  let gap = reach;
  for (const b of beats) {
    if (b <= after + MIN_SHOT) continue;
    const d = Math.abs(b - t);
    if (d < gap) {
      gap = d;
      best = b;
    }
    if (b > t + reach) break;
  }
  return best;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface SlotValues {
  title: string;
  subtitle: string;
  date: string;
  day: string;
  n: string;
  count: string;
  year: string;
  month: string;
}

export function fillSlots(text: string, v: SlotValues): string {
  return text
    .replace(/\{(\w+)\}/g, (_, k: string) => (k in v ? v[k as keyof SlotValues] : ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function keepRole(role: TextRole, text: StoryOptions['text']): boolean {
  if (role === 'deco') return true;
  return text !== 'none';
}

/** Picks the media for each shot. Keeps the story in time order, the best one where asked. */
class Picker {
  private used = new Set<string>();
  private pointer = 0;
  private last = '';
  constructor(
    private pool: Candidate[],
    private aspect: Map<string, number>,
    private subject: Set<string> = new Set(),
  ) {}
  get size() {
    return this.pool.length;
  }
  private key(c: Candidate) {
    return `${c.id}@${c.srcIn}`;
  }
  private take(c: Candidate): Candidate {
    this.used.add(this.key(c));
    this.last = c.id;
    return c;
  }
  private fresh(c: Candidate) {
    return !this.used.has(this.key(c)) && c.id !== this.last;
  }
  byId(id: string): Candidate | null {
    const c = this.pool.find((x) => x.id === id);
    return c ? this.take(c) : null;
  }
  pick(rule: PickRule, images = false, subject = false): Candidate | null {
    let list = images ? this.pool.filter((c) => c.kind === 'image') : this.pool;
    // Subject effects: photos where something clearly stands out, when any are known.
    if (subject) {
      const clear = list.filter((c) => this.subject.has(c.id));
      if (clear.length) list = clear;
    }
    if (list.length === 0) list = this.pool;
    if (list.length === 0) return null;
    if (list.every((c) => !this.fresh(c))) {
      // Everything has been shown once: start again (still never the same twice in a row).
      for (const c of list) this.used.delete(this.key(c));
    }
    const free = list.filter((c) => this.fresh(c));
    const from = free.length ? free : list;
    const asp = (c: Candidate) => this.aspect.get(c.id) ?? 0.5625;
    let pickOne: Candidate | undefined;
    if (rule === 'best') pickOne = [...from].sort((a, b) => b.score - a.score)[0];
    else if (rule === 'oldest') pickOne = from[0];
    else if (rule === 'newest') pickOne = from.at(-1);
    else {
      const match = (c: Candidate) =>
        rule === 'video'
          ? c.kind === 'video'
          : rule === 'landscape'
            ? asp(c) > 1.05
            : rule === 'portrait'
              ? asp(c) < 0.95
              : true;
      const after = from.filter((c) => this.pool.indexOf(c) >= this.pointer);
      pickOne = after.find(match) ?? from.find(match) ?? after[0] ?? from[0];
      if (pickOne) this.pointer = this.pool.indexOf(pickOne) + 1;
    }
    return pickOne ? this.take(pickOne) : null;
  }
}

const item = (c: Candidate): ShotItem => ({ id: c.id, kind: c.kind, srcIn: c.srcIn });

function dateOf(ms: number): { date: string; month: string; year: string } {
  const d = new Date(ms);
  return {
    date: `${MONTHS[d.getMonth()]} ${d.getDate()}`,
    month: MONTHS[d.getMonth()]!,
    year: String(d.getFullYear()),
  };
}

export function buildDesignPlan(
  design: Design,
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  const pool = candidates(media, o.exclude, o).sort(
    (a, b) => a.takenAt - b.takenAt || a.srcIn - b.srcIn,
  );
  const empty: StoryPlan = { duration: Math.max(5, o.length), shots: [], mood: o.mood };
  if (pool.length === 0) return empty;
  const beat = beatLength(music, o.speed);
  const distinct = new Set(pool.map((c) => c.id)).size;
  const maxBody = o.fit
    ? Math.max(d0(design), Math.ceil(distinct * 1.5) - design.intro.length - design.outro.length)
    : Infinity;
  const order = blockOrder(design, beat, o.length, maxBody);

  // Block edges, snapped to the song's beats.
  const beats = music?.hasClearBeat ? music.beats : [];
  const edges = [0];
  let t = 0;
  for (const { block } of order) {
    t += block.beats * beat;
    const prev = edges.at(-1)!;
    edges.push(round(beats.length ? snap(t, beats, beat * 0.35, prev) : t));
  }
  // Without "shorter if few photos", the video runs the full length asked for.
  if (!o.fit && edges.length > 2) {
    // Trim or stretch the last shot so the video ends at the length asked for.
    while (edges.length > 2 && edges[edges.length - 2]! > o.length - MIN_SHOT * 2) {
      edges.splice(edges.length - 2, 1);
      order.splice(order.length - 2, 1);
    }
    edges[edges.length - 1] = round(o.length);
  }

  const aspect = new Map(media.map((m) => [m.id, m.aspect ?? 0.5625]));
  const picker = new Picker(pool, aspect, new Set(media.filter((m) => m.subject).map((m) => m.id)));
  const startMs = pool[0]!.takenAt;
  const dayKeys = [...new Set(pool.map((c) => new Date(c.takenAt).toDateString()))];
  const title = o.title.trim() || design.defaultTitle;
  const photoCount = media.filter((m) => m.kind === 'image' && !o.exclude.includes(m.id)).length;
  const shots: Shot[] = [];
  let previous: Transition | undefined;

  order.forEach(({ block, part, round: r, rounds }, i) => {
    const start = edges[i]!;
    const end = edges[i + 1]!;
    if (end - start < MIN_SHOT) return;
    const len = end - start;
    // Subject effects need a photo (a still to lift the subject from).
    const needsPhoto = block.cutout && block.cutout !== 'lift';
    const first =
      shots.length === 0 && o.firstId
        ? picker.byId(o.firstId)
        : picker.pick(block.pick ?? (needsPhoto ? 'best' : 'next'), !!needsPhoto, !!needsPhoto);
    if (!first) return;
    const layout = block.layout ?? 'single';
    const items: ShotItem[] = [item(first)];
    for (let k = 1; k < NEED[layout]; k += 1) {
      const extra = picker.pick('next', true);
      if (extra && !items.some((x) => x.id === extra.id)) items.push(item(extra));
    }
    const finalLayout: ShotLayout = items.length >= NEED[layout] ? layout : 'single';
    if (finalLayout === 'single') items.length = 1;
    const extras: ShotItem[] = [];
    const slots = (block.layers ?? []).filter((l) => l.kind === 'photo').map((l) => l.slot);
    const wantExtras = slots.length ? Math.max(...slots) + 1 : 0;
    for (let k = 0; k < wantExtras; k += 1) {
      const extra = picker.pick('next', true);
      if (extra) extras.push(item(extra));
    }

    const when = dateOf(first.takenAt);
    const dayIndex = dayKeys.indexOf(new Date(first.takenAt).toDateString()) + 1;
    const values: SlotValues = {
      title,
      subtitle: o.subtitle,
      date: when.date,
      day: String(Math.max(1, dayIndex || Math.floor((first.takenAt - startMs) / 864e5) + 1)),
      n: String(part === 'body' ? rounds - r : rounds),
      count: String(photoCount),
      year: when.year,
      month: when.month,
    };
    const layers: ShotLayer[] = [];
    for (const l of block.layers ?? []) {
      const timing = {
        len,
        beats: beats.filter((b) => b >= start && b < end).map((b) => round(b - start)),
      };
      const resolved = resolveLayer(l, values, extras, o, timing);
      if (resolved) layers.push(resolved);
    }

    let transition: Transition = block.transition ?? (shots.length === 0 ? 'fade' : 'cut');
    if (shots.length === 0 && TRANSITION_TIME[transition] > len) transition = 'fade';
    else if (shots.length > 0 && TRANSITION_TIME[transition] * 1.4 > len) transition = 'cut';
    previous = transition;

    const beatFx = block.fx?.some((f) => f.kind === 'beatShake' || f.kind === 'beatRgb');
    const pulses =
      (block.pulse || beatFx) && beats.length
        ? beats.filter((b) => b > start + 0.05 && b < end - 0.05).map((b) => round(b - start))
        : undefined;
    const shot: Shot = {
      start,
      end,
      layout: finalLayout,
      items,
      motion: CAMERA[cameraFor(block.camera ?? 'drift', o.seed, i)],
      transition,
      accent: (music?.downbeats ?? []).some((d) => Math.abs(d - start) < 0.06),
      ...(block.fit ? { fit: block.fit } : {}),
      ...(pulses?.length ? { pulses } : {}),
      ...(block.shake ? { shake: true } : {}),
      ...(block.fx?.length ? { fx: block.fx } : {}),
      ...cutoutFor(block, first, shots, picker),
      ...(block.match ? { match: true } : {}),
      ...(block.maskShape ? { maskShape: block.maskShape } : {}),
      ...(block.ramp && first.kind === 'video' ? { ramp: block.ramp } : {}),
      ...(block.card
        ? {
            card: {
              title: fillSlots(block.card.title, values),
              subtitle: block.card.subtitle ? fillSlots(block.card.subtitle, values) : undefined,
            },
          }
        : {}),
      ...(block.label ? { label: fillSlots(block.label, values) } : {}),
      ...(layers.length ? { layers } : {}),
    };
    shots.push(shot);
  });
  void previous;
  if (shots.length === 0) return empty;
  // No gaps: each shot runs until the next one starts.
  for (let k = 0; k < shots.length - 1; k += 1)
    shots[k] = { ...shots[k]!, end: shots[k + 1]!.start };
  return { duration: shots.at(-1)!.end, shots, mood: o.mood };
}

/** The subject effect of a block, with the photos that flick behind a reveal (the ones just shown). */
function cutoutFor(
  block: BlockSpec,
  first: Candidate,
  shots: readonly Shot[],
  picker: Picker,
): Pick<Shot, 'cutout' | 'freezeAt'> {
  switch (block.cutout) {
    case 'reveal': {
      const want = block.flicks ?? 3;
      const backs: ShotItem[] = [];
      for (let k = shots.length - 1; k >= 0 && backs.length < want; k -= 1)
        for (const it of shots[k]!.items)
          if (it.kind === 'image' && it.id !== first.id && !backs.some((b) => b.id === it.id))
            backs.unshift(it);
      while (backs.length < want) {
        const extra = picker.pick('next', true);
        if (!extra || extra.id === first.id || backs.some((b) => b.id === extra.id)) break;
        backs.push(item(extra));
      }
      return { cutout: { kind: 'reveal', backs: backs.slice(-want), until: 0.55 } };
    }
    case 'pop':
      return { cutout: { kind: 'pop', until: 0.5 } };
    case 'parallax':
      return { cutout: { kind: 'parallax' } };
    case 'lift':
      return first.kind === 'video'
        ? { cutout: { kind: 'lift', at: 0.5 }, freezeAt: 0.5 }
        : { cutout: { kind: 'lift', at: 0.5 } };
    default:
      return {};
  }
}

/** Gentle moves trade places on a shuffle; strong ones (punch, tilt) stay as designed. */
const SWAPPABLE: Camera[] = ['push', 'drift', 'panLeft', 'panRight', 'pull', 'panUp'];
function cameraFor(c: Camera, seed: number | undefined, i: number): Camera {
  if (!seed || !SWAPPABLE.includes(c)) return c;
  return SWAPPABLE[(SWAPPABLE.indexOf(c) + seed + i * 7) % SWAPPABLE.length]!;
}

/** At least one round of the body. */
function d0(d: Design) {
  return Math.max(1, d.body.length);
}

interface ShotTiming {
  len: number;
  /** Song beats inside the shot, seconds from its start. */
  beats: number[];
}

/** Letters or words of a kinetic text: how many land one by one. */
export function textUnits(text: string, by: 'letter' | 'word'): string[] {
  const plain = text.replace(/\*/g, '');
  return by === 'word' ? plain.split(/\s+/).filter(Boolean) : [...plain].filter((c) => c.trim());
}

/** When each letter or word lands: on the beats if asked, else every `step` seconds. */
export function unitTimes(l: TextLayer, text: string, t: ShotTiming): number[] {
  const a = l.anim!;
  const n = textUnits(text, a.by).length;
  const start = (a.at ?? 0.04) * t.len;
  const step = a.step ?? (a.by === 'letter' ? 0.08 : 0.2);
  const beats = a.onBeats ? t.beats.filter((b) => b >= start - 0.02) : [];
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const prev = out.at(-1) ?? start - step;
    out.push(round(beats[i] ?? Math.max(start, prev + step)));
  }
  // Everything has landed well before the shot ends.
  const last = t.len * 0.8;
  if (out.length && out.at(-1)! > last) {
    const k = (last - start) / Math.max(0.001, out.at(-1)! - start);
    return out.map((x) => round(start + (x - start) * k));
  }
  return out;
}

function resolveLayer(
  l: LayerSpec,
  values: SlotValues,
  extras: ShotItem[],
  o: StoryOptions,
  ctx: ShotTiming,
): ShotLayer | null {
  if (l.kind === 'text') {
    if (!keepRole(l.role, o.text)) return null;
    let text = fillSlots(l.text, values);
    if (!text) return null;
    if (l.accent && l.accentWords && !text.includes('*')) {
      const w = text.split(' ');
      const k = Math.max(1, Math.floor(w.length / 2));
      text =
        l.accentWords === 'last'
          ? [...w.slice(0, w.length - k), `*${w.slice(w.length - k).join(' ')}*`].join(' ').trim()
          : [`*${w.slice(0, k).join(' ')}*`, ...w.slice(k)].join(' ').trim();
    }
    return {
      ...l,
      text,
      font: l.font === 'auto' ? o.font : l.font,
      ...(l.anim ? { times: unitTimes(l, text, ctx) } : {}),
    };
  }
  if (l.kind === 'photo') {
    const it = extras[l.slot];
    if (!it) return null;
    const { slot: _slot, ...rest } = l;
    void _slot;
    return { ...rest, item: it };
  }
  return l;
}
