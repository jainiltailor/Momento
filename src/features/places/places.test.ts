import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dayOf, labelOf, timeOf, useNotes } from '../notes/store.ts';
import { nearestPlace, openCities, placeLine, suggestPlaces, type CityFile } from './lookup.ts';

const cities = openCities(
  JSON.parse(readFileSync('src/features/places/cities.json', 'utf8')) as CityFile,
);
const at = (lat: number, lon: number) => {
  const p = nearestPlace(cities, lat, lon);
  return p && [p.name, placeLine(p)].filter(Boolean).join(', ');
};

describe('the city for a photo', () => {
  it.each([
    [52.9534, -1.1496, 'Nottingham, England, United Kingdom'],
    [52.9115, -1.1855, 'Nottingham, England, United Kingdom'],
    [21.1702, 72.8311, 'Surat, Gujarat, India'],
    [51.5007, -0.1246, 'London, England, United Kingdom'],
    [51.556, -0.2796, 'London, England, United Kingdom'],
    [53.1376, -1.555, 'Matlock, England, United Kingdom'],
    [35.6595, 139.7005, 'Tokyo, Japan'],
    [1.2834, 103.8607, 'Singapore, Singapore'],
  ])('%f, %f is %s', (lat, lon, name) => expect(at(lat, lon)).toBe(name));

  it('says nothing at sea', () => {
    expect(at(35, -40)).toBeNull();
    expect(at(0, 180)).toBeNull();
  });
});

describe('suggestions while typing', () => {
  it('puts the best-known city first and ignores accents and case', () => {
    expect(suggestPlaces(cities, 'nott')[0]!.name).toBe('Nottingham');
    expect(suggestPlaces(cities, 'sao pau')[0]!.name).toBe('São Paulo');
    expect(suggestPlaces(cities, 'x')).toEqual([]);
  });
});

describe('what the user adds', () => {
  const photo = { takenAt: new Date(2026, 4, 3, 10).getTime(), dateSource: 'metadata' as const };
  const surat = { name: 'Surat', region: 'Gujarat', country: 'India' };

  it('wins over what the photo says, and can be taken back', () => {
    expect(labelOf(photo, undefined, surat).place).toBe('Surat');
    expect(labelOf(photo, { place: { name: 'Home', region: '', country: '' } }, surat).place).toBe(
      'Home',
    );
    expect(labelOf(photo, { place: { name: '', region: '', country: '' } }, surat).place).toBe('');
    expect(labelOf(photo, { place: undefined }, surat).place).toBe('Surat');
  });

  it('a new date changes the label and the order; no date stays blank', () => {
    expect(dayOf(photo)).toBe('2026-05-03');
    expect(labelOf(photo, { date: '2025-12-31' }).date).toEqual({
      day: 31,
      month: 'Dec',
      year: 2025,
    });
    expect(timeOf(photo, { date: '2025-12-31' })).toBeLessThan(photo.takenAt);
    expect(timeOf(photo, { date: '2026-05-03' })).toBe(photo.takenAt);
    expect(labelOf(photo, { date: '' }).date).toBeNull();
    expect(dayOf({ ...photo, dateSource: 'file' })).toBe('');
  });

  it('is set for several photos at once', () => {
    useNotes.getState().change(['a', 'b'], { place: surat });
    useNotes.getState().change(['b'], { date: '2026-01-01' });
    expect(useNotes.getState().byId.a).toEqual({ place: surat });
    expect(useNotes.getState().byId.b).toEqual({ place: surat, date: '2026-01-01' });
    useNotes.getState().reset();
  });
});
