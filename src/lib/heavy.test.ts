import { describe, expect, it } from 'vitest';
import { heavyBusy, runHeavy } from './heavy';

describe('runHeavy', () => {
  it('runs jobs one after another and says when one waits', async () => {
    const order: string[] = [];
    let release!: () => void;
    const first = runHeavy(
      () =>
        new Promise<void>((r) => {
          order.push('a start');
          release = () => {
            order.push('a end');
            r();
          };
        }),
    );
    let waited = false;
    const second = runHeavy(
      async () => {
        order.push('b');
      },
      () => (waited = true),
    );
    await Promise.resolve();
    expect(waited).toBe(true);
    expect(heavyBusy()).toBe(true);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['a start', 'a end', 'b']);
    expect(heavyBusy()).toBe(false);
  });

  it('keeps going after a job fails', async () => {
    await expect(runHeavy(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(runHeavy(async () => 2)).resolves.toBe(2);
  });
});
