import { describe, expect, it } from 'vitest';
import { postCaption } from './caption.ts';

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
