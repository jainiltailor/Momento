import { describe, expect, it } from 'vitest';
import { dateRangeLabel, parseContext } from './context.ts';

describe('parseContext', () => {
  it('reads a birthday with a name, age and place', () => {
    const c = parseContext("Riya's 21st birthday weekend in Goa with the whole gang, 2026");
    expect(c.occasion).toBe('birthday');
    expect(c.names).toEqual(['Riya']);
    expect(c.place).toBe('Goa');
    expect(c.year).toBe('2026');
    expect(c.title).toBe("Riya's 21st");
    expect(c.subtitle).toBe('Goa · 2026');
    expect(c.mood).toBe('vibrant');
  });

  it('keeps short texts as the title', () => {
    const c = parseContext('graduation 2026');
    expect(c.occasion).toBe('graduation');
    expect(c.title).toBe('Graduation 2026');
    expect(c.subtitle).toBe('');
  });

  it('recognises weddings and Indian festivals', () => {
    expect(parseContext('Priya and Arjun sangeet and wedding in Udaipur').occasion).toBe('wedding');
    expect(parseContext('Priya and Arjun sangeet and wedding in Udaipur').title).toBe(
      'Priya & Arjun',
    );
    const diwali = parseContext('Diwali at home with family and cousins 2025');
    expect(diwali.occasion).toBe('festival');
    expect(diwali.title).toBe('Diwali 2025');
  });

  it('makes trip titles from the place', () => {
    const c = parseContext('Our week long road trip around Scottish Highlands with friends');
    expect(c.occasion).toBe('trip');
    expect(c.place).toBe('Scottish Highlands');
    expect(c.title).toBe('Scottish Highlands Diaries');
  });

  it('falls back to general with no text', () => {
    expect(parseContext('')).toMatchObject({ occasion: 'general', title: '', subtitle: '' });
  });
});

describe('dateRangeLabel', () => {
  it('describes a range of capture dates', () => {
    expect(dateRangeLabel([Date.UTC(2024, 6, 1), Date.UTC(2024, 6, 9)])).toBe('July 2024');
    expect(dateRangeLabel([Date.UTC(2024, 5, 1), Date.UTC(2024, 7, 9)])).toBe('Jun – Aug 2024');
    expect(dateRangeLabel([])).toBe('');
  });
});
