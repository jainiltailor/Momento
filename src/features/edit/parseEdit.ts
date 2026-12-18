import type { FontId, Frame, LookMood, TextPosition } from '../../lib/render/recipe.ts';

/**
 * Turns a change request in the user's own words into edit operations, using
 * rules for the common requests. Anything not understood is returned so the
 * UI can say so and suggest a wording.
 */

export type EditOp =
  | { type: 'title'; value: string }
  | { type: 'subtitle'; value: string }
  | { type: 'removeText' }
  | { type: 'textSize'; factor: number }
  | { type: 'font'; font: FontId }
  | { type: 'textPosition'; position: TextPosition }
  | { type: 'textAlign'; align: 'left' | 'center' }
  | { type: 'textColor'; color: string }
  | { type: 'brightness'; delta: number }
  | { type: 'warmth'; delta: number }
  | { type: 'strength'; delta: number }
  | { type: 'mood'; mood: LookMood }
  | { type: 'background'; color: string }
  | { type: 'frame'; frame: Frame }
  | { type: 'photoFirst'; index: number }
  | { type: 'replacePhoto'; index: number }
  | { type: 'removePhoto'; index: number }
  | { type: 'pace'; factor: number };

/** An op, optionally limited to one page or slide (1-based). */
export type TargetedOp = EditOp & { page?: number };

export interface ParsedEdit {
  ops: TargetedOp[];
  unknown: string[];
}

export const EDIT_EXAMPLES = [
  'change the title to Goa 2026',
  'subtitle: July with the gang',
  'bigger text',
  'handwritten font',
  'move the text to the top',
  'warmer and a bit brighter',
  'black and white',
  'use photo 3 first',
  'replace photo 2',
  'cream background',
  'faster cuts',
  'on page 2 change the title to Day two',
];

const COLORS: Record<string, string> = {
  white: '#ffffff',
  cream: '#f6efe2',
  ivory: '#f8f4ea',
  beige: '#ece2cf',
  black: '#141217',
  dark: '#1d1a24',
  grey: '#8c8a93',
  gray: '#8c8a93',
  pink: '#f6c9d4',
  'pastel pink': '#f8d7df',
  blue: '#1f4e8c',
  'pastel blue': '#d6e4f5',
  navy: '#1c2a48',
  green: '#2f6b4f',
  'pastel green': '#d9eedf',
  red: '#c0392b',
  gold: '#c9a14a',
  yellow: '#f4d35e',
  purple: '#5b3b8c',
  lavender: '#e4dcf3',
  orange: '#e67e22',
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  last: -1,
};

function num(s: string | undefined): number | null {
  if (!s) return null;
  const n = Number(s);
  if (Number.isInteger(n)) return n;
  return NUMBER_WORDS[s.toLowerCase()] ?? null;
}

const unquote = (s: string) =>
  s
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’.]+$/g, '')
    .trim();

