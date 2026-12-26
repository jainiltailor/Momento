import { describe, expect, it } from 'vitest';
import { TEMPLATES, type ImageContext } from '../image/templates.ts';
import { applyOps } from './applyEdit.ts';
import { closestExample, parseEdit } from './parseEdit.ts';

const ctx: ImageContext = {
  ids: ['a', 'b'],
  aspects: [1, 1],
  title: 'Goa',
  subtitle: '',
  date: 'Jul 2024',
  place: 'Goa',
  occasion: 'trip',
  names: [],
  colors: ['#3a7bd5'],
  look: { mood: 'clean', strength: 0.6, brightness: 0, warmth: 0 },
  seed: 1,
};
const story = () => TEMPLATES.find((t) => t.id === 'duo')!.build(ctx);
const run = (text: string, page = story()) => applyOps([page], parseEdit(text).ops).pages[0]!;
const box = (p: ReturnType<typeof story>, id: string) => p.boxes?.find((b) => b.id === id);

/** Everyday requests, each with the op it should become. */
const UNDERSTOOD: Array<[string, string]> = [
  ['move the text down a bit', 'nudgeText'],
  ['move the title to the top', 'textPosition'],
  ['remove the date', 'removeSubtitle'],
  ['add a heart sticker', 'addSticker'],
  ['add emoji 🌴', 'addSticker'],
  ['remove the stickers', 'removeStickers'],
  ['swap the first two photos', 'swapPhotos'],
  ['use a different photo for the big one', 'replacePhoto'],
  ['rotate the photos less', 'tilt'],
  ['straighten the photos', 'tilt'],
  ['remove the white borders', 'frame'],
  ['more contrast', 'strength'],
  ['add confetti', 'ornament'],
  ['make it look like film', 'mood'],
  ['sepia', 'mood'],
  ['make it moody', 'brightness'],
  ['make it more minimal', 'art'],
  ['crop tighter on faces', 'zoomPhoto'],
  ['add the place Goa', 'subtitle'],
  ['put my name Riya', 'addText'],
  ['no gaps', 'gap'],
  ['make the gap bigger', 'gap'],
  ['add tape', 'tape'],
  ['put the text behind me', 'textBehind'],
  ['cut me out', 'cutout'],
  ['make the second photo bigger', 'growPhoto'],
  ['title all caps', 'textCase'],
  ['lowercase title', 'textCase'],
];

describe('describe a change understands everyday requests', () => {
  it.each(UNDERSTOOD)('"%s"', (text, type) => {
    const r = parseEdit(text);
    expect(r.unknown).toEqual([]);
    expect(r.ops[0]?.type).toBe(type);
  });

  it('no longer misreads moving, gaps or captions', () => {
    expect(parseEdit('move the title to the top').ops).toEqual([
      { type: 'textPosition', position: 'top' },
    ]);
    expect(parseEdit('make the gap bigger').ops[0]!.type).toBe('gap');
    expect(parseEdit('add a caption under each photo').ops).toEqual([]);
  });

  it('keeps the old requests working', () => {
    expect(parseEdit('change the title to Goa 2026').ops).toEqual([
      { type: 'title', value: 'Goa 2026' },
    ]);
    expect(parseEdit('add text "Sun and sand"').ops).toEqual([
      { type: 'addText', text: 'Sun and sand' },
    ]);
    expect(parseEdit('swap photo 2 and 4').ops).toEqual([{ type: 'swapPhotos', a: 2, b: 4 }]);
  });

  it('suggests the closest request it knows', () => {
    expect(closestExample('take off the dates')).toBe('remove the date');
    expect(closestExample('xyzzy')).toBeNull();
  });
});

describe('text edits change a story image\u2019s own words', () => {
  it('renames the title in place, with no second title', () => {
    const p = run('change the title to Goa 2026');
    expect(box(p, 'title')!.text).toBe('Goa 2026');
    expect(p.text).toBeUndefined();
  });

  it('colours, sizes and fonts the existing words', () => {
    const before = box(story(), 'title')!.size;
    expect(box(run('make the title white'), 'title')!.color).toBe('#ffffff');
    expect(box(run('bigger title'), 'title')!.size).toBeGreaterThan(before);
    expect(box(run('use a handwritten font'), 'title')!.font).toBe('script');
  });

  it('removes all the words with "no text"', () => {
    expect(run('no text').boxes).toEqual([]);
  });

  it('keeps moved and new words inside the safe zone', () => {
    for (const b of run('move the title to the top').boxes!)
      expect(b.y).toBeGreaterThanOrEqual(0.16);
    let p = story();
    for (let k = 0; k < 10; k++) p = run('move the text down', p);
    for (const b of p.boxes!) expect(b.y).toBeLessThanOrEqual(0.84);
    const added = run('add text "hello"');
    expect(added.boxes!.at(-1)!.y).toBeLessThanOrEqual(0.84);
  });

  it('keeps a page with no photos, such as a highlight cover', () => {
    const cover = TEMPLATES.find((t) => t.id === 'covers-icons')!.buildSet!(ctx)[0]!;
    expect(applyOps([cover], parseEdit('warmer').ops).pages).toHaveLength(1);
  });

  it('cuts out the main photo or puts the words behind it', () => {
    expect(run('cut me out').cells[0]).toMatchObject({
      subject: { bg: 'none' },
      outline: '#ffffff',
    });
    expect(run('put the text behind me').cells.some((c) => c.front)).toBe(true);
  });
});

describe('countdown and questions', () => {
  it('sets the countdown number and unit', () => {
    const page = TEMPLATES.find((t) => t.id === 'countdown')!.build(ctx);
    const p = applyOps([page], parseEdit('5 days to go').ops).pages[0]!;
    expect(p.boxes!.find((b) => b.id === 'num')!.text).toBe('5');
    expect(p.boxes!.find((b) => b.id === 'label')!.text).toBe('days to go');
    const one = applyOps([page], parseEdit('1 week left').ops).pages[0]!;
    expect(one.boxes!.find((b) => b.id === 'label')!.text).toBe('week to go');
  });
});
