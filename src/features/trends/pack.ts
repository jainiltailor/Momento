/**
 * The built-in trend pack: Instagram formats that are popular right now,
 * written down by hand and dated, so Trending options work with no search
 * and no account. Milestone 46 adds live trends from Instagram's own
 * Hashtag Search; this pack stays as the fallback.
 *
 * Each trend says which of Momento's own designs, templates and formats
 * make it, so a Trending option is always built from the user's photos.
 */
import type { LookMood } from '../../lib/render/recipe.ts';
import type { Occasion } from '../context/context.ts';
import type { PostFormat } from '../post/questions.ts';

/** When this pack was last updated, shown next to Trending options. */
export const TREND_PACK_DATE = 'December 2026';

export interface Trend {
  id: string;
  name: string;
  /** Hashtags people use for it: shown with the option, and used by the live search later. */
  hashtags: string[];
  /** Words in the user's description that point to it. */
  words: RegExp;
  occasions?: Occasion[];
  /** Fewest photos it needs. */
  minPhotos?: number;
  /** A short line on what it copies. */
  why: string;
  mood?: LookMood;
  story?: string;
  image?: string;
  post?: PostFormat;
  /** Albums only take a trend's look (colours and mood). */
  album?: true;
}

export const TRENDS: Trend[] = [
  {
    id: 'photo-dump',
    name: 'Photo dump',
    hashtags: ['photodump', 'dump', 'camerarolldump'],
    words: /\b(dump|camera ?roll|random|lately|weekend|month)\b/i,
    occasions: ['trip', 'friends', 'party', 'general'],
    minPhotos: 5,
    why: 'Lots of photos, messy and fast, with a short lowercase caption',
    story: 'photo-dump',
    image: 'dump',
    post: 'carousel',
  },
  {
    id: 'recap',
    name: 'Year in review',
    hashtags: ['2026recap', 'yearinreview', 'recap'],
    words: /\b(recap|year|2026|review|highlights|best of|wrapped)\b/i,
    minPhotos: 6,
    why: 'Quick cuts of the best moments with dates on them',
    story: 'recap',
    image: 'grid-9',
    post: 'collage',
  },
  {
    id: 'film',
    name: 'Film camera look',
    hashtags: ['filmphotography', '35mm', 'disposablecamera'],
    words: /\b(film|35 ?mm|disposable|analog|vintage|retro|old school)\b/i,
    why: 'Warm, faded colours and frames like a film roll',
    mood: 'vintage',
    story: 'throwback',
    image: 'film',
    post: 'carousel',
    album: true,
  },
  {
    id: 'soft-life',
    name: 'Soft life',
    hashtags: ['softlife', 'slowliving', 'pastelaesthetic'],
    words: /\b(soft|slow|calm|cosy|cozy|pastel|dreamy|peaceful|aesthetic)\b/i,
    occasions: ['wedding', 'anniversary', 'baby', 'family'],
    why: 'Pastel colours, arches and slow, gentle movement',
    mood: 'pastel',
    story: 'slow-love',
    image: 'arch-trio',
    post: 'single',
    album: true,
  },
  {
    id: 'seamless',
    name: 'Seamless carousel',
    hashtags: ['seamlesscarousel', 'carouselpost', 'swipe'],
    words: /\b(seamless|panorama|swipe|carousel|scroll)\b/i,
    occasions: ['trip', 'wedding'],
    minPhotos: 3,
    why: 'One long picture that carries on as people swipe',
    image: 'seamless-set',
    post: 'panorama',
  },
  {
    id: 'pov',
    name: 'Main character',
    hashtags: ['maincharacter', 'pov', 'maincharacterenergy'],
    words: /\b(me|myself|pov|main character|solo|selfie|outfit|ootd)\b/i,
    why: 'You up front, the title behind you, quick punch-ins',
    story: 'pov',
    image: 'behind-text',
    post: 'single',
  },
  {
    id: 'travel-diary',
    name: 'Travel diary',
    hashtags: ['traveldiaries', 'travelreels', 'wanderlust'],
    words: /\b(trip|travel|holiday|vacation|journey|goa|beach|mountains?|road ?trip|abroad)\b/i,
    occasions: ['trip'],
    why: 'A big place title, then the trip on the beat; postcards and tickets',
    story: 'travel-title',
    image: 'postcard',
    post: 'carousel',
  },
  {
    id: 'this-or-that',
    name: 'This or that',
    hashtags: ['thisorthat', 'wouldyourather', 'pickone'],
    words: /\b(this or that|which one|vote|pick one|choose|poll)\b/i,
    minPhotos: 2,
    why: 'Two photos for people to vote on with a poll sticker',
    image: 'this-or-that',
    post: 'carousel',
  },
  {
    id: 'countdown',
    name: 'Countdown',
    hashtags: ['countdown', 'daystogo', 'comingsoon'],
    words: /\b(countdown|days? to go|soon|coming|until|count ?down)\b/i,
    occasions: ['wedding', 'birthday', 'festival', 'graduation'],
    why: 'Counts down to the big day, ending on the best moment',
    story: 'countdown',
    image: 'countdown',
  },
  {
    id: 'glow-up',
    name: 'Glow-up',
    hashtags: ['glowup', 'beforeandafter', 'transformation'],
    words: /\b(glow ?up|before|after|then and now|transformation|growth|progress)\b/i,
    minPhotos: 2,
    why: 'Then and now, with a wipe and a flash on the beat',
    story: 'glow-up',
    image: 'stacked',
    post: 'carousel',
  },
  {
    id: 'scrapbook',
    name: 'Digital scrapbook',
    hashtags: ['scrapbook', 'journaling', 'memories'],
    words: /\b(scrapbook|journal|memories|memory|diary|keepsake)\b/i,
    occasions: ['friends', 'family', 'birthday'],
    minPhotos: 3,
    why: 'Taped photos, torn paper and doodles',
    story: 'polaroid-drop',
    image: 'scrapbook',
    post: 'collage',
    album: true,
  },
  {
    id: 'night-out',
    name: 'Night out',
    hashtags: ['nightout', 'partytime', 'flashphotography'],
    words: /\b(night|party|club|concert|gig|festival|celebrat\w*|dance)\b/i,
    occasions: ['party', 'festival', 'birthday'],
    why: 'Flash photos, fast cuts and neon colour',
    mood: 'vibrant',
    story: 'neon-night',
    image: 'booth',
    post: 'carousel',
    album: true,
  },
];

