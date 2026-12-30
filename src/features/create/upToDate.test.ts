import { afterEach, describe, expect, it } from 'vitest';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { changeSince, compare, noteMade, useMade } from './upToDate.ts';

const item = (id: string, more: Partial<MediaItem> = {}) =>
  ({ id, kind: 'image', status: 'ready', ...more }) as MediaItem;

afterEach(() => {
  useMedia.setState({ items: [], pending: 0 });
  useUnsaved.setState({ pending: {} });
  useMade.setState({ from: {}, busy: {} });
});

describe('photos added after making', () => {
  it('counts what came and went', () => {
    expect(compare(['a', 'b'], ['b', 'a'])).toBeNull();
    expect(compare(['a', 'b'], ['a', 'b', 'c'])).toEqual({ added: ['c'], removed: 0 });
    expect(compare(['a', 'b'], ['b', 'c'])).toEqual({ added: ['c'], removed: 1 });
  });
  it('notices new photos once they are read, and only for what was made', () => {
    useMedia.setState({ items: [item('a'), item('b')] });
    noteMade('post');
    useUnsaved.getState().mark('post', false);
    expect(changeSince('post')).toBeNull();
    useMedia.setState({ items: [item('a'), item('b'), item('c')], pending: 1 });
    expect(changeSince('post')).toBeNull();
    useMedia.setState({ pending: 0 });
    expect(changeSince('post')?.added).toEqual(['c']);
    expect(changeSince('album')).toBeNull();
    noteMade('post');
    expect(changeSince('post')).toBeNull();
  });
  it('marks saved stamps and journal as not saved, as their files lack the new photos', () => {
    useMedia.setState({ items: [item('a')] });
    useUnsaved.getState().mark('stamps', false);
    useMedia.setState({ items: [item('a'), item('b')] });
    expect(useUnsaved.getState().pending).toEqual({ stamps: true });
  });
});
