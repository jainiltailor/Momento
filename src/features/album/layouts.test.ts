import { describe, expect, it } from 'vitest';
import type { PhotoInfo } from '../post/layouts.ts';
import {
  buildAlbumRecipes,
  moments,
  paginate,
  patternForPages,
  type AlbumOptions,
} from './layouts.ts';

const H = 3600e3;
const day = (d: number, h: number) => Date.UTC(2024, 6, d, h);
const photos: PhotoInfo[] = [
  ...Array.from(
    { length: 7 },
    (_, i) =>
      ({
        id: `d1-${i}`,
        orientation: i % 2 ? 'portrait' : 'landscape',
        takenAt: day(1, 9) + i * 0.2 * H,
        score: 50 + i,
      }) as PhotoInfo,
  ),
  ...Array.from(
    { length: 5 },
    (_, i) =>
      ({
        id: `d2-${i}`,
        orientation: 'landscape',
        takenAt: day(2, 15) + i * 0.1 * H,
        score: 40 + i,
      }) as PhotoInfo,
  ),
  { id: 'd3-0', orientation: 'square', takenAt: day(3, 20), score: 99 },
];

const opts = (o: Partial<AlbumOptions> = {}): AlbumOptions => ({
  style: 'classic',
  size: 'a4',
  orientation: 'portrait',
  pages: 'auto',
  captions: 'dates',
  // Special pages are tested in special.test.ts.
  extras: false,
  theme: 'cream',
  title: 'Goa Diaries',
  subtitle: 'July 2024',
  ...o,
});

const ids = (pages: { cells: { itemId: string }[] }[]) =>
  pages.flatMap((p) => p.cells.map((c) => c.itemId));

describe('album layouts', () => {
  it('groups photos into moments by day and time gap', () => {
    expect(moments(photos).map((g) => g.length)).toEqual([7, 5, 1]);
  });

  it('paginates without mixing days or stranding a single photo', () => {
    const pages = paginate(photos, [2], 3);
    expect(pages.map((p) => p.length)).toEqual([2, 2, 3, 2, 3, 1]);
    for (const p of pages) expect(new Set(p.map((x) => x.id.slice(0, 2))).size).toBe(1);
  });

  it('scales the density to hit a page count', () => {
    expect(patternForPages(40, 22, 3)).toEqual([2]);
    const mixed = patternForPages(30, 22, 3);
    expect(mixed.every((n) => n === 1 || n === 2)).toBe(true);
  });

  it('builds three variations with cover, content and end pages, using every photo', () => {
    for (const style of ['classic', 'collage', 'magazine'] as const) {
      const recipes = buildAlbumRecipes(photos, opts({ style }));
      expect(recipes.map((r) => r.name)).toEqual(['Balanced', 'Airy', 'Rich']);
      for (const r of recipes) {
        expect(r.pages[0]!.text?.title).toBe('Goa Diaries');
        const content = r.pages.slice(1, -1);
        expect(new Set(ids(content))).toEqual(new Set(photos.map((p) => p.id)));
        for (const p of r.pages)
          for (const c of p.cells) expect(c.y + c.h).toBeLessThanOrEqual(1.2);
      }
      expect(recipes[1]!.pages.length).toBeGreaterThanOrEqual(recipes[2]!.pages.length);
    }
  });

  it('adds a date line where each day starts (classic) and dates on polaroids (collage)', () => {
    const [classic] = buildAlbumRecipes(photos, opts());
    const captions = classic!.pages
      .slice(1, -1)
      .filter((p) => p.text?.title)
      .map((p) => p.text!.title);
    expect(captions).toEqual(['Monday, 1 July', 'Tuesday, 2 July', 'Wednesday, 3 July']);
    const [collage] = buildAlbumRecipes(photos, opts({ style: 'collage' }));
    expect(collage!.pages[1]!.cells[0]!.caption).toBe('1 Jul');
    expect(
      buildAlbumRecipes(photos, opts({ captions: 'none' }))[0]!
        .pages.slice(1, -1)
        .some((p) => p.text),
    ).toBe(false);
  });

  it('lays out landscape pages too', () => {
    const [r] = buildAlbumRecipes(photos, opts({ orientation: 'landscape', style: 'magazine' }));
    expect(new Set(ids(r!.pages.slice(1, -1)))).toEqual(new Set(photos.map((p) => p.id)));
  });

  it('writes smart captions on every page from what the photos show, with the day', () => {
    const insights = new Map(
      photos.map((p) => [
        p.id,
        {
          id: p.id,
          takenAt: p.takenAt,
          faces: 0,
          labels: p.id.startsWith('d1') ? [{ name: 'seashore', score: 0.8 }] : null,
          scene: null,
        },
      ]),
    );
    const [classic] = buildAlbumRecipes(photos, opts({ captions: 'smart', insights }));
    const content = classic!.pages.slice(1, -1);
    expect(content.every((p) => p.text?.title)).toBe(true);
    const beachPages = content.filter((p) => p.cells.some((c) => c.itemId.startsWith('d1')));
    for (const p of beachPages) {
      expect([
        'Sea, sand and us',
        'Salt air, sun-kissed',
        'Where the waves are',
        'Shoreline days',
        'Toes in the sand',
      ]).toContain(p.text!.title);
    }
    expect(content[0]!.text!.subtitle).toBe('Monday, 1 July');
    // Captions sit in a band below the photos, not over them.
    for (const p of content) for (const c of p.cells) expect(c.y + c.h).toBeLessThanOrEqual(0.851);
    expect(content.map((p) => p.pageNumber)).toEqual(content.map((_, i) => i + 2));
  });

  it('roughly follows a requested page count', () => {
    const many = Array.from(
      { length: 60 },
      (_, i) =>
        ({
          id: `p${i}`,
          orientation: 'landscape',
          takenAt: day(1, 0) + i * 60e3,
          score: 50,
        }) as PhotoInfo,
    );
    const [balanced] = buildAlbumRecipes(many, opts({ pages: 30 }));
    expect(balanced!.pages.length).toBeGreaterThanOrEqual(26);
    expect(balanced!.pages.length).toBeLessThanOrEqual(34);
  });
});

