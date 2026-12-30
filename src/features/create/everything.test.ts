import { describe, expect, it } from 'vitest';
import { MODULES, stampsFit, statusOf } from './everything.ts';

describe('module status', () => {
  it('is new, then ready, then saved', () => {
    expect(statusOf({}, 'post')).toBe('new');
    expect(statusOf({ post: true }, 'post')).toBe('ready');
    expect(statusOf({ post: false }, 'post')).toBe('saved');
  });
});

describe('download everything', () => {
  it('leaves 4K stamps out when they would not fit in one file', () => {
    const mb = 1024 * 1024;
    expect(stampsFit(40, 160 * mb, 4 * mb)).toBe(true);
    expect(stampsFit(41, 160 * mb, 4 * mb)).toBe(false);
  });
  it('has six modules', () => {
    expect(MODULES.map((m) => m.id)).toEqual([
      'story',
      'image',
      'album',
      'post',
      'stamps',
      'journal',
    ]);
  });
});
