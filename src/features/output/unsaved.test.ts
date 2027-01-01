import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useMedia } from '../media/store.ts';
import { useLeaveWarning } from './unsaved.ts';

const leave = () => {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

describe('leaving the page', () => {
  afterEach(() => useMedia.setState({ items: [] }));

  it('asks first while photos are loaded, and not before', () => {
    const { unmount } = renderHook(() => useLeaveWarning());
    expect(leave()).toBe(false);
    unmount();
    useMedia.setState({ items: [{ id: 'a' }] as never });
    renderHook(() => useLeaveWarning());
    expect(leave()).toBe(true);
  });
});
