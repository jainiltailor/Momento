import { describe, expect, it, vi } from 'vitest';
import { installMemoryShedding, onShed, shedMemory } from './memory';

describe('memory shedding', () => {
  it('runs every registered freer, and keeps going past a failure', async () => {
    const a = vi.fn();
    const b = vi.fn(() => {
      throw new Error('x');
    });
    const c = vi.fn(async () => {});
    const offA = onShed(a);
    const offB = onShed(b);
    const offC = onShed(c);
    await shedMemory();
    expect(a).toHaveBeenCalledOnce();
    expect(c).toHaveBeenCalledOnce();
    offA();
    offB();
    offC();
  });

  it('frees memory when a file picker is about to open', async () => {
    installMemoryShedding();
    const fn = vi.fn();
    const off = onShed(fn);
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'file';
    label.append(input, document.createElement('span'));
    document.body.append(label);
    (label.lastChild as HTMLElement).click();
    await Promise.resolve();
    expect(fn).toHaveBeenCalled();
    off();
    label.remove();
  });
});
