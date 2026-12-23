import { describe, expect, it } from 'vitest';
import { statusOf } from './everything.ts';

describe('module status', () => {
  it('is new, then ready, then saved', () => {
    expect(statusOf({}, 'post')).toBe('new');
    expect(statusOf({ post: true }, 'post')).toBe('ready');
    expect(statusOf({ post: false }, 'post')).toBe('saved');
  });
});