export type TrendModule = 'story' | 'image' | 'post' | 'album';

export interface TrendPick {
  trend: Trend;
  why: string;
}

/**
 * The trends that best fit this description, occasion and number of photos,
 * best first: up to `limit`, and only those this tab can make.
 */
export function pickTrends(
  description: string,
  occasion: Occasion,
  photos: number,
  module: TrendModule,
  limit = 3,
): TrendPick[] {
  const scored = TRENDS.flatMap((t) => {
    if (!t[module]) return [];
    if (t.minPhotos && photos < t.minPhotos) return [];
    let score = 0;
    const said = description && t.words.test(description);
    if (said) score += 40;
    if (t.occasions?.includes(occasion)) score += 20;
    // Without a description or occasion match, the broad trends still show.
    if (['photo-dump', 'film', 'travel-diary', 'pov'].includes(t.id)) score += 5;
    if (score <= 0) return [];
    const reason = said
      ? 'matches what you wrote'
      : t.occasions?.includes(occasion)
        ? `popular for a ${occasion}`
        : 'popular now';
    return [
      {
        trend: t,
        score,
        why: `${t.why}. ${reason[0]!.toUpperCase()}${reason.slice(1)}. #${t.hashtags.slice(0, 2).join(' #')}`,
      },
    ];
  });
  scored.sort((a, b) => b.score - a.score || a.trend.id.localeCompare(b.trend.id));
  return scored.slice(0, limit).map(({ trend, why }) => ({ trend, why }));
}
