// Fetch the Disney+ id → IMDb id list from Wikidata and save it with the
// extension (src/data/wikidata-disney.json):
//
//   pnpm wikidata
//
// Run before a release; commit the result. The extension never contacts
// Wikidata itself: the list ships with it (no permission, nothing sent).
// Wikidata's data is CC0 (public domain).
//
// Property P13902 "Disney+ browse ID" holds "entity-<uuid>": the same id the
// Disney+ cards carry (data-item-id). P345 is the IMDb id. A Disney+ id with
// more than one IMDb id is left out (ambiguous: better to let the matcher decide).

import { writeFileSync } from 'node:fs';

const QUERY = `SELECT ?v ?imdb WHERE { ?item wdt:P13902 ?v . ?item wdt:P345 ?imdb . }`;
const OUTPUT = 'src/data/wikidata-disney.json';

const res = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(QUERY)}`, {
  headers: {
    Accept: 'application/sparql-results+json',
    // Wikidata asks automated clients to identify themselves.
    'User-Agent':
      'worth-the-watch-build/1.0 (browser extension; github.com/Wout-1212/worth-the-watch)',
  },
});
if (!res.ok) {
  console.error(`Wikidata answered HTTP ${res.status}; nothing written.`);
  process.exit(1);
}
const rows = (await res.json()).results.bindings;

const byId = new Map();
for (const row of rows) {
  const id = /^entity-([0-9a-f-]{36})$/i.exec(row.v.value)?.[1]?.toLowerCase();
  const tconst = /^tt\d{7,}$/.test(row.imdb.value) ? row.imdb.value : null;
  if (!id || !tconst) continue;
  const set = byId.get(id) ?? new Set();
  set.add(tconst);
  byId.set(id, set);
}
const map = Object.fromEntries(
  [...byId]
    .filter(([, set]) => set.size === 1)
    .map(([id, set]) => [id, [...set][0]])
    .sort(([a], [b]) => (a < b ? -1 : 1)),
);
const ambiguous = [...byId.values()].filter((s) => s.size > 1).length;

writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      source: 'Wikidata (CC0), P13902 Disney+ browse ID → P345 IMDb ID',
      fetched: new Date().toISOString().slice(0, 10),
      map,
    },
    null,
    0,
  ) + '\n',
);
console.log(`${OUTPUT}: ${Object.keys(map).length} Disney+ ids (${ambiguous} ambiguous left out)`);
