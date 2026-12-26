/**
 * Hand edits made on the timeline, kept as a list of steps and replayed on
 * top of the automatic plan. Each step refers to shots as they were when the
 * step was made, so replaying them in order gives the same result. Pure.
 */
import { TRANSITION_TIME, type Shot, type StoryPlan, type Transition } from './plan.ts';

export type TimelineOp =
  /** Move the cut at the start of shot `index` (1 or more) to `time`. */
  | { type: 'cut'; index: number; time: number }
  /** Move a shot's content to another place; the cut times stay. */
  | { type: 'move'; from: number; to: number }
  /** Swap the content of two shots. */
  | { type: 'swap'; a: number; b: number }
  /** Take a shot out; the shot before it (or after, for the first) fills its time. */
  | { type: 'remove'; index: number }
  /** How shot `index` comes in, and for how long (seconds). */
  | { type: 'transition'; index: number; transition: Transition; time?: number };

/** Shortest shot the timeline allows, seconds. */
export const MIN_SHOT = 0.35;
/** Transitions the timeline offers (the page turn is for the album flipbook). */
export const TIMELINE_TRANSITIONS: Transition[] = [
  'cut',
  'fade',
  'flash',
  'zoom',
  'slide',
  'whip',
  'zoomblur',
  'glitch',
  'shutter',
  'lightleak',
  'dip',
  'wipe',
  'whipUp',
  'whipDown',
  'stretch',
  'ripple',
  'blink',
  'snap',
  'burn',
  'rgbsplit',
  'shape',
];
export const TRANSITION_LABEL: Record<Transition, string> = {
  cut: 'Cut',
  fade: 'Fade',
  flash: 'Flash',
  zoom: 'Zoom',
  slide: 'Slide',
  whip: 'Whip pan',
  zoomblur: 'Zoom blur',
  glitch: 'Glitch',
  shutter: 'Shutter',
  lightleak: 'Light leak',
  dip: 'Dip to black',
  wipe: 'Wipe',
  pageturn: 'Page turn',
  whipUp: 'Whip up',
  whipDown: 'Whip down',
  stretch: 'Stretch',
  ripple: 'Flash ripple',
  blink: 'Blink',
  snap: 'Snap zoom',
  burn: 'Film burn',
  rgbsplit: 'RGB split',
  shape: 'Shape reveal',
};

const round = (v: number) => Math.round(v * 1000) / 1000;

/** What a shot shows; moving a shot moves these. Timing, transition and beat effects stay put. */
const CONTENT = [
  'items',
  'layout',
  'motion',
  'fit',
  'card',
  'word',
  'label',
  'caption',
  'ramp',
] as const;
type Content = Pick<Shot, (typeof CONTENT)[number]>;

function contentOf(s: Shot): Content {
  const c: Partial<Content> = {};
  for (const k of CONTENT) if (s[k] !== undefined) (c as Record<string, unknown>)[k] = s[k];
  return c as Content;
}

function withContent(slot: Shot, c: Content): Shot {
  const next = { ...slot } as Record<string, unknown>;
  for (const k of CONTENT) delete next[k];
  return { ...(next as unknown as Shot), ...c };
}

/** The beat nearest to `t`, if one is within `within` seconds; else `t`. */
export function snapTime(t: number, beats: readonly number[] | undefined, within = 0.35): number {
  if (!beats?.length) return round(t);
  let best = t;
  let gap = within;
  for (const b of beats) {
    const d = Math.abs(b - t);
    if (d < gap) {
      gap = d;
      best = b;
    }
  }
  return round(best);
}

/** The time a transition takes in this shot: its own, or the default, never most of the shot. */
export function transitionTime(shot: Shot): number {
  const want = shot.transitionTime ?? TRANSITION_TIME[shot.transition];
  return Math.min(want, (shot.end - shot.start) * 0.7);
}

/** Beat pulses inside a re-timed shot. */
function pulsesFor(shot: Shot, beats: readonly number[] | undefined): number[] | undefined {
  if (!shot.pulses || !beats) return shot.pulses;
  const list = beats
    .filter((b) => b > shot.start + 0.12 && b < shot.end - 0.05)
    .map((b) => round(b - shot.start));
  return list;
}

function retime(shot: Shot, start: number, end: number, beats?: readonly number[]): Shot {
  const s = { ...shot, start: round(start), end: round(end) };
  const pulses = pulsesFor(s, beats);
  if (pulses) s.pulses = pulses;
  return s;
}

