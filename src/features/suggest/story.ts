/**
 * The three story options for these photos, videos and song. Each is a reel
 * format (or one of the three automatic styles) with a reason. Pure.
 */
import type { StoryVariant, TemplateId } from '../story/plan.ts';
import { topThree, type MediaProfile, type Pick } from './profile.ts';
import { DESIGNS } from '../story/design/library.ts';

export interface StoryChoice {
  template: TemplateId;
  /** The take: which cutting style the format uses. */
  variant: StoryVariant;
  /** A hand-made design (story/design/library.ts), when one fits best. */
  design?: string;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function scoreStories(p: MediaProfile): Array<{ value: StoryChoice; score: number; why: string }> {
  const m = p.music;
  const fast = m?.pace === 'fast' || (m?.bpm ?? 0) >= 118;
  const slow = m?.pace === 'slow' || (!!m && m.bpm < 92);
  const song = m ? (fast ? 'a fast song' : slow ? 'a slow song' : 'your song') : 'no song';
  const total = p.photos + p.videos;
  const c: Array<{ value: StoryChoice; score: number; why: string }> = [];
  const add = (template: TemplateId, variant: StoryVariant, score: number, why: string) =>
    c.push({ value: { template, variant }, score, why });

  // The three automatic styles are always possible, scored by the song.
  add(
    'auto',
    'beat',
    40 + (fast ? 20 : 0) - (slow ? 15 : 0),
    m ? `Cuts on every beat of ${song}` : 'Quick, even cuts',
  );
  add(
    'auto',
    'cinematic',
    38 + (slow ? 22 : 0) - (fast ? 10 : 0),
    m ? `Long, smooth shots for ${song}` : 'Long, smooth shots',
  );
  add(
    'auto',
    'montage',
    36 + (m && m.hits > 0 ? 12 : 0),
    m && m.hits > 0
      ? 'Follows the song: calm verses, a fast chorus'
      : 'A mix of single shots and splits',
  );

  if (p.videos >= 3 && fast)
    add(
      'velocity',
      'beat',
      70 + p.videos * 2,
      `${plural(p.videos, 'clip')} and ${song}: rush in, land slow`,
    );
  else if (p.videos >= 2 && (m?.hits ?? 0) > 0)
    add('velocity', 'beat', 48, `${plural(p.videos, 'clip')} with a drop to hit`);

  if (p.videos >= 2 && (slow || ['wedding', 'baby', 'anniversary'].includes(p.occasion)))
    add(
      'slowmo',
      'cinematic',
      66 + p.videos,
      `${plural(p.videos, 'clip')} slowed down for the big moments`,
    );

  if (p.videos >= 3 && p.days <= 2 && p.spanHours >= 3)
    add(
      'vlog',
      'cinematic',
      58 + (p.speech ? 15 : 0) + p.videos,
      p.speech
        ? 'Your clips have people talking: a day in the life'
        : 'Clips through the day, with the time of day',
    );

  if (fast && (['party', 'festival', 'birthday'].includes(p.occasion) || (m?.energy ?? 0) > 0.6))
    add(
      'hype',
      'beat',
      62 + (m && m.hits > 1 ? 8 : 0),
      `A loud, fast song: glitches and big words`,
    );

  if (p.photos >= 8 && p.days <= 3)
    add(
      'photodump',
      'montage',
      50 + Math.min(20, p.photos) + (p.groups > 0.3 ? 8 : 0),
      `${plural(p.photos, 'photo')}: quick cuts and polaroids`,
    );

  if (p.days >= 3 && total >= 10)
    add(
      'wrapped',
      'montage',
      55 + Math.min(20, p.days * 2),
      `${p.days} days: one chapter per day, with totals`,
    );

  if (p.years >= 1.5 && total >= 6)
    add('thenandnow', 'cinematic', 80, `${Math.floor(p.years)} years apart: then, a wipe to now`);

  if (
    total <= 8 &&
    (p.landscapes > 0.5 || ['mountains', 'nature', 'sunset', 'water'].includes(p.topTheme ?? ''))
  )
    add('minimal', 'cinematic', 54, 'A few big views: one photo per phrase');

  // Hand-made designs compete with the formats on how well they fit.
  for (const d of DESIGNS) {
    if (total < d.minItems) continue;
    const f = d.fit(p);
    if (!f) continue;
    const twin = d.twin ? c.findIndex((x) => x.value.template === d.twin && !x.value.design) : -1;
    const score = f.score + 4;
    // A design and the format it is a take on are one idea: keep the better.
    if (twin >= 0) {
      if (c[twin]!.score >= score) continue;
      c.splice(twin, 1);
    }
    c.push({ value: { template: 'auto', variant: 'montage', design: d.id }, score, why: f.why });
  }
  return c;
}

/** The three options that fit these photos and song best. */
export function suggestStories(p: MediaProfile): Pick<StoryChoice>[] {
  return topThree(scoreStories(p));
}

/** Every option that fits, best first: the three best, then more to swipe through. */
export function rankStories(p: MediaProfile, n = 12): Pick<StoryChoice>[] {
  const seen = new Set<string>();
  return [...scoreStories(p)]
    .sort((a, b) => b.score - a.score)
    .filter((x) => {
      const k = key(x.value);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, n)
    .map(({ value, why }) => ({ value, why }));
}

const key = (v: StoryChoice) => (v.design ? `d:${v.design}` : `${v.template}:${v.variant}`);
