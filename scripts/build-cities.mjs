// Builds src/features/places/cities.json: towns and cities of 5,000 people or
// more, from GeoNames (CC BY 4.0). Only needed to refresh the list; the result
// is in the repo.
//
//   npm i --no-save all-the-cities@3.1.0 cities.json@1.1.67
//   node scripts/build-cities.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const MIN_PEOPLE = 5000;

/** Long marks and dots are for linguists: "Sūrat" is "Surat" on a stamp. São Paulo keeps its tilde. */
const plain = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0304\u0323\u0324\u0331\u032e]/g, '')
    .normalize('NFC')
    .replace(/[\u02bb\u02bc\u02be\u02bf]/g, '’');

const cities = require('all-the-cities');
const admin = JSON.parse(await readFile(require.resolve('cities.json/admin1.json'), 'utf8'));
const regionName = new Map(admin.map((a) => [a.code, plain(a.name)]));

// PPLX is a part of a city: photos there should say the city.
const rows = cities
  .filter((c) => c.population >= MIN_PEOPLE && c.featureCode !== 'PPLX')
  .map((c) => ({
    name: plain(c.name),
    lat: Math.round(c.loc.coordinates[1] * 1000),
    lon: Math.round(c.loc.coordinates[0] * 1000),
    people: Math.max(1, Math.round(c.population / 1000)),
    region: `${c.country}.${c.adminCode}`,
  }))
  .sort((a, b) => a.lat - b.lat || a.lon - b.lon);

const regions = [...new Set(rows.map((r) => r.region))];
const at = new Map(regions.map((r, i) => [r, i]));
const out = {
  regions: regions.map((r) => `${r.split('.')[0]}|${regionName.get(r) ?? ''}`).join('\n'),
  names: rows.map((r) => r.name).join('\n'),
  lat: rows.map((r) => r.lat),
  lon: rows.map((r) => r.lon),
  people: rows.map((r) => r.people),
  region: rows.map((r) => at.get(r.region)),
};
const file = join(root, 'src/features/places/cities.json');
await writeFile(file, `${JSON.stringify(out)}\n`);
console.log(`${rows.length} places, ${regions.length} regions → ${file}`);
