/**
 * Reads the optional "What's this for?" text with simple keyword rules, so
 * titles, captions and wizard defaults fit the occasion. Runs on the device;
 * nothing is sent anywhere.
 */

export type Occasion =
  | 'birthday'
  | 'wedding'
  | 'anniversary'
  | 'graduation'
  | 'trip'
  | 'festival'
  | 'baby'
  | 'party'
  | 'family'
  | 'friends'
  | 'general';

export type Mood = 'clean' | 'vibrant' | 'vintage' | 'pastel';
export type AlbumStyle = 'classic' | 'collage' | 'magazine';
export type Vibe = 'energetic' | 'cinematic' | 'emotional';
export type ThemeColor =
  'white' | 'cream' | 'dark' | 'pastel' | 'kraft' | 'blush' | 'sage' | 'navy';

export interface ContextHints {
  occasion: Occasion;
  /** A short title for covers and posts, e.g. "Riya's 21st". Empty if none fits. */
  title: string;
  /** Place and/or year, e.g. "Goa · 2026". */
  subtitle: string;
  place: string | null;
  year: string | null;
  names: string[];
  mood: Mood;
  albumStyle: AlbumStyle;
  vibe: Vibe;
  theme: ThemeColor;
}

const RULES: Array<{ occasion: Occasion; words: RegExp }> = [
  {
    occasion: 'wedding',
    words:
      /\b(wedding|marriage|shaadi|engagement|sangeet|mehendi|mehndi|haldi|reception|bride|groom)\b/i,
  },
  { occasion: 'anniversary', words: /\banniversary\b/i },
  { occasion: 'birthday', words: /\b(birthday|bday|b-day|turns?\s+\d+|\d+(st|nd|rd|th)\b)/i },
  {
    occasion: 'graduation',
    words: /\b(graduat\w*|convocation|class of|farewell|uni(versity)?|college|school)\b/i,
  },
  { occasion: 'baby', words: /\b(baby|newborn|naming ceremony|baby shower|first steps)\b/i },
  {
    occasion: 'festival',
    words:
      /\b(diwali|holi|navratri|garba|eid|christmas|xmas|new year|uttarayan|ganesh|durga puja|onam|pongal|festival|raksha bandhan|rakhi)\b/i,
  },
  {
    occasion: 'trip',
    words:
      /\b(trip|holiday|vacation|travel|tour|road ?trip|journey|visit(ing)?|weekend in|days in|getaway|trek|hike)\b/i,
  },
  { occasion: 'party', words: /\b(party|celebration|night out|reunion|get-?together|concert)\b/i },
  { occasion: 'family', words: /\b(family|mum|mom|dad|parents|grand(ma|pa|parents)|cousins?)\b/i },
  { occasion: 'friends', words: /\b(friends?|squad|gang|besties?|crew)\b/i },
];

const DEFAULTS: Record<Occasion, Pick<ContextHints, 'mood' | 'albumStyle' | 'vibe' | 'theme'>> = {
  birthday: { mood: 'vibrant', albumStyle: 'collage', vibe: 'energetic', theme: 'white' },
  wedding: { mood: 'pastel', albumStyle: 'classic', vibe: 'emotional', theme: 'cream' },
  anniversary: { mood: 'vintage', albumStyle: 'classic', vibe: 'emotional', theme: 'cream' },
  graduation: { mood: 'clean', albumStyle: 'collage', vibe: 'cinematic', theme: 'white' },
  trip: { mood: 'vibrant', albumStyle: 'magazine', vibe: 'cinematic', theme: 'white' },
  festival: { mood: 'vibrant', albumStyle: 'collage', vibe: 'energetic', theme: 'dark' },
  baby: { mood: 'pastel', albumStyle: 'classic', vibe: 'emotional', theme: 'pastel' },
  party: { mood: 'vibrant', albumStyle: 'collage', vibe: 'energetic', theme: 'dark' },
  family: { mood: 'clean', albumStyle: 'classic', vibe: 'emotional', theme: 'cream' },
  friends: { mood: 'vibrant', albumStyle: 'collage', vibe: 'energetic', theme: 'white' },
  general: { mood: 'clean', albumStyle: 'classic', vibe: 'cinematic', theme: 'white' },
};

const STOP = new Set([
  'The',
  'A',
  'An',
  'My',
  'Our',
  'Your',
  'His',
  'Her',
  'Their',
  'In',
  'At',
  'On',
  'With',
  'For',
  'And',
  'Of',
  'To',
  'From',
  'Happy',
  'Birthday',
  'Trip',
  'Wedding',
  'Party',
  'Holiday',
  'Day',
  'Days',
  'Weekend',
  'Class',
  'Graduation',
  'Anniversary',
  'Family',
  'Friends',
  'Christmas',
  'Diwali',
  'Holi',
  'Navratri',
  'Eid',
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
  'New',
  'Year',
  'Mum',
  'Mom',
  'Dad',
  'University',
  'College',
  'School',
]);

