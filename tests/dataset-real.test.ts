// @vitest-environment node
// (happy-dom applies browser CORS rules, and datasets.imdbws.com sends no CORS
// headers; the extension may fetch it only thanks to its host permission.)
import { existsSync, readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { primeAdapter } from '@/content/adapters/prime';
import {
  buildIndexChunks,
  buildTitleChunks,
  findInIndexChunk,
  type IndexChunk,
} from '@/dataset/chunks';
import { collectEpisodes, collectRatings, collectTitles } from '@/dataset/collect';
import { IMDB_DATASET_HOST, IMDB_FILES, idToTconst, tconstToId } from '@/dataset/imdb-files';
import { matchTitle, type MatchLookups, type MatchResult } from '@/matching/match';
import { imdbIdFor } from '@/background/service-ids';
import { parseDisneyTitle } from '@/content/adapters/disney-title';
import { gunzipToText, lineBatches } from '@/dataset/lines';
import { kindOf, type TitleEntry } from '@/dataset/model';
import { normalizeTitle } from '@/shared/normalize';

/**
 * Opt-in measurement on IMDb's real files (~210 MB download):
 *   WTW_REAL_DATA=1 pnpm test dataset-real
 * Skipped by default and in CI. Prints counts and timings for tuning
 * DATASET_MIN_VOTES and the chunk size.
 */
const enabled = process.env.WTW_REAL_DATA === '1';

async function download(file: string) {
  const res = await fetch(IMDB_DATASET_HOST + file);
  if (!res.ok || !res.body) throw new Error(`${file}: HTTP ${res.status}`);
  return lineBatches(gunzipToText(res.body));
}

describe.skipIf(!enabled)('real IMDb dataset', () => {
  // Shared with the match-rate test below.
  let index: IndexChunk[] = [];
  const byId = new Map<number, TitleEntry>();

  it('collects, filters and chunks the real files', { timeout: 15 * 60_000 }, async () => {
    const t0 = performance.now();
    const { ratings, stats: rStats } = await collectRatings(await download(IMDB_FILES.ratings));
    const t1 = performance.now();
    const { titles, stats: tStats } = await collectTitles(
      await download(IMDB_FILES.basics),
      ratings,
    );
    const t2 = performance.now();
    const titleChunks = buildTitleChunks(titles);
    const indexChunks = buildIndexChunks(titles);
    const t3 = performance.now();

    // Live memory (not garbage awaiting collection) needs --expose-gc:
    //   NODE_OPTIONS=--expose-gc WTW_REAL_DATA=1 pnpm test dataset-real
    const gc = (globalThis as { gc?: () => void }).gc;
    gc?.();
    const liveMb = gc ? Math.round(process.memoryUsage().heapUsed / 1024 / 1024) : 'n/a';

    const series = titles.filter((t) => kindOf(t.typeCode) === 'series').length;
    const indexKeys = indexChunks.reduce((n, c) => n + c.keys.length, 0);
    const s = (a: number, b: number) => `${((b - a) / 1000).toFixed(1)} s`;

    console.table({
      'ratings: lines read': rStats.linesRead,
      'ratings: kept (votes >= min)': rStats.kept,
      'basics: lines read': tStats.linesRead,
      'titles kept': tStats.kept,
      '  of which series': series,
      'title chunks': titleChunks.length,
      'index keys': indexKeys,
      'index chunks': indexChunks.length,
      'time: ratings (download + parse)': s(t0, t1),
      'time: basics (download + parse)': s(t1, t2),
      'time: build chunks': s(t2, t3),
      'live heap after GC (MB)': liveMb,
    });

    expect(tStats.kept).toBeGreaterThan(100_000);
    expect(titles.find((t) => t.id === 903747)?.primaryTitle).toBe('Breaking Bad');

    index = indexChunks;
    for (const t of titles) byId.set(t.id, t);
  });

  it('collects episodes per season for the kept series', { timeout: 15 * 60_000 }, async () => {
    const seriesIds = new Set(
      [...byId.values()].filter((t) => kindOf(t.typeCode) === 'series').map((t) => t.id),
    );
    const t0 = performance.now();
    const { seasons, stats } = await collectEpisodes(
      await download(IMDB_FILES.episodes),
      seriesIds,
    );
    const t1 = performance.now();

    const show = (id: number) => {
      const t = byId.get(id);
      return `${t?.primaryTitle} (${t?.startYear}–${t?.endYear || ''}): ${seasons.get(id)?.join(',')}`;
    };
    console.table({
      'episodes: lines read': stats.linesRead,
      'series with season data': `${stats.kept} of ${seriesIds.size}`,
      'time: episodes (download + parse)': `${((t1 - t0) / 1000).toFixed(1)} s`,
      'Breaking Bad': show(903747),
      Reacher: show(9248972),
      Fleabag: show(5687612),
    });

    expect(seasons.get(903747)).toEqual([7, 13, 13, 13, 16]);
    expect(byId.get(903747)?.endYear).toBe(2013);
    expect(byId.get(9248972)?.endYear).toBe(0); // Reacher: still running
  });

  it('measures how many saved Prime tiles find an IMDb candidate', async () => {
    // Plain exact lookup on the normalised title: the starting point for the matcher.
    const lookup = (title: string): number[] => {
      const key = normalizeTitle(title);
      let lo = 0;
      let hi = index.length - 1;
      let at = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (index[mid]!.k <= key) {
          at = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      return at < 0 ? [] : findInIndexChunk(index[at]!, key);
    };

    const window = new Window();
    const tiles = ['home-page', 'category-page'].flatMap((page) => {
      const doc = new window.DOMParser().parseFromString(
        readFileSync(`tests/fixtures/prime/${page}.html`, 'utf8'),
        'text/html',
      );
      return primeAdapter.findTiles(doc as unknown as ParentNode);
    });

    let byTitle = 0;
    let byAlt = 0;
    let typeMatches = 0;
    let ambiguous = 0;
    const missing: string[] = [];
    for (const tile of tiles) {
      let ids = lookup(tile.title);
      if (ids.length) byTitle++;
      else {
        ids = tile.altTitles.flatMap(lookup);
        if (ids.length) byAlt++;
        else missing.push(tile.rawTitle);
      }
      const sameType = ids.filter((id) => kindOf(byId.get(id)!.typeCode) === tile.type);
      if (sameType.length) typeMatches++;
      if (sameType.length > 1) ambiguous++;
    }

    console.table({
      'Prime tiles': tiles.length,
      'candidate via title': byTitle,
      'candidate via alt title only': byAlt,
      'no candidate': missing.length,
      'candidate of the right type (movie/series)': typeMatches,
      '  of which ambiguous (>1 same type)': ambiguous,
    });
    console.log('No candidate:\n  ' + missing.join('\n  '));
    expect(byTitle + byAlt).toBeGreaterThan(tiles.length * 0.7);

    // The matcher itself, on the same tiles: every result, for checking by eye.
    const lookups: MatchLookups = {
      idsByTitle: async (key) => lookup(key),
      titleById: async (id) => byId.get(id) ?? null,
    };
    const results = await Promise.all(
      tiles.map(async (tile) => ({ tile, result: await matchTitle(tile, lookups) })),
    );
    const line = ({ tile, result: r }: (typeof results)[number]) =>
      `${tile.rawTitle}  →  ${
        r.entry
          ? `${r.entry.primaryTitle} (${r.entry.startYear || '?'}, ${r.entry.votes.toLocaleString()} votes, ${idToTconst(r.entry.id)})`
          : '—'
      }  [${r.confidence.toFixed(2)} ${r.reason}]`;
    const confident = results.filter((x) => x.result.confident);
    const uncertain = results.filter((x) => !x.result.confident && x.result.entry);
    const none = results.filter((x) => !x.result.entry);
    console.table({
      'matcher: confident (rating shown)': confident.length,
      'matcher: uncertain (IMDb ?)': uncertain.length,
      'matcher: no candidate': none.length,
    });
    console.log('CONFIDENT:\n  ' + confident.map(line).join('\n  '));
    console.log('UNCERTAIN:\n  ' + uncertain.map(line).join('\n  '));
  });

  /**
   * Disney+ (2026-11-28): how well the titles in a recording of Disney+'s own
   * data (tests/fixtures/disney/raw/disney-api.json, git-ignored: personal)
   * match with the current matcher. Each title there has the same id as on
   * the card, a localized title, a start year, and its type hidden in the
   * base64 `infoBlock` ("urn:ds:cmp:eva:movie/…" or "…:series/…").
   */
  const DISNEY_API = 'tests/fixtures/disney/raw/disney-api.json';
  it.skipIf(!existsSync(DISNEY_API))('measures how Disney+ titles match', async () => {
    const lookup = (title: string): number[] => {
      const key = normalizeTitle(title);
      let lo = 0;
      let hi = index.length - 1;
      let at = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        if (index[mid]!.k <= key) {
          at = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      return at < 0 ? [] : findInIndexChunk(index[at]!, key);
    };
    const lookups: MatchLookups = {
      idsByTitle: async (key) => lookup(key),
      titleById: async (id) => byId.get(id) ?? null,
    };

    type Item = { id: string; title: string; type: 'movie' | 'series'; year?: number };
    const items = new Map<string, Item>();
    const walk = (n: unknown, depth: number): void => {
      if (!n || typeof n !== 'object' || depth > 40) return;
      if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
      const o = n as {
        id?: unknown;
        infoBlock?: unknown;
        visuals?: {
          title?: unknown;
          metastringParts?: { releaseYearRange?: { startYear?: unknown } };
        };
      };
      if (
        typeof o.id === 'string' &&
        typeof o.infoBlock === 'string' &&
        typeof o.visuals?.title === 'string'
      ) {
        const kind = /urn:ds:cmp:eva:([a-z_]+)\//.exec(
          Buffer.from(o.infoBlock, 'base64').toString('latin1'),
        )?.[1];
        if (kind === 'movie' || kind === 'series') {
          const year = Number(o.visuals.metastringParts?.releaseYearRange?.startYear);
          items.set(o.id, {
            id: o.id,
            title: o.visuals.title,
            type: kind,
            ...(year > 1900 && { year }),
          });
        }
      }
      for (const v of Object.values(n)) walk(v, depth + 1);
    };
    const log = JSON.parse(readFileSync(DISNEY_API, 'utf8')) as { url: string; body: unknown }[];
    for (const r of log) if (/explore\/v1\.\d+\/(set|search|page)/.test(r.url)) walk(r.body, 0);

    // The real pipeline, as the extension runs it: Disney+ title rules
    // (disney-title.ts), then the Wikidata id (service-ids.ts, same guard as
    // lookup.ts: in our data and the same kind), then the matcher.
    const results = await Promise.all(
      [...items.values()].map(async (item) => {
        const mapped = imdbIdFor({ service: 'disney', serviceId: item.id });
        const viaId = mapped ? byId.get(tconstToId(mapped)) : undefined;
        if (viaId && kindOf(viaId.typeCode) === item.type) {
          const result: MatchResult = {
            entry: viaId,
            confidence: 1,
            confident: true,
            method: null,
            titleMatched: null,
            candidates: 1,
            reason: 'by id (Wikidata)',
          };
          return { item, result };
        }
        const parsed = parseDisneyTitle(item.title);
        const year = item.year ?? parsed.year;
        const result = await matchTitle(
          {
            title: parsed.title,
            altTitles: parsed.altTitles,
            type: item.type,
            ...(year && { year }),
          },
          lookups,
        );
        return { item, result };
      }),
    );
    const confident = results.filter((x) => x.result.confident);
    const uncertain = results.filter((x) => x.result.entry && !x.result.confident);
    const none = results.filter((x) => !x.result.entry);
    const line = ({ item, result: r }: (typeof results)[number]) =>
      `${item.title} (${item.type}, ${item.year ?? '?'})  →  ${
        r.entry
          ? `${r.entry.primaryTitle} (${r.entry.startYear || '?'}, ${idToTconst(r.entry.id)})`
          : '—'
      }  [${r.confidence.toFixed(2)} ${r.reason}]`;
    console.table({
      'Disney+ titles (movie + series)': results.length,
      confident: confident.length,
      'IMDb ? (uncertain)': uncertain.length,
      'no match': none.length,
    });
    console.log('UNCERTAIN:\n  ' + uncertain.map(line).join('\n  '));
    console.log('NO MATCH:\n  ' + none.map(line).join('\n  '));
    console.log('CONFIDENT (check by eye):\n  ' + confident.map(line).join('\n  '));
    // Goal of the Disney+ adapter (docs/ADAPTERS.md): at least ~90% confident.
    expect(confident.length).toBeGreaterThanOrEqual(Math.floor(results.length * 0.88));
  });
});
