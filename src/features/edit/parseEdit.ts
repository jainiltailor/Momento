import type { FontId, Frame, LookMood, PhotoShape, TextPosition } from '../../lib/render/recipe.ts';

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
  | { type: 'art'; on: boolean }
  | { type: 'frame'; frame: Frame }
  | { type: 'photoFirst'; index: number }
  | { type: 'replacePhoto'; index: number }
  | { type: 'removePhoto'; index: number }
  | { type: 'pace'; factor: number }
  | { type: 'swapPhotos'; a: number; b: number }
  | { type: 'shape'; shape: PhotoShape }
  | { type: 'removePage' }
  | { type: 'movePage'; to: 'start' | 'end' }
  | { type: 'addText'; text: string }
  | { type: 'zoomPhoto'; index: number; factor: number };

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
  'swap photo 2 and 4',
  'make the photos round',
  'move slide 3 to the start',
  'delete page 4',
  'add text "Happy birthday!"',
  'zoom in on photo 1',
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

  // New text box: 'add text "Happy birthday"', 'add the words Happy birthday'.
  const add = s.match(
    /^\s*(?:add|put|write|place)\s+(?:a\s+)?(?:text|words?|caption|label|sticker text)\s*(?:box\s*)?(?:saying|that says|:)?\s*(.+)$/i,
  );
  if (add && unquote(add[1]!)) return out({ type: 'addText', text: unquote(add[1]!) });

  // Whole pages and slides: "delete page 4", "move slide 3 to the start".
  if (
    page !== undefined &&
    /^\s*(?:remove|delete|drop|get rid of|lose)\s*(?:it|this)?\s*$/i.test(s)
  )
    return out({ type: 'removePage' });
  if (page !== undefined) {
    const mv = s.match(
      /^\s*(?:move|put|make)\s*(?:it|this)?\s*(?:to\s+)?(?:the\s+)?(start|beginning|front|first|end|last|back)\b/i,
    );
    if (mv) return out({ type: 'movePage', to: /end|last|back/i.test(mv[1]!) ? 'end' : 'start' });
  }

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
  const swap = lower.match(
    /\b(?:swap|switch|exchange|trade)\s+(?:the\s+)?(?:photos?|pictures?|pics?|images?)\s+(\d+|\w+)\s+(?:and|with|&)\s+(?:photo\s+|picture\s+)?(\d+|\w+)/,
  );
  if (swap && num(swap[1]) !== null && num(swap[2]) !== null)
    return out({ type: 'swapPhotos', a: num(swap[1])!, b: num(swap[2])! });
  const zoom = lower.match(
    new RegExp(
      `\\b(zoom (?:in|out)|closer|crop (?:in|tighter))\\b.*?${photo}|${photo}.*?\\b(zoom (?:in|out)|closer)\\b`,
    ),
  );
  if (zoom) {
    const index = num(zoom[2] ?? zoom[3]);
    if (index !== null)
      return out({ type: 'zoomPhoto', index, factor: /zoom out/.test(lower) ? 0.8 : 1.3 });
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
  else if (/\b(tall|condensed|display|poster|headline) (font|text|letters|title)\b/.test(lower))
    ops.push({ type: 'font', font: 'display' });
  else if (/\b(typewriter|courier)\b|\bmono(space)? (font|text|letters)\b/.test(lower))
    ops.push({ type: 'font', font: 'mono' });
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

  // Page art: patterns, washes, tape and doodles.
  if (
    /\b(plain|clean|no|remove( the)?|without)\b.*\b(pattern|patterns|decoration|decorations|doodles|art|background art)\b/.test(
      lower,
    ) ||
    /\bplain (background|page|pages)\b/.test(lower)
  )
    ops.push({ type: 'art', on: false });
  else if (
    /\b(add|more|bring back|with)\b.*\b(pattern|patterns|decoration|decorations|doodles|page art)\b/.test(
      lower,
    )
  )
    ops.push({ type: 'art', on: true });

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

  if (/\b(round|circles?|circular)\b/.test(lower) && !/\bcorners?\b/.test(lower))
    ops.push({ type: 'shape', shape: 'circle' });
  else if (/\b(rounded|round(ed)? corners|soft corners)\b/.test(lower))
    ops.push({ type: 'shape', shape: 'rounded' });
  else if (/\barch(es|ed)?\b/.test(lower)) ops.push({ type: 'shape', shape: 'arch' });
  else if (/\b(ovals?)\b/.test(lower)) ops.push({ type: 'shape', shape: 'oval' });
  else if (
    /\b(square|rectangles?|sharp corners|straight edges)\b/.test(lower) &&
    /photo|picture|image|shape|corner|edge/.test(lower)
  )
    ops.push({ type: 'shape', shape: 'rect' });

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
  const normalised = text
    .replace(/\bblack\s*(?:and|&)\s*white\b/gi, 'monochrome')
    // "swap photo 2 and 4" is one request, not two.
    .replace(
      /\b(swap|switch|exchange|trade)(\s+(?:the\s+)?(?:photos?|pictures?|pics?|images?)\s+\w+)\s+and\s+/gi,
      '$1$2 & ',
    );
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
    // New text is kept whole: 'add text "Sun and sand"'.
    const adding = /^\s*(?:add|put|write|place)\s+(?:a\s+)?(?:text|words?|caption|label)\b/i.test(
      sentence,
    );
    const clauses = adding
      ? [sentence]
      : direct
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
