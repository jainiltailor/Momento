/**
 * Album designs: named themes with their own paper, ink, type, frames, photo
 * shapes and a small ornament. 'auto' keeps the chosen style and page colour.
 */
import type { Occasion } from '../context/context.ts';
import type { FontId, Frame, Look, PhotoShape } from '../../lib/render/recipe.ts';

export type DesignId =
  | 'auto'
  | 'wedding'
  | 'travel'
  | 'baby'
  | 'birthday'
  | 'graduation'
  | 'minimal'
  | 'film'
  | 'diwali'
  | 'christmas'
  | 'pets'
  | 'scrapbook'
  | 'summer';

export type Ornament =
  | 'none'
  | 'frame'
  | 'stamp'
  | 'confetti'
  | 'sprockets'
  | 'rule'
  | 'rangoli'
  | 'snow'
  | 'paws'
  | 'doodles'
  | 'waves';
export type Texture = 'none' | 'paper' | 'linen' | 'grain' | 'watercolor' | 'dots';

export interface Design {
  id: DesignId;
  name: string;
  hint: string;
  paper: string;
  ink: string;
  /** Title and caption fonts. */
  font: FontId;
  captionFont: FontId;
  frame: Frame;
  /** Shapes to rotate through on pages with space around the photos. */
  shapes: PhotoShape[];
  corners: boolean;
  ornament: Ornament;
  texture: Texture;
  look: Look;
  /** Accent colour for ornaments. */
  accent: string;
}

