import { chapterStory } from './story.ts';
import { describe, expect, it } from 'vitest';
import { sceneStats } from '../analysis/scene.ts';
import { CaptionWriter, detailLine, timeOfDay } from './captions.ts';
import { themeOf, themeOfGroup, type PhotoInsight } from './themes.ts';

function image(w: number, h: number, fn: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const [r, g, b] = fn(x, y);
      const p = (y * w + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  return { data, width: w, height: h };
}

const T = new Date(2024, 6, 1, 18, 30).getTime();
const insight = (o: Partial<PhotoInsight> = {}): PhotoInsight => ({
  id: 'p',
  takenAt: T,
  faces: 0,
  labels: null,
  scene: null,
  ...o,
});

describe('scene cues', () => {
  it('sees a beach, a sunset, a forest and night from colours alone', () => {
    const beach = sceneStats(image(60, 60, (_, y) => (y < 30 ? [90, 160, 230] : [225, 200, 150])));
    expect(themeOf(insight({ scene: beach })).theme).toBe('beach');
    const sunset = sceneStats(image(60, 60, (_, y) => (y < 30 ? [250, 130, 60] : [60, 40, 50])));
    // An orange cat fills the frame: warm, but no bright sky over dark land, so not a sunset.
    const orangeCat = sceneStats(image(60, 60, () => [200, 130, 70]));
    expect(themeOf(insight({ scene: orangeCat })).theme).not.toBe('sunset');
    expect(themeOf(insight({ scene: sunset })).theme).toBe('sunset');
    const forest = sceneStats(image(60, 60, () => [40, 120, 50]));
    expect(themeOf(insight({ scene: forest })).theme).toBe('nature');
    const night = sceneStats(image(60, 60, () => [12, 14, 30]));
    expect(themeOf(insight({ scene: night })).theme).toBe('night');
  });
});

describe('themes from labels and faces', () => {
  it('maps ImageNet labels', () => {
    expect(themeOf(insight({ labels: [{ name: 'espresso', score: 0.8 }] })).theme).toBe('coffee');
    expect(themeOf(insight({ labels: [{ name: 'golden retriever', score: 0.6 }] })).theme).toBe(
      'dog',
    );
    expect(themeOf(insight({ labels: [{ name: 'seashore', score: 0.5 }] })).theme).toBe('beach');
    expect(themeOf(insight({ labels: [{ name: 'mortarboard', score: 0.4 }] })).theme).toBe(
      'graduation',
    );
  });

  it('uses faces for people photos, and scenery wins on mixed pages', () => {
    expect(themeOf(insight({ faces: 4 })).theme).toBe('group');
    expect(themeOf(insight({ faces: 2 })).theme).toBe('couple');
    const page = [
      insight({ id: 'a', labels: [{ name: 'seashore', score: 0.7 }] }),
      insight({ id: 'b', faces: 2 }),
      insight({ id: 'c', labels: [{ name: 'sandbar', score: 0.6 }] }),
    ];
    expect(themeOfGroup(page).theme).toBe('beach');
  });
});

describe('CaptionWriter', () => {
  it('writes short captions that fit the theme and does not repeat itself', () => {
    const w = new CaptionWriter('general');
    const pages = ['a', 'b', 'c'].map((id) => [
      insight({ id, labels: [{ name: 'seashore', score: 0.8 }] }),
    ]);
    const captions = pages.map((p) => w.page(p));
    expect(new Set(captions).size).toBe(3);
    for (const c of captions) {
      expect(c.split(' ').length).toBeLessThanOrEqual(5);
      expect([
        'Sea, sand and us',
        'Salt air, sun-kissed',
        'Where the waves are',
        'Shoreline days',
        'Toes in the sand',
      ]).toContain(c);
    }
  });

  it('uses the occasion for people pages and the time of day when nothing is recognised', () => {
    expect(['Birthday smiles', 'Make a wish', 'Another trip around the sun']).toContain(
      new CaptionWriter('birthday').page([insight({ faces: 3 })]),
    );
    expect(['Evening glow', 'As the day winds down', 'Golden evenings']).toContain(
      new CaptionWriter().page([insight()]),
    );
  });

  it('gives the same caption for the same photos', () => {
    const p = [insight({ id: 'x', faces: 2 })];
    expect(new CaptionWriter().page(p)).toBe(new CaptionWriter().page(p));
  });

  it('labels single photos briefly, or leaves them blank when unsure', () => {
    const w = new CaptionWriter();
    expect(['Coffee', 'Brew time']).toContain(
      w.photo(insight({ labels: [{ name: 'espresso', score: 0.9 }] })),
    );
    expect(w.photo(insight())).toBe('');
  });
});

describe('detail line', () => {
  it('numbers days and names the time of day', () => {
    const day1 = new Date(2024, 6, 1, 9).getTime();
    expect(timeOfDay(day1)).toBe('morning');
    expect(detailLine(new Date(2024, 6, 2, 20).getTime(), day1, true)).toBe('Day 2 · Night');
    expect(detailLine(day1, day1, false)).toBe('Morning');
  });
});

describe('chapter stories', () => {
  const at = (d: number, h: number) => new Date(2026, 6, d, h).getTime();
  const photo = (id: string, t: number, labels: string[] = [], faces = 0) => ({
    id,
    takenAt: t,
    faces,
    labels: labels.map((name) => ({ name, score: 0.9 })),
    scene: null,
  });
  it('writes a few sentences about the day, the same every time', () => {
    const photos = [
      photo('a', at(1, 9), ['seashore', 'sandbar']),
      photo('b', at(1, 13), ['seashore']),
      photo('c', at(1, 22), ['espresso']),
    ];
    const input = { day: 1, days: 3, photos, occasion: 'birthday' as const, place: 'Goa' };
    const s = chapterStory(input);
    expect(s).toMatch(/^The birthday weekend began in Goa in the morning\./);
    expect(s.split(/\s+/).length).toBeLessThan(45);
    expect(chapterStory(input)).toBe(s);
    expect(chapterStory({ ...input, day: 3 })).toMatch(/^Day 3, the last one in Goa/);
    expect(chapterStory({ ...input, photos: [] })).toBe('');
  });
});
