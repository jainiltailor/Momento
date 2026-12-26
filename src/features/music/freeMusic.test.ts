import { describe, expect, it } from 'vitest';
import { freeMusicLinks, musicQuery } from './freeMusic';

describe('free music links', () => {
  it('searches by mood and pace', () => {
    expect(musicQuery('Happy', 'Upbeat')).toBe('happy upbeat');
    expect(musicQuery('Chill', 'Medium')).toBe('chill');
    const links = freeMusicLinks('Travel', 'Slow');
    expect(links.map((l) => l.name)).toEqual([
      'Pixabay Music',
      'Free Music Archive',
      'YouTube Audio Library',
    ]);
    expect(links[0]!.url).toBe('https://pixabay.com/music/search/travel%20slow/');
    expect(links.every((l) => l.url.startsWith('https://'))).toBe(true);
  });
});