describe('photo shapes', () => {
  it('varies shapes on classic pages, keeps full-bleed photos rectangular', async () => {
    const { shapeCells } = await import('./layouts.ts');
    const cell = (id: string, x: number, y: number, w: number, h: number) => ({
      itemId: id,
      x,
      y,
      w,
      h,
      frame: 'shadow' as const,
    });
    const bleed = shapeCells('magazine', [cell('a', 0, 0, 1, 1)], 0.7);
    expect(bleed[0]!.shape).toBeUndefined();
    const kinds = new Set<string>();
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const [c] = shapeCells('classic', [cell(id, 0.1, 0.1, 0.8, 0.7)], 0.7);
      kinds.add(c!.shape ?? (c!.corners ? 'corners' : 'rect'));
    }
    expect(kinds.size).toBeGreaterThanOrEqual(2);
    // A round inset is square on the page and stays inside its slot.
    const three = [
      cell('x0', 0, 0, 1, 0.5),
      cell('x1', 0, 0.5, 0.5, 0.35),
      cell('x2', 0.5, 0.5, 0.5, 0.35),
    ];
    for (const id of ['k', 'm', 'n', 'p']) {
      const out = shapeCells(
        'classic',
        three.map((c, i) => ({ ...c, itemId: `${id}${i}` })),
        0.7,
      );
      const round = out.find((c) => c.shape === 'circle');
      if (round) {
        expect(round.w * 0.7).toBeCloseTo(round.h);
        expect(round.y).toBeGreaterThanOrEqual(0.5 - 1e-9);
      }
    }
  });
});

describe('album designs, chapters and spreads', () => {
  it('applies a design: paper, ornament, stamp text and its photo shapes', () => {
    const [r] = buildAlbumRecipes(photos, opts({ design: 'travel', subtitle: 'Goa · 2026' }));
    const inner = r!.pages[1]!;
    expect(inner.background).toBe('#efe4cf');
    expect(inner.ornament).toBe('stamp');
    expect(inner.stampText).toBe('GOA · 2026');
    expect(r!.pages.flatMap((p) => p.cells).some((c) => c.corners)).toBe(true);
    const [film] = buildAlbumRecipes(photos, opts({ design: 'film', style: 'magazine' }));
    expect(film!.pages[1]!.margin).toBeGreaterThanOrEqual(0.1);
  });

  it('adds a divider page for each day when chapters are on', () => {
    const [plain] = buildAlbumRecipes(photos, opts());
    const [withChapters] = buildAlbumRecipes(photos, opts({ chapters: true }));
    const dividers = withChapters!.pages.filter((p) => p.text?.title.startsWith('Day '));
    expect(dividers.map((d) => d.text!.title)).toEqual(['Day 1', 'Day 2', 'Day 3']);
    expect(withChapters!.pages.length).toBe(plain!.pages.length + 3);
    expect(dividers.every((d) => d.cells[0]!.shape === 'circle')).toBe(true);
  });

  it('runs a strong landscape photo across two facing pages, starting on a left page', () => {
    const wide: PhotoInfo[] = photos.map((p) =>
      p.id === 'd3-0' ? { ...p, orientation: 'landscape' as const } : p,
    );
    for (const seedOpts of [opts(), opts({ style: 'magazine' })]) {
      const recipes = buildAlbumRecipes(wide, seedOpts);
      for (const r of recipes) {
        r.pages.forEach((p, i) => {
          const c = p.cells[0];
          if (c && c.w === 2 && c.x === 0) {
            expect((i + 1) % 2).toBe(0); // page numbers count the cover as 1
            expect(r.pages[i + 1]!.cells[0]!.x).toBe(-1);
          }
        });
      }
    }
  });
});

describe('people chapters', () => {
  it('gives each person a chapter of their photos, each photo once, then everyone else', () => {
    const [album] = buildAlbumRecipes(
      photos,
      opts({
        people: [
          { name: 'Riya', ids: ['d1-0', 'd1-1', 'd2-0'] },
          { name: 'Arjun', ids: ['d1-1', 'd2-1', 'd2-2'] },
        ],
      }),
    );
    const titles = album!.pages.map((p) => p.text?.title ?? '');
    const riya = titles.indexOf('Riya');
    const arjun = titles.indexOf('Arjun');
    const rest = titles.indexOf('Everyone else');
    expect(riya).toBeGreaterThan(0);
    expect(arjun).toBeGreaterThan(riya);
    expect(rest).toBeGreaterThan(arjun);
    expect(album!.pages[riya]!.text!.subtitle).toBe('3 photos');
    // d1-1 is in both lists but only shows in Riya's chapter.
    expect(album!.pages[arjun]!.text!.subtitle).toBe('2 photos');
    const inner = album!.pages
      .slice(1, -1)
      .flatMap((p, i) => ([riya, arjun, rest].includes(i + 1) ? [] : p.cells.map((c) => c.itemId)));
    expect(new Set(inner).size).toBe(inner.length);
  });
});
