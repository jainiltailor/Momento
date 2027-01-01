import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useMedia } from '../features/media/store.ts';
import { connectHistory, screenFor } from './history.ts';
import { useScreen } from './screens.ts';

const back = (state: unknown) => window.dispatchEvent(new PopStateEvent('popstate', { state }));

describe('Back and Forward', () => {
  let stop = () => {};
  beforeEach(() => {
    useScreen.setState({ screen: 'home' });
    stop = connectHistory();
  });
  afterEach(() => {
    stop();
    useMedia.setState({ items: [] });
  });

  it('adds an entry for each screen', () => {
    const before = window.history.length;
    useScreen.getState().go('library');
    expect(window.history.length).toBe(before + 1);
    expect(window.history.state).toEqual({ momento: 'library' });
    useScreen.getState().go('library');
    expect(window.history.length).toBe(before + 1);
  });

  it('goes back to the screen before, without adding an entry', () => {
    useMedia.setState({ items: [{ id: 'a' }] as never });
    useScreen.getState().go('stamps');
    const entries = window.history.length;
    back({ momento: 'create' });
    expect(useScreen.getState().screen).toBe('create');
    expect(window.history.length).toBe(entries);
  });

  it('closes an open window first', () => {
    useMedia.setState({ items: [{ id: 'a' }] as never });
    useScreen.getState().go('stamps');
    const d = document.createElement('dialog');
    d.setAttribute('open', '');
    d.close = () => d.removeAttribute('open');
    document.body.append(d);
    back({ momento: 'create' });
    expect(d.hasAttribute('open')).toBe(false);
    expect(useScreen.getState().screen).toBe('stamps');
    d.remove();
  });

  it('shows the upload page when the photos are gone', () => {
    expect(screenFor({ momento: 'journal' }, false)).toBe('library');
    expect(screenFor({ momento: 'journal' }, true)).toBe('journal');
    expect(screenFor(null, false)).toBe('home');
  });
});
