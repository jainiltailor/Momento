import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast, useToasts } from './toast.ts';

describe('toasts', () => {
  afterEach(() => {
    vi.useRealTimers();
    useToasts.setState({ toasts: [] });
  });

  it('shows at most three and clears each one after a few seconds', () => {
    vi.useFakeTimers();
    for (const t of ['a', 'b', 'c', 'd']) toast(t);
    expect(useToasts.getState().toasts.map((t) => t.text)).toEqual(['b', 'c', 'd']);
    vi.advanceTimersByTime(4000);
    expect(useToasts.getState().toasts).toEqual([]);
  });
});