function applyOne(shots: Shot[], op: TimelineOp, beats?: readonly number[]): Shot[] | null {
  const n = shots.length;
  const valid = (i: number) => Number.isInteger(i) && i >= 0 && i < n;
  switch (op.type) {
    case 'cut': {
      if (!valid(op.index) || op.index === 0) return null;
      const prev = shots[op.index - 1]!;
      const cur = shots[op.index]!;
      const lo = prev.start + MIN_SHOT;
      const hi = cur.end - MIN_SHOT;
      if (hi <= lo) return null;
      const t = Math.min(hi, Math.max(lo, op.time));
      const next = [...shots];
      next[op.index - 1] = retime(prev, prev.start, t, beats);
      next[op.index] = retime(cur, t, cur.end, beats);
      return next;
    }
    case 'move': {
      if (!valid(op.from) || !valid(op.to) || op.from === op.to) return null;
      const contents = shots.map(contentOf);
      const [moved] = contents.splice(op.from, 1);
      contents.splice(op.to, 0, moved!);
      return shots.map((s, i) => withContent(s, contents[i]!));
    }
    case 'swap': {
      if (!valid(op.a) || !valid(op.b) || op.a === op.b) return null;
      const next = [...shots];
      next[op.a] = withContent(shots[op.a]!, contentOf(shots[op.b]!));
      next[op.b] = withContent(shots[op.b]!, contentOf(shots[op.a]!));
      return next;
    }
    case 'remove': {
      if (!valid(op.index) || n <= 2) return null;
      const gone = shots[op.index]!;
      const next = shots.filter((_, i) => i !== op.index);
      if (op.index > 0) {
        const p = op.index - 1;
        next[p] = retime(next[p]!, next[p]!.start, gone.end, beats);
      } else {
        // The new first shot starts at 0 and comes in the way the old one did.
        next[0] = { ...retime(next[0]!, 0, next[0]!.end, beats), transition: gone.transition };
        delete next[0].transitionTime;
      }
      return next;
    }
    case 'transition': {
      if (!valid(op.index)) return null;
      const next = [...shots];
      const s: Shot = { ...shots[op.index]!, transition: op.transition };
      if (op.time !== undefined && op.transition !== 'cut')
        s.transitionTime = round(Math.min(1.5, Math.max(0.1, op.time)));
      else delete s.transitionTime;
      next[op.index] = s;
      return next;
    }
  }
}

export interface TimelineResult {
  plan: StoryPlan;
  /** Steps that no longer fit the plan (e.g. after the photos changed). */
  skipped: number;
}

/**
 * Replay timeline steps on a plan. `durations` (seconds, by video id) keeps
 * longer shots from running past the end of their video.
 */
export function applyTimeline(
  plan: StoryPlan,
  ops: readonly TimelineOp[] | undefined,
  durations: Readonly<Record<string, number>> = {},
): TimelineResult {
  if (!ops?.length || plan.shots.length === 0) return { plan, skipped: 0 };
  const beats = plan.music?.beats;
  let shots = plan.shots;
  let skipped = 0;
  for (const op of ops) {
    const next = applyOne(shots, op, beats);
    if (next) shots = next;
    else skipped++;
  }
  // A video that now runs longer starts earlier, so it doesn't freeze at its end.
  shots = shots.map((s) => {
    const len = s.end - s.start;
    let changed = false;
    const items = s.items.map((it) => {
      const d = durations[it.id];
      if (it.kind !== 'video' || !d || s.ramp) return it;
      if (it.srcIn + len <= d) return it;
      changed = true;
      return { ...it, srcIn: round(Math.max(0, d - len - 0.05)) };
    });
    return changed ? { ...s, items } : s;
  });
  let title = plan.title;
  if (title && shots[0]) {
    const end = round(Math.min(plan.duration, Math.max(2.5, shots[0].end)));
    if (end !== title.end) {
      title = { ...title, end };
      if (title.beats && beats) title.beats = beats.filter((b) => b < end);
    }
  }
  return { plan: { ...plan, shots, ...(title ? { title } : {}) }, skipped };
}

/** Shot boundaries for drawing: [start of shot 0, start of shot 1, ..., end]. */
export function cutList(plan: StoryPlan): number[] {
  return plan.shots.length ? [...plan.shots.map((s) => s.start), plan.duration] : [];
}

/** Which shot is on screen at `t`. */
export function shotIndexAt(plan: StoryPlan, t: number): number {
  const i = plan.shots.findIndex((s) => t >= s.start && t < s.end);
  return i === -1 ? Math.max(0, plan.shots.length - 1) : i;
}
