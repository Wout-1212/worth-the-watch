import { normalizeTitle } from '@/shared/normalize';
import type { TitleEntry } from './model';

/**
 * Sorted chunks: the storage layout for the IMDb data (docs/PROJECT.md §7.4).
 *
 * IndexedDB is slow per record (~0.1 ms each in Opera GX), so instead of one
 * record per title we store ~1,000 titles per record, sorted by key. Each
 * chunk's own key `k` is its first entry's key. To find an entry:
 *   1. ask IndexedDB for the last chunk with k <= wanted key (one query),
 *   2. binary-search inside that chunk.
 * Columns are stored as typed arrays: compact and fast to copy.
 */

export const CHUNK_SIZE = 1000;

/** ~1,000 titles, sorted by id, stored column by column. */
export interface TitleChunk {
  /** First id in this chunk (the record key). */
  k: number;
  ids: Uint32Array;
  typeCodes: Uint8Array;
  ratings10: Uint8Array;
  votes: Uint32Array;
  startYears: Uint16Array;
  endYears: Uint16Array;
  runtimes: Uint16Array;
  genreMasks: Uint32Array;
  primaryTitles: string[];
  /** '' when the same as the primary title (saves space). */
  originalTitles: string[];
  /**
   * Episodes per season as "10,8,8" ('' = unknown / not a series). Missing in
   * chunks built before DATASET_FORMAT 2.
   */
  seasons?: string[];
}

/** ~1,000 normalised titles, sorted, each with the ids that carry that title. */
export interface IndexChunk {
  /** First key in this chunk (the record key). */
  k: string;
  keys: string[];
  /** ids of key i are ids[starts[i] .. starts[i + 1]), most votes first. */
  starts: Uint32Array;
  ids: Uint32Array;
}

export function buildTitleChunks(entries: readonly TitleEntry[], size = CHUNK_SIZE): TitleChunk[] {
  const sorted = [...entries].sort((a, b) => a.id - b.id);
  const chunks: TitleChunk[] = [];
  for (let start = 0; start < sorted.length; start += size) {
    const part = sorted.slice(start, start + size);
    chunks.push({
      k: part[0]!.id,
      ids: Uint32Array.from(part, (e) => e.id),
      typeCodes: Uint8Array.from(part, (e) => e.typeCode),
      ratings10: Uint8Array.from(part, (e) => e.rating10),
      votes: Uint32Array.from(part, (e) => e.votes),
      startYears: Uint16Array.from(part, (e) => e.startYear),
      endYears: Uint16Array.from(part, (e) => e.endYear),
      runtimes: Uint16Array.from(part, (e) => e.runtime),
      genreMasks: Uint32Array.from(part, (e) => e.genreMask),
      primaryTitles: part.map((e) => e.primaryTitle),
      originalTitles: part.map((e) => (e.originalTitle === e.primaryTitle ? '' : e.originalTitle)),
      seasons: part.map((e) => e.seasons?.join(',') ?? ''),
    });
  }
  return chunks;
}

/** Index of `id` in a sorted Uint32Array, or -1. */
function binarySearch(sorted: Uint32Array, id: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const value = sorted[mid]!;
    if (value === id) return mid;
    if (value < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

export function findInTitleChunk(chunk: TitleChunk, id: number): TitleEntry | null {
  const i = binarySearch(chunk.ids, id);
  if (i < 0) return null;
  const primaryTitle = chunk.primaryTitles[i]!;
  const seasons = chunk.seasons?.[i];
  return {
    id,
    typeCode: chunk.typeCodes[i]!,
    rating10: chunk.ratings10[i]!,
    votes: chunk.votes[i]!,
    startYear: chunk.startYears[i]!,
    endYear: chunk.endYears[i]!,
    runtime: chunk.runtimes[i]!,
    genreMask: chunk.genreMasks[i]!,
    primaryTitle,
    originalTitle: chunk.originalTitles[i] || primaryTitle,
    seasons: seasons ? seasons.split(',').map(Number) : [],
  };
}

/**
 * Index both the primary and the original title of every entry. A key's ids
 * are ordered by votes (most first), which the matcher uses as a tie-breaker.
 */
export function buildIndexChunks(entries: readonly TitleEntry[], size = CHUNK_SIZE): IndexChunk[] {
  const byKey = new Map<string, TitleEntry[]>();
  for (const entry of entries) {
    const keys = new Set([normalizeTitle(entry.primaryTitle), normalizeTitle(entry.originalTitle)]);
    for (const key of keys) {
      if (!key) continue;
      const list = byKey.get(key);
      if (list) list.push(entry);
      else byKey.set(key, [entry]);
    }
  }

  // Plain `<` compares UTF-16 code units, the same order IndexedDB uses for
  // string keys, so "last chunk with k <= key" works in the database too.
  const keys = [...byKey.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const chunks: IndexChunk[] = [];
  for (let start = 0; start < keys.length; start += size) {
    const part = keys.slice(start, start + size);
    const starts = new Uint32Array(part.length + 1);
    const ids: number[] = [];
    part.forEach((key, i) => {
      starts[i] = ids.length;
      const list = byKey.get(key)!.sort((a, b) => b.votes - a.votes);
      for (const entry of list) ids.push(entry.id);
    });
    starts[part.length] = ids.length;
    chunks.push({ k: part[0]!, keys: part, starts, ids: Uint32Array.from(ids) });
  }
  return chunks;
}

/** ids for a normalised title (most votes first), or [] when the key isn't in this chunk. */
export function findInIndexChunk(chunk: IndexChunk, key: string): number[] {
  let lo = 0;
  let hi = chunk.keys.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const value = chunk.keys[mid]!;
    if (value === key)
      return Array.from(chunk.ids.subarray(chunk.starts[mid]!, chunk.starts[mid + 1]!));
    if (value < key) lo = mid + 1;
    else hi = mid - 1;
  }
  return [];
}
