import { describe, expect, it } from 'vitest';
import { getTheme, setTheme, toggleTheme } from './theme';

describe('theme', () => {
  it('starts dark and toggles on <html>', () => {
    expect(getTheme()).toBe('dark');
    toggleTheme();
    expect(getTheme()).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    setTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