function titleCase(s: string): string {
  return s.replace(/\b([a-z])([a-z']*)/g, (_, a: string, b: string) => a.toUpperCase() + b);
}

function findPlace(text: string): string | null {
  // "in Goa", "at Lake District", "to Paris" — capitalised words after a preposition.
  const m = text.match(/\b(?:in|at|to|around)\s+((?:[A-Z][\p{L}'-]+)(?:\s+[A-Z][\p{L}'-]+){0,2})/u);
  if (!m) return null;
  const words = m[1]!.split(/\s+/).filter((w) => !STOP.has(w));
  return words.length ? words.join(' ') : null;
}

function findNames(text: string, place: string | null): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/\b([A-Z][\p{L}-]+)(?:'s|’s)\b/gu)) names.add(m[1]!);
  for (const m of text.matchAll(/\b([A-Z][\p{L}-]+)\s+(?:and|&)\s+([A-Z][\p{L}-]+)\b/gu)) {
    names.add(m[1]!);
    names.add(m[2]!);
  }
  return [...names].filter((n) => !STOP.has(n) && !(place ?? '').split(' ').includes(n));
}

function makeTitle(
  text: string,
  occasion: Occasion,
  names: string[],
  place: string | null,
): string {
  const clean = text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '');
  if (!clean) return '';
  // Short texts are already a title: keep the user's words.
  if (clean.length <= 32) return /[A-Z]/.test(clean) ? clean : titleCase(clean);
  const who = names.length === 2 ? `${names[0]} & ${names[1]}` : names[0];
  const age =
    clean.match(/\b(\d{1,3})(st|nd|rd|th)\b/i)?.[0] ?? clean.match(/turns?\s+(\d{1,3})/i)?.[1];
  switch (occasion) {
    case 'birthday':
      return who ? `${who}'s ${age ?? 'Birthday'}` : age ? `The Big ${age}` : 'Happy Birthday';
    case 'wedding':
      return who ? `${who}` : 'Our Wedding';
    case 'anniversary':
      return who ? `${who}: Anniversary` : 'Happy Anniversary';
    case 'graduation':
      return clean.match(/class of \d{4}/i)?.[0].replace(/^c/, 'C') ?? 'Graduation';
    case 'trip':
      return place ? `${place} Diaries` : 'On the Road';
    case 'festival': {
      const f = clean.match(
        /\b(diwali|holi|navratri|garba|eid|christmas|new year|uttarayan|onam|pongal|rakhi)\b/i,
      )?.[0];
      return f
        ? `${titleCase(f.toLowerCase())} ${clean.match(/\b20\d{2}\b/)?.[0] ?? ''}`.trim()
        : 'Festive Days';
    }
    case 'baby':
      return who ? `Little ${who}` : 'Little One';
    default:
      return titleCase(
        clean
          .split(/[,.;:!?]/)[0]!
          .split(' ')
          .slice(0, 5)
          .join(' '),
      );
  }
}

export function parseContext(text: string): ContextHints {
  const occasion = RULES.find((r) => r.words.test(text))?.occasion ?? 'general';
  const place = findPlace(text);
  const year = text.match(/\b(19|20)\d{2}\b/)?.[0] ?? null;
  const names = findNames(text, place);
  const title = makeTitle(text, occasion, names, place);
  const subtitle = [
    place && !title.includes(place) ? place : null,
    year && !title.includes(year) ? year : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { occasion, title, subtitle, place, year, names, ...DEFAULTS[occasion] };
}

/** "July 2024" or "Jun – Aug 2024" from capture dates, for subtitles when the context has none. */
export function dateRangeLabel(times: readonly number[]): string {
  if (!times.length) return '';
  const lo = new Date(Math.min(...times));
  const hi = new Date(Math.max(...times));
  const month = (d: Date) => d.toLocaleString('en-GB', { month: 'long' });
  const short = (d: Date) => d.toLocaleString('en-GB', { month: 'short' });
  if (lo.getFullYear() !== hi.getFullYear()) return `${lo.getFullYear()} – ${hi.getFullYear()}`;
  if (lo.getMonth() === hi.getMonth()) return `${month(lo)} ${lo.getFullYear()}`;
  return `${short(lo)} – ${short(hi)} ${lo.getFullYear()}`;
}
