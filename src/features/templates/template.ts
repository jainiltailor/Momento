/**
 * Templates you can share: your choices for the post, story and album as a
 * small file. Settings only: no photos, no names, no titles, no captions.
 * Files from others are untrusted, so only known settings with known values
 * are read.
 */
import type { FontId, LookMood } from '../../lib/render/recipe.ts';
import type { Answers, Question } from '../wizard/types.ts';
import type {
  CaptionStyle,
  Platform,
  StoryOptions,
  TemplateId,
  TitleStyle,
} from '../story/plan.ts';

export const TEMPLATE_KIND = 'momento-template';
export const TEMPLATE_VERSION = 1;

/** The story settings a template carries (never text or photos). */
export type StoryStyle = Partial<
  Pick<
    StoryOptions,
    | 'template'
    | 'titleStyle'
    | 'captionStyle'
    | 'sfx'
    | 'platform'
    | 'mood'
    | 'font'
    | 'speed'
    | 'live'
  >
>;

export interface MomentoTemplate {
  kind: typeof TEMPLATE_KIND;
  version: number;
  name: string;
  post?: Answers;
  album?: Answers;
  story?: { answers?: Answers; style?: StoryStyle };
}

const TEMPLATE_IDS: TemplateId[] = [
  'auto',
  'photodump',
  'wrapped',
  'slowmo',
  'hype',
  'minimal',
  'thenandnow',
  'velocity',
  'vlog',
];
const TITLE_STYLES: TitleStyle[] = ['pop', 'typewriter', 'slide', 'boxed', 'clean', 'neon', 'wave'];
const CAPTION_STYLES: CaptionStyle[] = ['pop', 'karaoke', 'boxed', 'clean', 'bold'];
const PLATFORMS: Platform[] = ['instagram', 'tiktok', 'shorts', 'whatsapp'];
const MOODS: LookMood[] = ['clean', 'vibrant', 'vintage', 'pastel', 'mono'];
const FONTS: FontId[] = ['sans', 'serif', 'script', 'bold', 'display', 'mono'];

/** Only answers to known questions, with one of that question's own values. */
export function cleanAnswers(questions: readonly Question[], raw: unknown): Answers | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Answers = {};
  for (const q of questions) {
    const v = (raw as Record<string, unknown>)[q.id];
    if (typeof v === 'string' && q.options.some((o) => o.value === v)) out[q.id] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

const pick = <T extends string>(list: readonly T[], v: unknown): T | undefined =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : undefined;

export function cleanStyle(raw: unknown): StoryStyle | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: StoryStyle = {};
  const t = pick(TEMPLATE_IDS, r.template);
  if (t) out.template = t;
  const ts = pick(TITLE_STYLES, r.titleStyle);
  if (ts) out.titleStyle = ts;
  const cs = pick(CAPTION_STYLES, r.captionStyle);
  if (cs) out.captionStyle = cs;
  const p = pick(PLATFORMS, r.platform);
  if (p) out.platform = p;
  const m = pick(MOODS, r.mood);
  if (m) out.mood = m;
  const f = pick(FONTS, r.font);
  if (f) out.font = f;
  if (typeof r.sfx === 'number' && r.sfx >= 0 && r.sfx <= 1) out.sfx = r.sfx;
  if (typeof r.speed === 'number' && r.speed >= 0.33 && r.speed <= 3) out.speed = r.speed;
  if (typeof r.live === 'boolean') out.live = r.live;
  return Object.keys(out).length ? out : undefined;
}

export interface TemplateQuestions {
  post: readonly Question[];
  album: readonly Question[];
  story: readonly Question[];
}

/** Read a template file's text; null when it isn't a Momento template. */
export function parseTemplate(text: string, qs: TemplateQuestions): MomentoTemplate | null {
  if (text.length > 100_000) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.kind !== TEMPLATE_KIND || typeof r.version !== 'number' || r.version > TEMPLATE_VERSION)
    return null;
  const name =
    typeof r.name === 'string'
      ? [...r.name]
          .filter((ch) => ch.charCodeAt(0) >= 32 && ch !== '<' && ch !== '>')
          .join('')
          .slice(0, 60)
      : '';
  const story =
    r.story && typeof r.story === 'object' ? (r.story as Record<string, unknown>) : null;
  const out: MomentoTemplate = {
    kind: TEMPLATE_KIND,
    version: TEMPLATE_VERSION,
    name: name || 'Template',
    post: cleanAnswers(qs.post, r.post),
    album: cleanAnswers(qs.album, r.album),
    story: story
      ? { answers: cleanAnswers(qs.story, story.answers), style: cleanStyle(story.style) }
      : undefined,
  };
  if (!out.post && !out.album && !out.story?.answers && !out.story?.style) return null;
  return out;
}

export function templateFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'momento'}.momento-template.json`;
}
