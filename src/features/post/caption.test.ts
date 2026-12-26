import { describe, expect, it } from 'vitest';
import { captionFile, postCaption, slideCaptions } from './caption.ts';

describe('post captions', () => {
  it('writes three options and up to five hashtags from themes and context', () => {
    const c = postCaption(
      ['beach', 'beach', 'sunset', 'general'],
      {
        title: "Riya's 21st",
        occasion: 'birthday',
        place: 'Goa',
        year: '2026',
      },
      8,
    );
    expect(c.options).toHaveLength(3);
    expect(c.options[0]).toBe("Riya's 21st 🌊");
    expect(c.options[1]).toBe("Riya's 21st. Salt in the air and sand everywhere. Goa, 2026.");
    expect(c.options[2]).toContain('photo dump');
    expect(c.hashtags).toEqual(['#goa', '#birthday', '#beachdays', '#goldenhour', '#photodump']);
  });

  it('works with nothing known', () => {
    const c = postCaption([], { title: '', occasion: 'general', place: null, year: null }, 1);
    expect(c.options[0]).toBe('A few favourites ✨');
    expect(c.hashtags).toEqual([]);
  });
});

describe('captions for each slide', () => {
  it('leads with the title, then says what each slide shows without repeating', () => {
    const hints = {
      title: "Riya's 21st",
      occasion: 'birthday' as const,
      place: 'Goa',
      year: '2026',
    };
    const lines = slideCaptions(
      [['beach'], ['beach'], ['beach', 'sunset'], ['general'], ['general']],
      hints,
    );
    expect(lines[0]).toBe("Riya's 21st · Goa 2026");
    expect(lines[1]).toMatch(/salt in the air/i);
    expect(lines[2]).toMatch(/golden hour/i);
    expect(new Set(lines).size).toBe(lines.length);
    const file = captionFile('Caption', ['#goa'], lines);
    expect(file).toContain('Captions for each slide:');
    expect(file).toContain('5. ');
  });
});
