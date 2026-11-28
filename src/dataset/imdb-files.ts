/**
 * IMDb's non-commercial dataset files and their line formats.
 * https://developer.imdb.com/non-commercial-datasets/
 *
 * Files are gzipped TSV with a header row; missing values are `\N`.
 */

export const IMDB_DATASET_HOST = 'https://datasets.imdbws.com/';

export const IMDB_FILES = {
  /** tconst, averageRating, numVotes (~9 MB). */
  ratings: 'title.ratings.tsv.gz',
  /** tconst, titleType, primaryTitle, originalTitle, isAdult, startYear, endYear, runtimeMinutes, genres (~200 MB). */
  basics: 'title.basics.tsv.gz',
  /** tconst, parentTconst, seasonNumber, episodeNumber (~56 MB). Only in "ratings + tracking" mode. */
  episodes: 'title.episode.tsv.gz',
} as const;

const MISSING = '\\N';

/** "tt0903747" -> 903747. Returns NaN for anything that isn't a title id. */
export function tconstToId(tconst: string): number {
  return /^tt\d+$/.test(tconst) ? Number(tconst.slice(2)) : NaN;
}

/**
 * The IMDb id in what a user pasted: "https://www.imdb.com/title/tt0816692/?ref_=…",
 * "m.imdb.com/title/tt0816692", or just "tt0816692". null when there is none.
 */
export function parseImdbId(text: string): string | null {
  const m = /(?:^|[^a-z0-9])(tt\d{7,})(?![0-9])/i.exec(text.trim());
  return m ? m[1]!.toLowerCase() : null;
}

/** 903747 -> "tt0903747". IMDb pads to at least 7 digits. */
export function idToTconst(id: number): string {
  return 'tt' + String(id).padStart(7, '0');
}

export interface RatingRow {
  id: number;
  /** Rating × 10 as an integer (9.5 -> 95), so it fits in one byte. */
  rating10: number;
  votes: number;
}

export function parseRatingLine(line: string): RatingRow | null {
  const [tconst = '', rating = '', votes = ''] = line.split('\t');
  const id = tconstToId(tconst);
  const rating10 = Math.round(Number(rating) * 10);
  const numVotes = Number(votes);
  if (!Number.isFinite(id) || !Number.isFinite(rating10) || !Number.isInteger(numVotes))
    return null;
  return { id, rating10, votes: numVotes };
}

export interface EpisodeRow {
  /** The series' id. */
  parentId: number;
  season: number | null;
}

/** Only the columns we need: which series, which season. */
export function parseEpisodeLine(line: string): EpisodeRow | null {
  const cols = line.split('\t');
  if (cols.length < 3) return null;
  const parentId = tconstToId(cols[1]!);
  if (!Number.isFinite(parentId)) return null;
  return { parentId, season: optionalInt(cols[2]) };
}

export interface BasicsRow {
  id: number;
  titleType: string;
  primaryTitle: string;
  originalTitle: string;
  isAdult: boolean;
  startYear: number | null;
  endYear: number | null;
  runtimeMinutes: number | null;
  genres: string[];
}

const optionalInt = (value: string | undefined): number | null => {
  if (value === undefined || value === MISSING || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
};

export function parseBasicsLine(line: string): BasicsRow | null {
  const cols = line.split('\t');
  if (cols.length < 9) return null;
  const [tconst, titleType, primaryTitle, originalTitle, isAdult, start, end, runtime, genres] =
    cols as [string, string, string, string, string, string, string, string, string];
  const id = tconstToId(tconst);
  if (!Number.isFinite(id)) return null;
  return {
    id,
    titleType,
    primaryTitle,
    originalTitle: originalTitle === MISSING ? primaryTitle : originalTitle,
    isAdult: isAdult === '1',
    startYear: optionalInt(start),
    endYear: optionalInt(end),
    runtimeMinutes: optionalInt(runtime),
    genres: genres === MISSING ? [] : genres.split(','),
  };
}
