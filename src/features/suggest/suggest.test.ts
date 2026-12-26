import { describe, expect, it } from 'vitest';
import { ALBUM_QUESTIONS } from '../album/questions.ts';
import { POST_QUESTIONS } from '../post/questions.ts';
import { STORY_QUESTIONS } from '../story/questions.ts';
import { parseTemplate, templateFileName } from '../templates/template.ts';
import { suggestAlbums } from './album.ts';
import { suggestPosts } from './post.ts';
import { buildProfile, type ProfileItem, type ProfileMusic } from './profile.ts';
import { suggestStories } from './story.ts';

const day = (d: number, h: number, y = 2026) => new Date(y, 6, d, h).getTime();
const photo = (t: number, extra: Partial<ProfileItem> = {}): ProfileItem => ({
  kind: 'image',
  takenAt: t,
  orientation: 'portrait',
  faces: 1,
  theme: 'general',
  ...extra,
});
const clip = (t: number, extra: Partial<ProfileItem> = {}): ProfileItem =>
  photo(t, { kind: 'video', duration: 8, ...extra });
const fast: ProfileMusic = { bpm: 128, pace: 'fast', hits: 2, energy: 0.7 };
const slow: ProfileMusic = { bpm: 72, pace: 'slow', hits: 0, energy: 0.35 };

const templates = (
  items: ProfileItem[],
  music: ProfileMusic | null,
  occasion = 'general' as const,
) =>
  suggestStories(buildProfile(items, occasion, music)).map(
    (p) => p.value.design ?? p.value.template,
  );

describe('story options follow the photos and the song', () => {
  it('a fast song with lots of clips gets a velocity edit first', () => {
    const items = [...Array.from({ length: 5 }, (_, i) => clip(day(1, 10 + i))), photo(day(1, 12))];
    const t = templates(items, fast);
    expect(t[0]).toBe('velocity');
    expect(t).toHaveLength(3);
  });

  it('a slow song with wedding clips gets slow motion', () => {
    const items = [clip(day(1, 15)), clip(day(1, 16)), photo(day(1, 17))];
    const picks = suggestStories(buildProfile(items, 'wedding', slow)).map(
      (p) => p.value.design ?? p.value.template,
    );
    expect(picks).toContain('slowmo');
  });

  it('photos years apart get then and now; a long trip gets wrapped', () => {
    const years = [
      photo(day(1, 10, 2019)),
      ...Array.from({ length: 8 }, (_, i) => photo(day(2, 10 + i))),
    ];
    // The richer "Then and now" design takes the place of the plain format.
    expect(templates(years, null)[0]).toBe('glow-up');
    const trip = Array.from({ length: 15 }, (_, i) => photo(day(1 + (i % 5), 10)));
    expect(templates(trip, null).some((t) => t === 'wrapped' || t === 'day-by-day')).toBe(true);
  });

  it('every option says why it was picked, and they differ', () => {
    const picks = suggestStories(
      buildProfile([photo(day(1, 10)), photo(day(1, 11))], 'general', null),
    );
    expect(
      new Set(picks.map((p) => p.value.design ?? `${p.value.template}/${p.value.variant}`)).size,
    ).toBe(picks.length);
    for (const p of picks) expect(p.why.length).toBeGreaterThan(5);
  });
});

describe('post and album options follow the photos', () => {
  it('two photos lead with a single; many wide ones get a seamless carousel', () => {
    expect(suggestPosts(buildProfile([photo(1), photo(2)], 'general', null))[0]!.value).toBe(
      'single',
    );
    const wide = Array.from({ length: 8 }, (_, i) => photo(i, { orientation: 'landscape' }));
    expect(suggestPosts(buildProfile(wide, 'general', null)).map((p) => p.value)).toContain(
      'panorama',
    );
  });

  it('albums suit the occasion and the subject', () => {
    const items = Array.from({ length: 10 }, (_, i) => photo(day(1, 10 + i), { theme: 'dog' }));
    const picks = suggestAlbums(buildProfile(items, 'birthday', null));
    expect(picks[0]!.value.design).toBe('birthday');
    expect(picks.map((p) => p.value.design)).toContain('pets');
  });
});

describe('templates', () => {
  const qs = { post: POST_QUESTIONS, album: ALBUM_QUESTIONS, story: STORY_QUESTIONS };
  it('keeps only known settings with known values', () => {
    const t = parseTemplate(
      JSON.stringify({
        kind: 'momento-template',
        version: 1,
        name: 'Gold <script>',
        post: { format: 'collage', ratio: 'nope', title: 'Riya' },
        album: { design: 'wedding' },
        story: {
          answers: { template: 'velocity' },
          style: { sfx: 0.7, platform: 'tiktok', evil: 1, mood: 'x' },
        },
      }),
      qs,
    );
    expect(t?.name).toBe('Gold script');
    expect(t?.post).toEqual({ format: 'collage' });
    expect(t?.album).toEqual({ design: 'wedding' });
    expect(t?.story).toEqual({
      answers: { template: 'velocity' },
      style: { sfx: 0.7, platform: 'tiktok' },
    });
    expect(parseTemplate('{"kind":"other"}', qs)).toBeNull();
    expect(parseTemplate('not json', qs)).toBeNull();
    expect(templateFileName('Wedding Gold!')).toBe('wedding-gold.momento-template.json');
  });
});

describe('more album looks', () => {
  it('ranks up to eight different looks, the best three first', async () => {
    const { rankAlbums, suggestAlbums } = await import('./album.ts');
    const items = Array.from({ length: 20 }, (_, i) => photo(day(1 + (i % 4), 10 + (i % 8))));
    const p = buildProfile(items, 'trip', null);
    const all = rankAlbums(p, 'Goa', 8);
    expect(all.length).toBe(8);
    const keys = all.map((x) => `${x.value.design}/${x.value.style}/${x.value.chapters ?? ''}`);
    expect(new Set(keys).size).toBe(8);
    // The best one leads; two identical takes are shown once.
    expect(all[0]!.value).toEqual(suggestAlbums(p, 'Goa')[0]!.value);
  });
});
