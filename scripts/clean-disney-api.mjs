// Turn a recording of Disney+'s own data (raw/disney-api.json, made with the
// snippet in docs/ADAPTERS.md) into a small sample that is safe to commit:
//
//   node scripts/clean-disney-api.mjs
//   → tests/fixtures/disney/explore-sample.json
//
// Keeps only the catalogue responses (explore …/page, …/set, …/search) and,
// per title, only what the adapter reads: id, title, start year, runtime and
// the type. Drops everything personal: "userState" (your progress), the
// Continue-watching row, personalisation ids, and the opaque `infoBlock`,
// which is replaced by a minimal one that only states the type
// ("urn:ds:cmp:eva:movie/<id>", base64), the way the adapter decodes it.

import { readFileSync, writeFileSync } from 'node:fs';

const INPUT = 'tests/fixtures/disney/raw/disney-api.json';
const OUTPUT = 'tests/fixtures/disney/explore-sample.json';
const CATALOGUE = /\/explore\/v1\.\d+\/(page|set|search)\b/;
const DROP_KEYS =
  /^(artwork|videoArtwork|description|personalization|badging|badges|images?|prompt|itemPrompt|purposefulColors|networkAttribution|refreshId|infoBlock|actions|params|cursorPagination|containers?Info)$/;

const TITLE_KINDS = new Set(['movie', 'series', 'episode', 'event']);
/** Title items have a bare id; a details page's own id starts with "entity-". */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const kindOf = (infoBlock) =>
  /urn:ds:cmp:eva:([a-z_]+)\//.exec(Buffer.from(infoBlock ?? '', 'base64').toString('latin1'))?.[1];

/** A title item, reduced to what the adapter reads. */
function cleanItem(item) {
  const kind = kindOf(item.infoBlock);
  const v = item.visuals ?? {};
  const year = v.metastringParts?.releaseYearRange?.startYear;
  return {
    type: item.type,
    id: item.id,
    infoBlock: Buffer.from(`urn:ds:cmp:eva:${kind ?? 'unknown'}/${item.id}`).toString('base64'),
    visuals: {
      title: v.title,
      ...(year && { metastringParts: { releaseYearRange: { startYear: year } } }),
      ...(v.durationMs && { durationMs: v.durationMs }),
      ...(v.episodeTitle && {
        episodeTitle: v.episodeTitle,
        seasonNumber: v.seasonNumber,
        episodeNumber: v.episodeNumber,
      }),
    },
  };
}

/** Continue watching: the one kind of row that mixes episodes with films/series. */
function isContinueWatching(node) {
  if (!Array.isArray(node.items)) return false;
  const kinds = new Set(node.items.map((i) => kindOf(i.infoBlock)).filter(Boolean));
  return kinds.has('episode') && kinds.size > 1;
}

let titles = 0;
let droppedRows = 0;
function clean(node, depth = 0) {
  if (depth > 40 || node === null || typeof node !== 'object') return node;
  if (Array.isArray(node))
    return node.map((n) => clean(n, depth + 1)).filter((n) => n !== undefined);
  if (isContinueWatching(node)) {
    droppedRows++;
    return undefined;
  }
  // A title (film, series, episode, sports event). Rows also have an id,
  // infoBlock and visuals, but their infoBlock names something else.
  if (
    typeof node.id === 'string' &&
    UUID.test(node.id) &&
    TITLE_KINDS.has(kindOf(node.infoBlock))
  ) {
    titles++;
    return cleanItem(node);
  }
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (DROP_KEYS.test(key)) continue;
    const cleaned = clean(value, depth + 1);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  // A detail page ("entity-<uuid>"): keep which film or series it's about.
  const subject = /^entity-([0-9a-f-]{36})$/.exec(typeof node.id === 'string' ? node.id : '')?.[1];
  const kind = subject && kindOf(node.infoBlock);
  if (kind === 'movie' || kind === 'series') {
    out.infoBlock = Buffer.from(`urn:ds:cmp:eva:${kind}/${subject}`).toString('base64');
  }
  return out;
}

const log = JSON.parse(readFileSync(INPUT, 'utf8'));
const responses = log
  .filter((r) => CATALOGUE.test(r.url))
  .map((r) => ({ path: new URL(r.url).pathname, body: clean(r.body) }));

const json = JSON.stringify({
  note: 'Cleaned sample of Disney+ explore responses (scripts/clean-disney-api.mjs). Catalogue only; progress, Continue watching and personalisation removed.',
  responses,
});
if (/userState|personalization|@[a-z0-9.-]+\.[a-z]{2,}/i.test(json)) {
  console.error('Not written: personal fields still present.');
  process.exit(2);
}
writeFileSync(OUTPUT, json + '\n');
console.log(
  `${OUTPUT}: ${(json.length / 1024).toFixed(0)} KB, ${responses.length} responses, ${titles} titles, ${droppedRows} Continue-watching row(s) dropped`,
);
