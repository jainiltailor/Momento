/**
 * Maps what the classifier saw (ImageNet labels) and colour cues to a small
 * set of photo themes used for captions.
 */
import type { SceneStats } from '../analysis/scene.ts';

export type Theme =
  | 'beach'
  | 'sunset'
  | 'mountains'
  | 'nature'
  | 'water'
  | 'city'
  | 'food'
  | 'coffee'
  | 'drinks'
  | 'celebration'
  | 'cat'
  | 'dog'
  | 'snow'
  | 'road'
  | 'flowers'
  | 'music'
  | 'flight'
  | 'graduation'
  | 'wedding'
  | 'group'
  | 'couple'
  | 'portrait'
  | 'night'
  | 'general';

/** Everything captions can use about one photo. */
export interface PhotoInsight {
  id: string;
  takenAt: number;
  faces: number;
  /** ImageNet labels, best first; null without the classifier. */
  labels: Array<{ name: string; score: number }> | null;
  scene: SceneStats | null;
}

const LABEL_THEMES: Array<[Theme, RegExp]> = [
  [
    'beach',
    /\b(seashore|sandbar|bikini|swimming trunks|sunscreen|beach wagon|coral reef|snorkel|scuba diver|paddle|catamaran|swimming cap)\b/,
  ],
  ['mountains', /\b(alp|valley|volcano|cliff|promontory|mountain tent|geyser|ski|mountain bike)\b/],
  [
    'water',
    /\b(lakeside|boathouse|canoe|speedboat|gondola|dock|pier|breakwater|fireboat|liner|yawl|schooner|lifeboat|fountain|dam)\b/,
  ],
  [
    'nature',
    /\b(daisy|greenhouse|pot|hay|corn|buckeye|acorn|hip|maze|garden spider|stone wall|picket fence)\b/,
  ],
  ['flowers', /\b(daisy|rapeseed|lady's slipper|vase|bouquet)\b/],
  [
    'city',
    /\b(palace|monastery|church|mosque|stupa|castle|triumphal arch|obelisk|bell cote|dome|library|streetcar|cab|trolleybus|traffic light|street sign|suspension bridge|steel arch bridge|viaduct|tower|planetarium|cinema|shop|bakery|bookshop|restaurant|barbershop|toyshop|tobacco shop|confectionery|butcher shop|grocery store)\b/,
  ],
  ['coffee', /\b(espresso|coffee mug|cup|coffeepot|espresso maker)\b/],
  [
    'food',
    /\b(pizza|plate|ice cream|cheeseburger|hotdog|burrito|carbonara|guacamole|bagel|pretzel|trifle|chocolate sauce|french loaf|meat loaf|potpie|consomme|hot pot|dough|mashed potato|head cabbage|broccoli|strawberry|orange|lemon|banana|pomegranate|pineapple|fig|custard apple|wok|frying pan|dining table|menu|soup bowl|mixing bowl|spatula)\b/,
  ],
  [
    'drinks',
    /\b(red wine|wine bottle|beer glass|beer bottle|cocktail shaker|goblet|pop bottle|eggnog)\b/,
  ],
  ['celebration', /\b(balloon|candle|pinwheel|party|confetti|christmas stocking|gift|carton)\b/],
  ['cat', /\b(tabby|tiger cat|persian cat|siamese cat|egyptian cat|lynx)\b/],
  [
    'dog',
    /\b(retriever|terrier|spaniel|hound|poodle|pug|beagle|shepherd|collie|husky|chihuahua|pembroke|cardigan|malamute|dalmatian|boxer|bulldog|mastiff|labrador|pomeranian|samoyed|shih-tzu|maltese dog|pekinese|papillon|whippet|greyhound|dachshund|doberman|rottweiler|schnauzer|corgi|basenji|pinscher)\b/,
  ],
  ['snow', /\b(snowmobile|dogsled|ski|igloo|snowplow|bobsled)\b/],
  [
    'road',
    /\b(convertible|sports car|jeep|minivan|car wheel|grille|racer|cab|beach wagon|pickup|limousine|motor scooter|moped|bicycle-built-for-two|tandem|camper|recreational vehicle)\b/,
  ],
  [
    'music',
    /\b(stage|microphone|electric guitar|acoustic guitar|drum|violin|cello|grand piano|upright|banjo|harmonica)\b/,
  ],
  ['flight', /\b(airliner|wing|airship|space shuttle|warplane|parachute)\b/],
  ['graduation', /\b(academic gown|mortarboard)\b/],
  ['wedding', /\b(groom|bridegroom|gown|veil|wedding)\b/],
];

export interface ThemeGuess {
  theme: Theme;
  confidence: number;
}

/** The most likely theme of one photo. */
export function themeOf(p: PhotoInsight): ThemeGuess {
  const scores = new Map<Theme, number>();
  const add = (t: Theme, v: number) => scores.set(t, (scores.get(t) ?? 0) + v);

  for (const label of p.labels ?? []) {
    for (const [theme, re] of LABEL_THEMES) {
      if (re.test(label.name)) add(theme, label.score * 1.6);
    }
  }

  const s = p.scene;
  if (s) {
    if (s.brightness < 0.2) add('night', 0.6);
    // Colour cues are kept strict: a wrong caption is worse than a plain one.
    // Sunset: a warm, bright sky over a clearly darker foreground.
    const skyOverLand = s.topBrightness > s.bottomBrightness * 1.6 && s.bottomBrightness < 0.45;
    if (s.sunset > 0.3 && s.warmth > 0.15 && skyOverLand) add('sunset', 0.35 + s.sunset);
    // Beach: blue sky or water above, sand below.
    if (s.sand > 0.25 && (s.sky > 0.25 || s.water > 0.15)) add('beach', 0.3 + s.sand);
    // Water needs daylight and some sky; a dark blue night shot is not a lake.
    if (s.water > 0.3 && s.brightness > 0.35 && s.sky > 0.1) add('water', 0.25 + s.water * 0.5);
    if (s.white > 0.35 && s.brightness > 0.65 && s.saturation < 0.18)
      add('snow', 0.3 + s.white * 0.4);
    if (s.green > 0.4) add('nature', 0.2 + s.green * 0.6);
  }

  // People matter most for captions once they fill the frame.
  if (p.faces >= 3) add('group', 0.75);
  else if (p.faces === 2) add('couple', 0.7);
  else if (p.faces === 1) add('portrait', 0.5);

  let best: ThemeGuess = { theme: 'general', confidence: 0 };
  for (const [theme, v] of scores)
    if (v > best.confidence) best = { theme, confidence: Math.min(1, v) };
  return best;
}

/** The theme of a group of photos (a page): the strongest combined vote. */
export function themeOfGroup(photos: readonly PhotoInsight[]): ThemeGuess {
  const votes = new Map<Theme, number>();
  for (const p of photos) {
    const g = themeOf(p);
    votes.set(g.theme, (votes.get(g.theme) ?? 0) + Math.max(0.1, g.confidence));
  }
  // A people theme on a page of scenery reads as "us at the sea", so scenery wins ties.
  const people = new Set<Theme>(['group', 'couple', 'portrait']);
  let best: ThemeGuess = { theme: 'general', confidence: 0 };
  for (const [theme, v] of votes) {
    const score = v * (people.has(theme) ? 0.9 : 1);
    if (theme !== 'general' && score > best.confidence)
      best = { theme, confidence: score / photos.length };
  }
  return best.confidence > 0 ? best : { theme: 'general', confidence: 0 };
}
