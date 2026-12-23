/**
 * Album designs: named themes with their own paper, ink, type, frames, photo
 * shapes and a small ornament. 'auto' keeps the chosen style and page colour.
 */
import type { Occasion } from '../context/context.ts';
import type { FontId, Frame, Look, PhotoShape } from '../../lib/render/recipe.ts';

export type DesignId =
  'auto' | 'wedding' | 'travel' | 'baby' | 'birthday' | 'graduation' | 'minimal' | 'film';

export type Ornament = 'none' | 'frame' | 'stamp' | 'confetti' | 'sprockets' | 'rule';
export type Texture = 'none' | 'paper' | 'linen' | 'grain';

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
};

export const DESIGN_OPTIONS: Array<{ value: DesignId; label: string; hint: string }> = [
  { value: 'auto', label: 'From my style', hint: 'Uses the style and page colour you pick' },
  ...Object.values(DESIGNS).map((d) => ({ value: d.id, label: d.name, hint: d.hint })),
];

/** A design that suits the occasion, else 'auto'. */
export function designFor(occasion: Occasion): DesignId {
  switch (occasion) {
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
