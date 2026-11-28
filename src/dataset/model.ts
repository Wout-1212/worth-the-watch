/**
 * What we keep from the IMDb data, in a compact form (numbers instead of
 * strings where possible, so chunks stay small and fast to write).
 */

/**
 * Bump when the stored format or the title normalisation changes: the
 * extension then rebuilds the dataset once (user data is not touched).
 */
export const DATASET_FORMAT = 2; // 2: episodes per season (2026-11-28)

/**
 * Minimum IMDb votes for a title to be kept at all. Low on purpose (new and
 * niche titles must still match, docs/PROJECT.md §7.4); the badge has its
 * own, higher "minimum votes" setting for how a rating is shown.
 * Starting value: measure the title count and build time, then tune.
 */
export const DATASET_MIN_VOTES = 10;

/**
 * Season numbers above this are years or broadcast numbers (talk shows,
 * soaps: "season 2019"), not seasons you binge: such series get no season data.
 */
export const MAX_SEASON = 60;

/** Shorts are mostly noise on streaming services; keep only well-known ones. */
export const SHORT_MIN_VOTES = 100;

/** IMDb title types we keep, with a one-byte code. Episodes, games etc. are dropped. */
export const TITLE_TYPE_CODES = {
  movie: 1,
  tvMovie: 2,
  tvSpecial: 3,
  video: 4,
  short: 5,
  tvSeries: 6,
  tvMiniSeries: 7,
} as const;

export type KeptTitleType = keyof typeof TITLE_TYPE_CODES;
export type TitleTypeCode = (typeof TITLE_TYPE_CODES)[KeptTitleType];

const SERIES_CODES: ReadonlySet<number> = new Set([
  TITLE_TYPE_CODES.tvSeries,
  TITLE_TYPE_CODES.tvMiniSeries,
]);

/** The two kinds the streaming sites distinguish. */
export function kindOf(typeCode: number): 'movie' | 'series' {
  return SERIES_CODES.has(typeCode) ? 'series' : 'movie';
}

export function typeCodeOf(titleType: string): TitleTypeCode | null {
  return Object.hasOwn(TITLE_TYPE_CODES, titleType)
    ? TITLE_TYPE_CODES[titleType as KeptTitleType]
    : null;
}

/** IMDb's genres, stored as a 32-bit mask (28 genres; unknown new ones are ignored). */
export const GENRES = [
  'Action',
  'Adult',
  'Adventure',
  'Animation',
  'Biography',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'Film-Noir',
  'Game-Show',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'News',
  'Reality-TV',
  'Romance',
  'Sci-Fi',
  'Short',
  'Sport',
  'Talk-Show',
  'Thriller',
  'War',
  'Western',
] as const;

const GENRE_BIT = new Map<string, number>(GENRES.map((g, i) => [g, i]));

export function genresToMask(genres: readonly string[]): number {
  let mask = 0;
  for (const g of genres) {
    const bit = GENRE_BIT.get(g);
    if (bit !== undefined) mask |= 1 << bit;
  }
  return mask >>> 0; // unsigned, so bit 31 doesn't make it negative
}

export function maskToGenres(mask: number): string[] {
  return GENRES.filter((_, i) => (mask >>> i) & 1);
}

/** One kept title, as the build produces it and lookups return it. */
export interface TitleEntry {
  id: number;
  typeCode: number;
  /** Rating × 10 (9.5 -> 95). */
  rating10: number;
  votes: number;
  /** 0 = unknown. */
  startYear: number;
  /** 0 = none / unknown. */
  endYear: number;
  /** Minutes; 0 = unknown. */
  runtime: number;
  genreMask: number;
  primaryTitle: string;
  originalTitle: string;
  /**
   * Series only: number of episodes per season, index 0 = season 1 (0 for a
   * season IMDb lists no episodes for). Empty or missing = unknown (no
   * episodes file in this build, or no usable season numbers).
   */
  seasons?: number[];
}
