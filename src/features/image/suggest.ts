/**
 * Which story image templates to offer: the photo count decides what fits,
 * then the occasion and a spread of families decide the order. The first
 * three are the smart picks; the rest fill the carousel.
 */
import type { Occasion } from '../context/context.ts';
import { TEMPLATES, type ImageFamily, type ImageTemplate } from './templates.ts';

export type StyleChoice = 'auto' | 'grid' | 'dump' | 'frames' | 'single' | 'text';

const STYLE_FAMILIES: Record<Exclude<StyleChoice, 'auto'>, ImageFamily[]> = {
  grid: ['grid', 'versus'],
  dump: ['dump', 'scrapbook', 'set'],
  frames: ['frames', 'film', 'scrapbook', 'cutout'],
  single: ['single', 'editorial'],
  text: ['text', 'occasion', 'editorial'],
};

/** How many photos to use when the user lets us choose: a story reads best with a few. */
export function suggestedCount(available: number, occasion: Occasion): number {
  if (available <= 0) return 0;
  if (available <= 2) return available;
  if (available <= 4) return available;
  // Lots of photos: a trip or a night out suits a dump; otherwise a tidy grid of six.
  const dumpy = ['trip', 'friends', 'party', 'festival', 'general'].includes(occasion);
  return Math.min(available, dumpy ? 9 : 6);
}

export interface Pick {
  template: ImageTemplate;
  /** Photos it will use. */
  count: number;
  why: string;
}

function why(t: ImageTemplate, count: number, occasion: Occasion): string {
  if (t.occasions?.includes(occasion) && occasion !== 'general')
    return `${t.description}. Suits a ${occasion}.`;
  return `${t.description}. ${count === 1 ? '1 photo' : `${count} photos`}.`;
}

/**
 * Templates ranked for this many photos. With `exact`, only templates that
 * take exactly that many (the user picked them); otherwise each template
 * takes as many as it can, up to `count`.
 */
export function rankImages(
  count: number,
  occasion: Occasion,
  opts: { exact?: boolean; style?: StyleChoice; limit?: number } = {},
): Pick[] {
  const { exact = false, style = 'auto', limit = 12 } = opts;
  if (count <= 0) return [];
  const families = style === 'auto' ? null : STYLE_FAMILIES[style];
  const scored = TEMPLATES.flatMap((t) => {
    if (t.min > count) return [];
    if (exact && t.max < count) return [];
    const uses = Math.min(t.max, count);
    let score = 50;
    // Using most of what was asked for matters most.
    score -= (count - uses) * (count > 4 ? 6 : 20);
    if (t.occasions?.includes(occasion)) score += 12;
    // "Happy birthday" on a trip would be odd: occasion templates only for their own occasions.
    if (t.family === 'occasion' && !t.occasions?.includes(occasion) && style !== 'text') return [];
    if (families) score += families.includes(t.family) ? 30 : -25;
    // Sets and highlight covers come after the single stories.
    if (t.family === 'set') score -= 10;
    if (t.family === 'cover') score -= 45;
    return [{ template: t, count: uses, score, why: why(t, uses, occasion) }];
  });
  scored.sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  // Spread: no two of the same family in the first three.
  const out: typeof scored = [];
  const seen = new Set<ImageFamily>();
  for (const s of scored) {
    if (out.length < 3 && seen.has(s.template.family)) continue;
    out.push(s);
    seen.add(s.template.family);
  }
  for (const s of scored) if (!out.includes(s)) out.push(s);
  // Highlight covers always get the last place, so they can be found.
  const cover = out.find((s) => s.template.family === 'cover');
  const head = out.filter((s) => s !== cover).slice(0, cover ? limit - 1 : limit);
  return [...head, ...(cover ? [cover] : [])].map(({ template, count: c, why: w }) => ({
    template,
    count: c,
    why: w,
  }));
}
