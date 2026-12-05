// Fetch the streaming-service id → IMDb id lists from Wikidata and save them
// with the extension (src/data/wikidata-<service>.json):
//
//   pnpm wikidata
//
// Run before a release; commit the result. The extension never contacts
// Wikidata itself: the lists ship with it (no permission, nothing sent).
// Wikidata's data is CC0 (public domain).
//
// Disney+: P13902 "Disney+ browse ID" holds "entity-<uuid>": the same id the
// Disney+ cards carry (data-item-id).
// Netflix: P1874 "Netflix ID" holds the number in netflix.com/title/<id>, the
// same number as in the /watch/<id> links on the tiles.
// P345 is the IMDb id. An id with more than one IMDb id is left out
// (ambiguous: better to let the matcher decide).

import { writeFileSync } from 'node:fs';

const SERVICES = [
  {
    name: 'disney',
    property: 'P13902',
    label: 'Disney+ browse ID',
    // "entity-<uuid>" → the uuid, lower-case
    parse: (v) => /^entity-([0-9a-f-]{36})$/i.exec(v)?.[1]?.toLowerCase() ?? null,
  },
  {
    name: 'netflix',
    property: 'P1874',
    label: 'Netflix ID',
    parse: (v) => (/^\d{3,}$/.test(v) ? v : null),
  },
];

async function fetchService({ name, property, label, parse }) {
  const query = `SELECT ?v ?imdb WHERE { ?item wdt:${property} ?v . ?item wdt:P345 ?imdb . }`;
  const res = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, {
    headers: {
      Accept: 'application/sparql-results+json',
      // Wikidata asks automated clients to identify themselves.
      'User-Agent':
        'worth-the-watch-build/1.0 (browser extension; github.com/Wout-1212/worth-the-watch)',
    },
  });
  if (!res.ok) {
    console.error(`${name}: Wikidata answered HTTP ${res.status}; nothing written.`);
    return false;
  }
  const rows = (await res.json()).results.bindings;

  const byId = new Map();
  for (const row of rows) {
    const id = parse(row.v.value);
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

  const output = `src/data/wikidata-${name}.json`;
  writeFileSync(
    output,
    JSON.stringify(
      {
        source: `Wikidata (CC0), ${property} ${label} → P345 IMDb ID`,
        fetched: new Date().toISOString().slice(0, 10),
        map,
      },
      null,
      0,
    ) + '\n',
  );
  console.log(`${output}: ${Object.keys(map).length} ids (${ambiguous} ambiguous left out)`);
  return true;
}

let ok = true;
for (const service of SERVICES) ok = (await fetchService(service)) && ok;
if (!ok) process.exit(1);
