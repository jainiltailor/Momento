/**
 * Short, warm captions for album pages and photos, written from what the
 * photos show (themes), when they were taken and the user's context.
 * Deterministic, so a re-render gives the same words.
 */
import type { Occasion } from '../context/context.ts';
import { themeOf, themeOfGroup, type PhotoInsight, type Theme } from './themes.ts';

type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export function timeOfDay(t: number): TimeOfDay {
  const h = new Date(t).getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 16) return 'afternoon';
  if (h >= 16 && h < 20) return 'evening';
  return 'night';
}

/** Page captions: a few options per theme, 2–5 words each. */
export const PAGE: Record<Theme, string[]> = {
  beach: [
    'Sea, sand and us',
    'Salt air, sun-kissed',
    'Where the waves are',
    'Shoreline days',
    'Toes in the sand',
  ],
  sunset: ['Golden hour', 'Chasing sunsets', 'Sky on fire', 'The sun says goodnight'],
  mountains: ['Up in the hills', 'The mountains were calling', 'Above it all', 'Peaks and valleys'],
  nature: ['Into the green', 'Fresh air days', 'Where the wild things grow', 'Lost in nature'],
  water: ['By the water', 'Making waves', 'Calm waters', 'Lakeside light'],
  city: [
    'Wandering the streets',
    'Old streets, new memories',
    'City stories',
    'Around every corner',
  ],
  food: ['Good food, good mood', 'Worth every bite', 'Feast mode', 'Table for us'],
  coffee: ['But first, coffee', 'Coffee break', 'Slow sips', 'Brewing memories'],
  drinks: ['Cheers to this', 'Raise a glass', 'One more round'],
  celebration: ["Let's celebrate", 'Make a wish', 'Party mode', 'The best kind of chaos'],
  cat: ['Purr-fect company', 'Whiskers and naps', 'The real boss'],
  dog: ['Who is a good pup?', 'Paws and play', 'Best friend, four legs'],
  snow: ['Snow days', 'Winter wonderland', 'Cold hands, warm hearts'],
  road: ['On the road', 'Miles and smiles', 'Windows down'],
  flowers: ['In full bloom', 'Petals and sunshine', 'Flower power'],
  music: ['Turn it up', 'Live and loud', 'In the moment'],
  flight: ['Up, up and away', 'Window seat', 'Next stop: adventure'],
  graduation: ['Caps off', 'We did it', 'The next chapter'],
  wedding: ['Forever starts here', 'Two hearts, one story', 'Happily ever after'],
  group: ['The whole gang', 'Squad goals', 'Together is our favourite place', 'Our people'],
  couple: ['Just us two', 'Side by side', 'You and me'],
  portrait: ['Smiles all round', 'Candid', 'That smile', 'In the moment'],
  night: ['After dark', 'Night lights', 'Late nights, best talks'],
  general: ['Little moments', 'Worth remembering', 'Just like that', 'Snapshots'],
};

export const BY_TIME: Record<TimeOfDay, string[]> = {
  morning: ['Slow mornings', 'Rise and shine', 'Morning light'],
  afternoon: ['Sunny afternoon', 'Lazy afternoons', 'Out and about'],
  evening: ['Evening glow', 'As the day winds down', 'Golden evenings'],
  night: ['After dark', 'Late nights', 'Under the night sky'],
};

/** Occasion-flavoured lines for people and general pages. */
export const OCCASION: Partial<Record<Occasion, string[]>> = {
  birthday: ['Birthday smiles', 'Make a wish', 'Another trip around the sun'],
  wedding: ['Forever starts here', 'Two hearts, one story', 'Happily ever after'],
  anniversary: ['Still us', 'Here’s to us', 'Year after year'],
  graduation: ['Caps off', 'We did it', 'The next chapter'],
  festival: ['Festive feels', 'Lights, colour, joy', 'Celebrations'],
  baby: ['Tiny hands, big love', 'Little wonders', 'Our little one'],
  party: ['Party mode', 'Good times', 'All night long'],
  trip: ['Wander often', 'Postcards from here', 'Adventure awaits'],
  family: ['Family first', 'Home is people', 'Our people'],
  friends: ['Friends like these', 'The whole gang', 'Good friends, good times'],
};

