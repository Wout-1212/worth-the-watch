import { parseBasicsLine, parseEpisodeLine, parseRatingLine } from './imdb-files';
import {
  DATASET_MIN_VOTES,
  MAX_SEASON,
  SHORT_MIN_VOTES,
  TITLE_TYPE_CODES,
  genresToMask,
  typeCodeOf,
  type TitleEntry,
} from './model';

/**
 * The two passes of a dataset build, as pure functions over line batches
 * (so they're testable without a network or a browser):
 *   1. ratings file -> which titles have enough votes, and their rating;
 *   2. basics file  -> the kept titles, joined with their rating;
 *   3. episodes file (optional) -> episodes per season of the kept series.
 */

/** Packed rating: votes * 128 + rating10. One number per title keeps the Map small. */
type PackedRating = number;

export type RatingsMap = Map<number, PackedRating>;

const pack = (rating10: number, votes: number): PackedRating => votes * 128 + rating10;
const unpackRating10 = (p: PackedRating) => p % 128;
const unpackVotes = (p: PackedRating) => Math.floor(p / 128);

export interface CollectStats {
  linesRead: number;
  kept: number;
}

/**
 * Copy a string so it no longer points into the big text chunk it was split
 * from. V8 stores substrings as references into the original string, so
 * keeping one 20-character title would keep its whole ~64 KB network chunk
 * alive; across 570k titles that held ~1 GB. `' ' + s` then `.slice(1)`
 * forces a fresh, flat copy.
 */
function detach(s: string): string {
  return (' ' + s).slice(1);
}

/** First line of every IMDb file is a header. */
function isHeader(line: string): boolean {
  return line.startsWith('tconst\t');
}

export async function collectRatings(
  batches: AsyncIterable<string[]>,
  minVotes = DATASET_MIN_VOTES,
): Promise<{ ratings: RatingsMap; stats: CollectStats }> {
  const ratings: RatingsMap = new Map();
  let linesRead = 0;
  for await (const lines of batches) {
    for (const line of lines) {
      if (!line || isHeader(line)) continue;
      linesRead++;
      const row = parseRatingLine(line);
      if (row && row.votes >= minVotes) ratings.set(row.id, pack(row.rating10, row.votes));
    }
  }
  return { ratings, stats: { linesRead, kept: ratings.size } };
}

export async function collectTitles(
  batches: AsyncIterable<string[]>,
  ratings: RatingsMap,
): Promise<{ titles: TitleEntry[]; stats: CollectStats }> {
  const titles: TitleEntry[] = [];
  let linesRead = 0;
  for await (const lines of batches) {
    for (const line of lines) {
      if (!line || isHeader(line)) continue;
      linesRead++;
      // Cheap checks first: most of the ~12M lines are episodes or have no rating.
      const tab = line.indexOf('\t');
      const id = Number(line.slice(2, tab));
      const packed = ratings.get(id);
      if (packed === undefined) continue;

      const row = parseBasicsLine(line);
      if (!row || row.isAdult) continue;
      const typeCode = typeCodeOf(row.titleType);
      if (typeCode === null) continue;
      const votes = unpackVotes(packed);
      if (typeCode === TITLE_TYPE_CODES.short && votes < SHORT_MIN_VOTES) continue;

      const primaryTitle = detach(row.primaryTitle);
      titles.push({
        id: row.id,
        typeCode,
        rating10: unpackRating10(packed),
        votes,
        startYear: row.startYear ?? 0,
        endYear: row.endYear ?? 0,
        runtime: row.runtimeMinutes ?? 0,
        genreMask: genresToMask(row.genres),
        primaryTitle,
        originalTitle:
          row.originalTitle === row.primaryTitle ? primaryTitle : detach(row.originalTitle),
      });
    }
  }
  return { titles, stats: { linesRead, kept: titles.length } };
}

/**
 * Episodes per season for the given series (the kept ones), from IMDb's
 * episodes file. Episodes without a season number and specials (season 0)
 * are ignored; a series with absurd season numbers gets no data at all.
 *
 * IMDb lists announced seasons too. Nobody can have rated their episodes, so
 * seasons at the end without any rated episode are left off, as long as an
 * earlier season has one (a barely known show keeps everything). Not for a
 * series that has ended: it has nothing left to announce.
 */
export async function collectEpisodes(
  batches: AsyncIterable<string[]>,
  seriesIds: ReadonlySet<number>,
  rated: ReadonlyMap<number, unknown> = new Map(),
  ended: ReadonlySet<number> = new Set(),
): Promise<{ seasons: Map<number, number[]>; stats: CollectStats }> {
  const seasons = new Map<number, number[]>();
  const unusable = new Set<number>();
  const lastRated = new Map<number, number>(); // series -> its latest season out
  let linesRead = 0;
  for await (const lines of batches) {
    for (const line of lines) {
      if (!line || isHeader(line)) continue;
      linesRead++;
      const row = parseEpisodeLine(line);
      if (!row || row.season === null || row.season < 1) continue;
      if (!seriesIds.has(row.parentId)) continue;
      if (row.season > MAX_SEASON) {
        unusable.add(row.parentId);
        continue;
      }
      let counts = seasons.get(row.parentId);
      if (!counts) seasons.set(row.parentId, (counts = []));
      while (counts.length < row.season) counts.push(0);
      counts[row.season - 1]!++;
      const episode = Number(line.slice(2, line.indexOf('\t')));
      if (rated.has(episode) && row.season > (lastRated.get(row.parentId) ?? 0)) {
        lastRated.set(row.parentId, row.season);
      }
    }
  }
  for (const id of unusable) seasons.delete(id);
  for (const [id, last] of lastRated) {
    const counts = ended.has(id) ? undefined : seasons.get(id);
    if (counts) counts.length = last;
  }
  return { seasons, stats: { linesRead, kept: seasons.size } };
}