function colorIn(s: string): string | null {
  const hex = s.match(/#[0-9a-f]{6}\b/i);
  if (hex) return hex[0];
  const names = Object.keys(COLORS).sort((a, b) => b.length - a.length);
  const name = names.find((n) => new RegExp(`\\b${n}\\b`, 'i').test(s));
  return name ? COLORS[name]! : null;
}

function parseClause(raw: string): TargetedOp[] | null {
  let s = raw.trim();
  if (!s) return [];
  let page: number | undefined;
  const target = s.match(/\b(?:on|for|in)?\s*(?:the\s+)?(?:page|slide)\s+(\d+|\w+)\b,?/i);
  if (target && num(target[1]) !== null) {
    page = num(target[1])!;
    s = s.replace(target[0], ' ').trim();
  }
  const out = (...ops: EditOp[]): TargetedOp[] => ops.map((op) => (page ? { ...op, page } : op));
  let lower = s.toLowerCase();

  // Text content. Keep the user's casing for the new text.
  const sub = s.match(
    /\b(?:sub-?title|caption|second line|date line)\b\s*(?:to|as|=|:|should be|says?)\s*(.+)$/i,
  );
  if (sub) return out({ type: 'subtitle', value: unquote(sub[1]!) });
  const title = s.match(
    /\b(?:title|heading|text|name|words?)\b\s*(?:to|as|=|:|should be|says?|into)\s*(.+)$/i,
  );
  if (title) return out({ type: 'title', value: unquote(title[1]!) });
  const rename = s.match(/^(?:rename|retitle|call it)\s+(?:it\s+)?(?:to\s+)?(.+)$/i);
  if (rename) return out({ type: 'title', value: unquote(rename[1]!) });

  if (/\b(remove|delete|hide|no|without|drop)\b.*\b(text|title|words|caption)\b/.test(lower)) {
    return out({ type: 'removeText' });
  }

  // Photos.
  // "photo 3" or "the third photo"
  lower = lower.replace(
    /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\s+(photo|picture|pic|image|slide)\b/g,
    '$2 $1',
  );
  const photo = '(?:photo|picture|pic|image|slide)\\s+(?:no\\.?\\s*)?(\\d+|\\w+)';
  const first = lower.match(
    new RegExp(
      `\\b(?:use|put|make|start with|show)\\s+(?:the\\s+)?${photo}(?:\\s+(?:first|as the first|at the start|as cover))?`,
    ),
  );
  if (first && /first|start|cover/.test(lower) && num(first[1]) !== null) {
    return out({ type: 'photoFirst', index: num(first[1])! });
  }
  const replace = lower.match(
    new RegExp(`\\b(?:replace|swap|change|different)\\s+(?:the\\s+)?${photo}`),
  );
  if (replace && num(replace[1]) !== null)
    return out({ type: 'replacePhoto', index: num(replace[1])! });
  const remove = lower.match(
    new RegExp(`\\b(?:remove|delete|drop|take out)\\s+(?:the\\s+)?${photo}`),
  );
  if (remove && num(remove[1]) !== null)
    return out({ type: 'removePhoto', index: num(remove[1])! });

  const ops: EditOp[] = [];
  if (/\b(faster|quicker|more cuts|speed (it )?up|snappier|more energy)\b/.test(lower))
    ops.push({ type: 'pace', factor: 1.35 });
  if (/\b(slower|fewer cuts|less cuts|calmer|slow (it )?down|more relaxed)\b/.test(lower))
    ops.push({ type: 'pace', factor: 0.75 });
  const textish = /\b(text|font|title|words|letters|heading|caption)\b/.test(lower);

  // Text size and font.
  if (
    /\b(bigger|larger|increase|enlarge|more prominent)\b/.test(lower) &&
    (textish || !/photo|image/.test(lower))
  ) {
    ops.push({ type: 'textSize', factor: /\bmuch|a lot|way\b/.test(lower) ? 1.45 : 1.2 });
  } else if (
    /\b(smaller|reduce|decrease|tiny|subtle text|less prominent)\b/.test(lower) &&
    (textish || !/photo|image/.test(lower))
  ) {
    ops.push({ type: 'textSize', factor: /\bmuch|a lot|way\b/.test(lower) ? 0.7 : 0.83 });
  }
  if (/\b(handwrit\w*|script|cursive|calligraph\w*|signature)\b/.test(lower))
    ops.push({ type: 'font', font: 'script' });
  else if (/\b(serif|classic font|elegant|old.?style|traditional font)\b/.test(lower))
    ops.push({ type: 'font', font: 'serif' });
  else if (/\b(bold|heavy|thick|strong font)\b/.test(lower))
    ops.push({ type: 'font', font: 'bold' });
  else if (/\b(sans|modern font|simple font|clean font|plain font|minimal font)\b/.test(lower))
    ops.push({ type: 'font', font: 'sans' });

  if (textish || /\bmove\b/.test(lower)) {
    if (/\b(top|upper|above|header)\b/.test(lower))
      ops.push({ type: 'textPosition', position: 'top' });
    else if (/\b(bottom|lower|below|footer)\b/.test(lower))
      ops.push({ type: 'textPosition', position: 'bottom' });
    else if (/\b(middle|centre|center)\b/.test(lower) && !/\balign/.test(lower))
      ops.push({ type: 'textPosition', position: 'center' });
  }
  if (/\b(left)\b/.test(lower) && textish) ops.push({ type: 'textAlign', align: 'left' });
  if (/\b(centred|centered|align\w* (to )?(the )?cent(er|re))\b/.test(lower))
    ops.push({ type: 'textAlign', align: 'center' });

  const colour = colorIn(lower);
  if (colour && /\b(background|page|paper|backdrop)\b/.test(lower))
    ops.push({ type: 'background', color: colour });
  else if (colour && textish) ops.push({ type: 'textColor', color: colour });

  // Look.
  if (
    /\b(black and white|black & white|b&w|b\/w|monochrome|mono|grayscale|greyscale)\b/.test(lower)
  )
    ops.push({ type: 'mood', mood: 'mono' });
  else if (/\b(vintage|retro|film look|old look|nostalgic)\b/.test(lower))
    ops.push({ type: 'mood', mood: 'vintage' });
  else if (/\b(pastel|soft look|dreamy)\b/.test(lower)) ops.push({ type: 'mood', mood: 'pastel' });
  else if (/\b(vibrant|colou?rful|punchy|pop)\b/.test(lower))
    ops.push({ type: 'mood', mood: 'vibrant' });
  else if (/\b(clean look|natural look|no filter|original colou?rs?)\b/.test(lower))
    ops.push({ type: 'mood', mood: 'clean' });

  const amount = /\b(a (little|bit)|slightly|little)\b/.test(lower)
    ? 0.05
    : /\b(much|a lot|way|very)\b/.test(lower)
      ? 0.15
      : 0.09;
  if (/\b(brighter|lighter|more light|brighten)\b/.test(lower))
    ops.push({ type: 'brightness', delta: amount });
  if (/\b(darker|moodier|less bright|darken)\b/.test(lower))
    ops.push({ type: 'brightness', delta: -amount });
  if (/\b(warmer|warm|golden|sunnier)\b/.test(lower)) ops.push({ type: 'warmth', delta: amount });
  if (/\b(cooler|cool|colder|bluer)\b/.test(lower) && !/\bcool font\b/.test(lower))
    ops.push({ type: 'warmth', delta: -amount });
  if (/\b(stronger filter|more filter|more saturat\w*|more colou?r)\b/.test(lower))
    ops.push({ type: 'strength', delta: 0.3 });
  if (
    /\b(weaker filter|less filter|less saturat\w*|less colou?r|subtler|more natural)\b/.test(lower)
  )
    ops.push({ type: 'strength', delta: -0.3 });

  if (/\bpolaroid\b/.test(lower)) ops.push({ type: 'frame', frame: 'polaroid' });
  else if (/\b(no border|no frame|remove (the )?(border|frame)|full.?bleed)\b/.test(lower))
    ops.push({ type: 'frame', frame: 'none' });
  else if (/\b(border|frame|white edge)\b/.test(lower))
    ops.push({ type: 'frame', frame: 'border' });

  return ops.length ? out(...ops) : null;
}

/**
 * A sentence that sets text ("title to Priya and Arjun, bold font") may go on
 * with more requests. Split off trailing parts only when they read as requests
 * themselves, so names joined by "and" stay in the title.
 */
function splitAfterText(sentence: string): string[] {
  const seps = [...sentence.matchAll(/,\s*|\s+(?:and|also|then|plus)\s+/gi)];
  for (const sep of seps) {
    const head = sentence.slice(0, sep.index);
    const tail = sentence.slice(sep.index! + sep[0].length);
    if (!/\b(to|as|=|:|says?|should be)\b/i.test(head)) continue;
    const parts = tail.split(/,|\band\b|\balso\b|\bthen\b|\bplus\b/i).filter((p) => p.trim());
    const allRequests = parts.every((p) => (parseClause(p)?.length ?? 0) > 0);
    if (parts.length && allRequests) return [head, ...parts];
  }
  return [sentence];
}

export function parseEdit(text: string): ParsedEdit {
  // Split on sentence ends, semicolons and "and"/"also"/"then", but not inside
  // the new text of a title ("title to Priya and Arjun").
  const ops: TargetedOp[] = [];
  const unknown: string[] = [];
  const normalised = text.replace(/\bblack\s*(?:and|&)\s*white\b/gi, 'monochrome');
  const sentences = normalised.split(/[\n;]+|(?<=[.!?])\s+/);
  for (const raw of sentences) {
    if (!raw.trim()) continue;
    // "On page 3 ..." applies to every request in the sentence.
    let sentence = raw;
    let page: number | undefined;
    const target = raw.match(/^\s*(?:on|for|in)?\s*(?:the\s+)?(?:page|slide)\s+(\d+|\w+)\b,?/i);
    if (target && num(target[1]) !== null) {
      page = num(target[1])!;
      sentence = raw.slice(target[0].length);
    }
    const direct =
      /\b(title|heading|subtitle|caption|text|rename|call it)\b.*\b(to|as|=|:|says?|should be)\b/i.test(
        sentence,
      );
    const clauses = direct
      ? splitAfterText(sentence)
      : sentence.split(/,|\band\b|\balso\b|\bthen\b|\bplus\b/i);
    for (const clause of clauses) {
      if (!clause.trim()) continue;
      const parsed = parseClause(clause);
      if (parsed === null) unknown.push(clause.trim());
      else
        ops.push(
          ...parsed.map((op) =>
            page !== undefined && op.page === undefined ? { ...op, page } : op,
          ),
        );
    }
  }
  return { ops, unknown };
}
