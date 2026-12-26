import type { Sticker } from '../../lib/render/recipe.ts';

export interface PackItem {
  label: string;
  sticker: Omit<Sticker, 'id' | 'x' | 'y'>;
}

const emoji = (e: string, label: string): PackItem => ({
  label,
  sticker: { kind: 'emoji', emoji: e, size: 0.14 },
});
const shape = (
  s: NonNullable<Sticker['shape']>,
  color: string,
  label: string,
  size = 0.16,
): PackItem => ({
  label,
  sticker: { kind: 'shape', shape: s, color, size },
});

/** The sticker pack: emoji (drawn by the device's own emoji font) and simple drawn shapes. */
export const PACK: Array<{ name: string; items: PackItem[] }> = [
  {
    name: 'Party',
    items: [
      emoji('🎉', 'Party popper'),
      emoji('🎂', 'Birthday cake'),
      emoji('🎈', 'Balloon'),
      emoji('🥳', 'Party face'),
      emoji('🎁', 'Present'),
      emoji('🍾', 'Bottle'),
    ],
  },
  {
    name: 'Love',
    items: [
      emoji('❤️', 'Red heart'),
      emoji('😍', 'Heart eyes'),
      emoji('💕', 'Two hearts'),
      emoji('💍', 'Ring'),
      emoji('🌹', 'Rose'),
      emoji('🫶', 'Heart hands'),
    ],
  },
  {
    name: 'Travel',
    items: [
      emoji('✈️', 'Plane'),
      emoji('🌴', 'Palm tree'),
      emoji('🏖️', 'Beach'),
      emoji('📍', 'Pin'),
      emoji('🌅', 'Sunrise'),
      emoji('🗺️', 'Map'),
    ],
  },
  {
    name: 'Fun',
    items: [
      emoji('😂', 'Laughing'),
      emoji('🔥', 'Fire'),
      emoji('✨', 'Sparkles'),
      emoji('👑', 'Crown'),
      emoji('😎', 'Cool'),
      emoji('💯', 'Hundred'),
    ],
  },
  {
    name: 'Food',
    items: [
      emoji('🍕', 'Pizza'),
      emoji('☕', 'Coffee'),
      emoji('🍰', 'Cake'),
      emoji('🍹', 'Drink'),
      emoji('🍦', 'Ice cream'),
      emoji('🥂', 'Cheers'),
    ],
  },
  {
    name: 'Festive',
    items: [
      emoji('🪔', 'Diya'),
      emoji('🎆', 'Fireworks'),
      emoji('🎄', 'Tree'),
      emoji('⭐', 'Star'),
      emoji('🌙', 'Moon'),
      emoji('🎊', 'Confetti ball'),
    ],
  },
  {
    name: 'Shapes',
    items: [
      shape('heart', '#ff5c7a', 'Heart'),
      shape('star', '#ffd23f', 'Star'),
      shape('sparkle', '#ffffff', 'Sparkle', 0.12),
      shape('circle', '#6bd3ff', 'Dot', 0.1),
      shape('cloud', '#ffffff', 'Cloud', 0.22),
      shape('arrow', '#ffffff', 'Arrow', 0.2),
      shape('tape', '#f4deaa', 'Tape', 0.26),
    ],
  },
];

/** A round date stamp, e.g. "1 JUL 2026". */
export function dateStamp(takenAt: number | undefined): PackItem {
  const d = takenAt ? new Date(takenAt) : new Date();
  const label = d
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    .toUpperCase();
  return {
    label: 'Date stamp',
    sticker: { kind: 'shape', shape: 'stamp', color: '#8a3b2e', size: 0.2, label },
  };
}
