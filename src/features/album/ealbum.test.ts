import { describe, expect, it } from 'vitest';
import { eAlbumHtml } from './ealbum.ts';

describe('e-album file', () => {
  const html = eAlbumHtml({
    title: 'Goa <2026>',
    pages: [
      'data:image/jpeg;base64,AAA',
      'data:image/jpeg;base64,BBB',
      'data:image/jpeg;base64,CCC',
    ],
    aspect: 0.707,
    music: { url: 'data:audio/mpeg;base64,SONG', start: 12.5 },
  });

  it('is one page with everything inside: pages, song and code, no links out', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('data:image/jpeg;base64,BBB');
    expect(html).toContain('"start":12.5');
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|https?:\/\//);
  });

  it('escapes the title', () => {
    expect(html).toContain('<title>Goa &lt;2026&gt;</title>');
  });

  it('works without a song', () => {
    const plain = eAlbumHtml({ title: 'x', pages: ['data:a'], aspect: 1 });
    expect(plain).toContain('var MUSIC = null;');
  });
});
