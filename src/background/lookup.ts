import { idToTconst } from '@/dataset/imdb-files';
import { kindOf, maskToGenres, type TitleEntry } from '@/dataset/model';
import { findIdsByTitleIn, findTitleIn, getDatasetInfo, type Slot } from '@/db/imdb';
import { matchTitle, type MatchLookups, type MatchResult } from '@/matching/match';
import type { MatchedTitle, TileLookup, TileQuery } from '@/shared/lookup-types';

/**
 * Answers the content scripts' tile lookups: matcher + IMDb database.
 *
 * Lookups are cached in memory while the service worker lives (the same title
 * often appears in several rows, and scrolling back re-asks). The cache is
 * dropped when a new dataset goes live, so it never mixes old and new data.
 */

/** Plenty for a browsing session; cleared wholesale when exceeded (no LRU bookkeeping needed). */
const MAX_CACHED = 20_000;

let cache: {
  builtAt: number;
  slot: Slot;
  ids: Map<string, Promise<number[]>>;
  titles: Map<number, Promise<TitleEntry | null>>;
} | null = null;

function lookupsFor(slot: Slot, builtAt: number): MatchLookups {
  if (!cache || cache.builtAt !== builtAt || cache.slot !== slot) {
    cache = { builtAt, slot, ids: new Map(), titles: new Map() };
  }
  const c = cache;
  if (c.ids.size + c.titles.size > MAX_CACHED) {
    c.ids.clear();
    c.titles.clear();
  }
  return {
    idsByTitle(key) {
      let hit = c.ids.get(key);
      if (!hit) c.ids.set(key, (hit = findIdsByTitleIn(slot, key)));
      return hit;
    },
    titleById(id) {
      let hit = c.titles.get(id);
      if (!hit) c.titles.set(id, (hit = findTitleIn(slot, id)));
      return hit;
    },
  };
}

function toMatched(entry: TitleEntry): MatchedTitle {
  return {
    tconst: idToTconst(entry.id),
    rating: entry.rating10 / 10,
    votes: entry.votes,
    title: entry.primaryTitle,
    year: entry.startYear,
    kind: kindOf(entry.typeCode),
    runtime: entry.runtime,
    genres: maskToGenres(entry.genreMask),
    endYear: entry.endYear,
    seasons: entry.seasons ?? [],
  };
}

export function toLookup(key: string, result: MatchResult): TileLookup {
  if (!result.entry) return { key, state: 'none' };
  return {
    key,
    state: result.confident ? 'rated' : 'uncertain',
    match: toMatched(result.entry),
    confidence: result.confidence,
    reason: result.reason,
    candidates: result.candidates,
  };
}

export async function lookupTiles(queries: TileQuery[]): Promise<TileLookup[]> {
  const info = await getDatasetInfo();
  if (!info) return queries.map((q) => ({ key: q.key, state: 'noData' }));
  const lookups = lookupsFor(info.active, info.builtAt);
  return Promise.all(queries.map(async (q) => toLookup(q.key, await matchTitle(q, lookups))));
}