export const DESIGNS: Record<Exclude<DesignId, 'auto'>, Design> = {
  wedding: {
    id: 'wedding',
    name: 'Wedding',
    hint: 'Ivory linen, fine gold frame, elegant serif',
    paper: '#fbf8f2',
    ink: '#3a3226',
    font: 'serif',
    captionFont: 'script',
    frame: 'shadow',
    shapes: ['arch', 'rounded', 'oval'],
    corners: false,
    ornament: 'frame',
    texture: 'linen',
    look: { mood: 'clean', strength: 0.4, brightness: 0.03, warmth: 0.04 },
    accent: '#b89a5a',
  },
  travel: {
    id: 'travel',
    name: 'Travel journal',
    hint: 'Kraft paper, postmark stamps, handwritten notes',
    paper: '#efe4cf',
    ink: '#3b2f22',
    font: 'serif',
    captionFont: 'script',
    frame: 'border',
    shapes: ['rect'],
    corners: true,
    ornament: 'stamp',
    texture: 'paper',
    look: { mood: 'vintage', strength: 0.35, brightness: 0, warmth: 0.05 },
    accent: '#8a3b2e',
  },
  baby: {
    id: 'baby',
    name: "Baby's first year",
    hint: 'Soft pastels, round photos, gentle type',
    paper: '#f4f1fa',
    ink: '#4a4160',
    font: 'script',
    captionFont: 'sans',
    frame: 'shadow',
    shapes: ['circle', 'rounded', 'oval'],
    corners: false,
    ornament: 'confetti',
    texture: 'none',
    look: { mood: 'pastel', strength: 0.45, brightness: 0.04, warmth: 0.02 },
    accent: '#c9b6e8',
  },
  birthday: {
    id: 'birthday',
    name: 'Birthday',
    hint: 'Bright confetti, bold titles, polaroid-white borders',
    paper: '#fffaf3',
    ink: '#2a2233',
    font: 'bold',
    captionFont: 'script',
    frame: 'border',
    shapes: ['rounded', 'rect'],
    corners: false,
    ornament: 'confetti',
    texture: 'none',
    look: { mood: 'vibrant', strength: 0.45, brightness: 0.02, warmth: 0.02 },
    accent: '#ff6f91',
  },
  graduation: {
    id: 'graduation',
    name: 'Graduation',
    hint: 'Navy and gold, a clean frame, proud type',
    paper: '#f7f6f2',
    ink: '#1d2a4a',
    font: 'serif',
    captionFont: 'sans',
    frame: 'shadow',
    shapes: ['rect', 'rounded'],
    corners: false,
    ornament: 'frame',
    texture: 'none',
    look: { mood: 'clean', strength: 0.45, brightness: 0, warmth: 0 },
    accent: '#c19a3c',
  },
  minimal: {
    id: 'minimal',
    name: 'Minimal white',
    hint: 'Lots of white space, thin rules, small type',
    paper: '#ffffff',
    ink: '#1e1e1e',
    font: 'sans',
    captionFont: 'sans',
    frame: 'none',
    shapes: ['rect'],
    corners: false,
    ornament: 'rule',
    texture: 'none',
    look: { mood: 'clean', strength: 0.35, brightness: 0, warmth: 0 },
    accent: '#1e1e1e',
  },
  film: {
    id: 'film',
    name: 'Film',
    hint: 'Dark pages, film strips, grain and warm tones',
    paper: '#151417',
    ink: '#efe9dd',
    font: 'serif',
    captionFont: 'sans',
    frame: 'none',
    shapes: ['rect'],
    corners: false,
    ornament: 'sprockets',
    texture: 'grain',
    look: { mood: 'vintage', strength: 0.55, brightness: 0, warmth: 0.06 },
    accent: '#e8a64b',
  },
  diwali: {
    id: 'diwali',
    name: 'Festival of lights',
    hint: 'Deep maroon, gold rangoli corners, warm glow (Diwali and more)',
    paper: '#4a0f1c',
    ink: '#f7e3b5',
    font: 'serif',
    captionFont: 'script',
    frame: 'border',
    shapes: ['arch', 'rounded', 'circle'],
    corners: false,
    ornament: 'rangoli',
    texture: 'grain',
    look: { mood: 'vibrant', strength: 0.45, brightness: 0.03, warmth: 0.08 },
    accent: '#e2b04a',
  },
  christmas: {
    id: 'christmas',
    name: 'Winter holidays',
    hint: 'Pine green, falling snow, cosy serif',
    paper: '#173a2c',
    ink: '#fbf6ea',
    font: 'serif',
    captionFont: 'script',
    frame: 'polaroid',
    shapes: ['rect', 'rounded'],
    corners: false,
    ornament: 'snow',
    texture: 'none',
    look: { mood: 'clean', strength: 0.45, brightness: 0.02, warmth: 0.05 },
    accent: '#d8433b',
  },
  pets: {
    id: 'pets',
    name: 'Pets',
    hint: 'Paw prints, round photos, playful type',
    paper: '#fff7ea',
    ink: '#3a2b1e',
    font: 'bold',
    captionFont: 'script',
    frame: 'shadow',
    shapes: ['circle', 'rounded'],
    corners: false,
    ornament: 'paws',
    texture: 'dots',
    look: { mood: 'vibrant', strength: 0.4, brightness: 0.03, warmth: 0.03 },
    accent: '#e39a5b',
  },
  scrapbook: {
    id: 'scrapbook',
    name: 'Scrapbook',
    hint: 'Kraft paper, tape, hand-drawn doodles',
    paper: '#e9dcc2',
    ink: '#2f2820',
    font: 'script',
    captionFont: 'script',
    frame: 'polaroid',
    shapes: ['rect'],
    corners: false,
    ornament: 'doodles',
    texture: 'paper',
    look: { mood: 'vintage', strength: 0.4, brightness: 0.02, warmth: 0.04 },
    accent: '#2f2820',
  },
  summer: {
    id: 'summer',
    name: 'Summer days',
    hint: 'Sea blue and sand, soft watercolour, waves',
    paper: '#f6f1e6',
    ink: '#16466b',
    font: 'bold',
    captionFont: 'script',
    frame: 'border',
    shapes: ['rounded', 'arch'],
    corners: false,
    ornament: 'waves',
    texture: 'watercolor',
    look: { mood: 'vibrant', strength: 0.4, brightness: 0.04, warmth: 0.03 },
    accent: '#3d9bd6',
  },
};

export const DESIGN_OPTIONS: Array<{ value: DesignId; label: string; hint: string }> = [
  { value: 'auto', label: 'From my style', hint: 'Uses the style and page colour you pick' },
  ...Object.values(DESIGNS).map((d) => ({ value: d.id, label: d.name, hint: d.hint })),
];

/** A design that suits the occasion (and the title, for festivals), else 'auto'. */
export function designFor(occasion: Occasion, title = ''): DesignId {
  switch (occasion) {
    case 'festival':
      return /christmas|xmas|new year/i.test(title) ? 'christmas' : 'diwali';
    case 'wedding':
    case 'anniversary':
      return 'wedding';
    case 'trip':
      return 'travel';
    case 'baby':
      return 'baby';
    case 'birthday':
    case 'party':
      return 'birthday';
    case 'graduation':
      return 'graduation';
    default:
      return 'auto';
  }
}
