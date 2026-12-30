import { describe, expect, it } from 'vitest';
import { chaptersInOrder } from '../books/chapters.ts';
import { labelOf } from '../notes/store.ts';
import { clearlyAt, placeOf, readSpots, spokenName } from './exact.ts';
import { openCities } from './lookup.ts';

// Shortened answers from Wikipedia, 30 Dec 2026.
const page = (
  title: string,
  lat: number,
  lon: number,
  description: string,
  length: number,
  type?: string,
  index?: number,
) => ({ title, description, length, index, coordinates: [{ lat, lon, type }] });
const WESTMINSTER = {
  query: {
    pages: [
      page(
        'House of Commons of the United Kingdom',
        51.49988889,
        -0.12466667,
        'Lower house of the UK Parliament',
        163123,
      ),
      page(
        'Palace of Westminster',
        51.49916667,
        -0.12472222,
        'Meeting place of the UK Parliament',
        128172,
        'landmark',
      ),
      page(
        '2017 Westminster attack',
        51.50083333,
        -0.12194444,
        'Terrorist attack in London',
        87476,
        'event',
      ),
      page('Big Ben', 51.5007, -0.1245, 'Clock tower in London, England', 71982, 'landmark'),
      page(
        'Westminster Bridge',
        51.50083333,
        -0.12194444,
        'Bridge over the River Thames in London',
        37268,
        'landmark',
      ),
      page(
        'Statue of Jan Smuts, Parliament Square',
        51.50087,
        -0.1269,
        'Sculpture by Jacob Epstein in London',
        6229,
        'landmark',
      ),
      { title: 'No coordinates', length: 9 },
    ],
  },
};
const SURAT = {
  query: {
    pages: [
      page(
        'Gopi Talav',
        21.18858333,
        72.82938889,
        'Lake in Surat, Gujarat, India',
        12960,
        'waterbody',
      ),
      page('1837 Surat fire', 21.20083333, 72.82388889, 'Fire in British India', 7875, 'event'),
    ],
  },
};
const cities = openCities({
  regions: 'GB|England\nIN|Gujarat',
  names: 'Surat\nLondon',
  lat: [21196, 51508],
  lon: [72830, -126],
  people: [4500, 8900],
  region: [1, 0],
});

describe('exact places', () => {
  it('puts the well-known landmark by the photo first, without events and institutions', () => {
    const spots = readSpots(WESTMINSTER, { lat: 51.501, lon: -0.124 });
    expect(spots[0]!.name).toBe('Big Ben');
    expect(spots.map((s) => s.name)).not.toContain('2017 Westminster attack');
    expect(spots.map((s) => s.name)).not.toContain('House of Commons of the United Kingdom');
    expect(clearlyAt(spots)?.name).toBe('Big Ben');
  });
  it('keeps the city when the landmark is too far to be sure', () => {
    const spots = readSpots(SURAT, { lat: 21.1959, lon: 72.8302 });
    expect(spots.map((s) => s.name)).toEqual(['Gopi Talav']);
    expect(clearlyAt(spots)).toBeNull();
  });
  it('keeps the order of a search by name', () => {
    const found = readSpots(
      {
        query: {
          pages: [
            page('London', 51.507, -0.1275, 'Capital of England', 213119, undefined, 4),
            page(
              'London Eye',
              51.5033,
              -0.1194,
              'Observation wheel in London',
              41442,
              'landmark',
              1,
            ),
          ],
        },
      },
      null,
    );
    expect(found.map((s) => s.name)).toEqual(['London Eye', 'London']);
  });
  it('names places as people say them, inside their city', () => {
    expect(spokenName('Tower Hotel, London', ['London'])).toBe('Tower Hotel');
    expect(spokenName('White Tower (Tower of London)', ['London'])).toBe('White Tower');
    expect(spokenName('Red Lion, Westminster', ['London'])).toBe('Red Lion, Westminster');
    const spot = readSpots(WESTMINSTER, { lat: 51.501, lon: -0.124 })[0]!;
    expect(placeOf(spot, cities)).toEqual({
      name: 'Big Ben',
      city: 'London',
      region: 'England',
      country: 'United Kingdom',
    });
  });
  it('prints the landmark, and files the photo under its city', () => {
    const item = { takenAt: 0, dateSource: 'file' as const };
    const at = (name: string) =>
      labelOf(item, {
        place: { name, city: 'London', region: 'England', country: 'United Kingdom' },
      });
    expect(at('Big Ben').place).toBe('Big Ben');
    const photos = ['Big Ben', 'London Eye', 'Tower Bridge'].map((n) => ({
      id: n,
      label: at(n),
      aspect: 1,
      score: 1,
    }));
    const chapters = chaptersInOrder(photos);
    expect(chapters.map((c) => [c.title, c.photos.length])).toEqual([['London', 3]]);
  });
});