/** Short words for one photo (polaroid captions). */
const PHOTO: Record<Theme, string[]> = {
  beach: ['Beach day', 'Sea breeze'],
  sunset: ['Golden hour', 'Sunset'],
  mountains: ['Summit views', 'Hill views'],
  nature: ['Green escape', 'Outdoors'],
  water: ['Waterside', 'By the lake'],
  city: ['City walks', 'Streets'],
  food: ['Yum', 'Feast'],
  coffee: ['Coffee', 'Brew time'],
  drinks: ['Cheers', 'Sips'],
  celebration: ['Party', 'Celebrate'],
  cat: ['Kitty', 'Whiskers'],
  dog: ['Good pup', 'Paws'],
  snow: ['Snow day', 'Brrr'],
  road: ['Road trip', 'On the road'],
  flowers: ['Blooms', 'Flowers'],
  music: ['Live', 'Music'],
  flight: ['Take-off', 'Up high'],
  graduation: ['Grad day', 'Caps off'],
  wedding: ['I do', 'Forever'],
  group: ['The gang', 'Squad'],
  couple: ['Us', 'Two of us'],
  portrait: ['Smile', 'Candid'],
  night: ['Night out', 'After dark'],
  general: ['', ''],
};

const PEOPLE = new Set<Theme>(['group', 'couple', 'portrait', 'general']);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Picks phrases without repeating one until a theme's list is used up. */
export class CaptionWriter {
  private used = new Set<string>();
  constructor(
    private readonly occasion: Occasion = 'general',
    private readonly seed = 0,
  ) {}

  private pick(options: readonly string[], key: string): string {
    const list = options.filter(Boolean);
    if (!list.length) return '';
    const start = (hash(key) + this.seed) % list.length;
    for (let k = 0; k < list.length; k += 1) {
      const c = list[(start + k) % list.length]!;
      if (!this.used.has(c)) {
        this.used.add(c);
        return c;
      }
    }
    return list[start]!;
  }

  /** A short caption for a page of photos. */
  page(photos: readonly PhotoInsight[]): string {
    if (!photos.length) return '';
    const key = photos.map((p) => p.id).join('|');
    const { theme, confidence } = themeOfGroup(photos);
    const occasion = OCCASION[this.occasion];
    // People or unknown scenes take the occasion's words when there's an occasion.
    if (occasion && PEOPLE.has(theme)) {
      const fresh = occasion.filter((c) => !this.used.has(c));
      return this.pick(fresh.length ? fresh : PAGE[theme], key);
    }
    if (theme === 'general' || confidence < 0.15) {
      const time = timeOfDay(photos[0]!.takenAt);
      const fresh = BY_TIME[time].filter((c) => !this.used.has(c));
      return this.pick(fresh.length ? fresh : PAGE.general, key);
    }
    return this.pick(PAGE[theme], key);
  }

  /** One to three words for a single photo, or '' to leave it blank. */
  photo(p: PhotoInsight): string {
    const { theme, confidence } = themeOf(p);
    if (theme === 'general' || confidence < 0.2) return '';
    const options = PHOTO[theme];
    return options[(hash(p.id) + this.seed) % options.length] ?? '';
  }
}

/** "Day 2 · Evening" for multi-day albums, "Evening" for one day. */
export function detailLine(t: number, firstDay: number, multiDay: boolean): string {
  const time = timeOfDay(t);
  const word = time[0]!.toUpperCase() + time.slice(1);
  if (!multiDay) return word;
  const day = (a: number) => {
    const d = new Date(a);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const n = Math.round((day(t) - day(firstDay)) / 86400e3) + 1;
  return `Day ${n} · ${word}`;
}
