/** Three album looks that suit these photos and the occasion. Pure. */
import type { AlbumStyle } from '../context/context.ts';
import type { DesignId } from '../album/designs.ts';
import { designFor } from '../album/designs.ts';
import { topThree, type MediaProfile, type Pick } from './profile.ts';

export interface AlbumChoice {
  design: DesignId;
  style: AlbumStyle;
  density: 'balanced' | 'airy' | 'rich';
  chapters?: 'yes' | 'story';
}

const THEME_DESIGN: Partial<Record<string, DesignId>> = {
  cat: 'pets',
  dog: 'pets',
  beach: 'summer',
  water: 'summer',
  snow: 'christmas',
  wedding: 'wedding',
  graduation: 'graduation',
  celebration: 'birthday',
};

export function suggestAlbums(p: MediaProfile, title = ''): Pick<AlbumChoice>[] {
  const c: Array<{ value: AlbumChoice; score: number; why: string }> = [];
  const occasion = designFor(p.occasion, title);
  const multi = p.days >= 2;
  const add = (value: AlbumChoice, score: number, why: string) => c.push({ value, score, why });

  if (occasion !== 'auto')
    add(
      {
        design: occasion,
        style: 'classic',
        density: 'balanced',
        ...(multi ? { chapters: 'story' } : {}),
      },
      80,
      'Made for the occasion',
    );
  const fromTheme = p.topTheme ? THEME_DESIGN[p.topTheme] : undefined;
  if (fromTheme && fromTheme !== occasion && p.topShare >= 0.2)
    add(
      { design: fromTheme, style: 'classic', density: 'balanced' },
      60 + p.topShare * 15,
      `Lots of ${p.topTheme} photos`,
    );
  if (multi && p.days >= 3)
    add(
      { design: 'travel', style: 'classic', density: 'balanced', chapters: 'story' },
      58 + p.days,
      `${p.days} days, a chapter and a short story for each`,
    );
  if (p.photos >= 12)
    add(
      {
        design: 'scrapbook',
        style: 'collage',
        density: 'rich',
        ...(multi ? { chapters: 'yes' } : {}),
      },
      52 + Math.min(15, p.photos / 4),
      `${p.photos} photos, scrapbook style`,
    );
  if (p.landscapes > 0.45)
    add(
      { design: 'auto', style: 'magazine', density: 'airy' },
      50 + p.landscapes * 20,
      'Wide shots, big and full-bleed',
    );
  add(
    { design: 'minimal', style: 'classic', density: 'airy' },
    42,
    'Clean pages that let photos speak',
  );
  add(
    { design: 'auto', style: 'classic', density: 'balanced' },
    40,
    'A classic album in your style',
  );
  add(
    { design: 'film', style: 'classic', density: 'balanced' },
    p.people > 0.5 ? 41 : 36,
    'Dark pages and film strips',
  );
  return topThree(c);
}
