import { gzipSync } from 'node:zlib';

/**
 * A tiny stand-in for IMDb's dataset files, in the same TSV format. Ratings,
 * votes, years and episode counts are made up: no IMDb data is stored in this
 * repo. Ids that must be found through the Wikidata lists are the real ids.
 */

interface Title {
  id: string;
  name: string;
  type: 'movie' | 'tvSeries';
  year: number;
  endYear?: number;
  rating: number;
  /** Episodes per season (series only). */
  seasons?: number[];
}

const TITLES: Title[] = [
  // Netflix browse tiles, found by their Netflix id (src/data/wikidata-netflix.json).
  {
    id: 'tt0108778',
    name: 'Friends',
    type: 'tvSeries',
    year: 1994,
    endYear: 2004,
    rating: 7.1,
    seasons: [2],
  },
  {
    id: 'tt7587890',
    name: 'The Rookie',
    type: 'tvSeries',
    year: 2018,
    rating: 7.2,
    seasons: [2, 2],
  },
  // Prime and Disney+ browse tiles, found by title.
  { id: 'tt7661390', name: 'Gangs of London', type: 'tvSeries', year: 2020, rating: 7.3 },
  { id: 'tt0366548', name: 'Happy Feet', type: 'movie', year: 2006, rating: 7.4 },
  // Titles that only exist in the fake watch histories.
  {
    id: 'tt9000001',
    name: 'Long Show',
    type: 'tvSeries',
    year: 2010,
    endYear: 2012,
    rating: 7.5,
    seasons: [2, 2],
  },
  { id: 'tt9000002', name: 'Some Film', type: 'movie', year: 2015, rating: 7.6 },
  { id: 'tt9000003', name: 'Old Film', type: 'movie', year: 1999, rating: 7.7 },
];

const NONE = '\\N';

function tsv(header: string[], rows: (string | number)[][]): Buffer {
  return gzipSync([header, ...rows].map((r) => r.join('\t')).join('\n') + '\n');
}

export const IMDB_DATASET: Record<string, Buffer> = {
  'title.ratings.tsv.gz': tsv(
    ['tconst', 'averageRating', 'numVotes'],
    TITLES.map((t) => [t.id, t.rating, 50_000]),
  ),
  'title.basics.tsv.gz': tsv(
    [
      'tconst',
      'titleType',
      'primaryTitle',
      'originalTitle',
      'isAdult',
      'startYear',
      'endYear',
      'runtimeMinutes',
      'genres',
    ],
    TITLES.map((t) => [t.id, t.type, t.name, t.name, 0, t.year, t.endYear ?? NONE, 100, 'Drama']),
  ),
  'title.episode.tsv.gz': tsv(
    ['tconst', 'parentTconst', 'seasonNumber', 'episodeNumber'],
    TITLES.flatMap((t) =>
      (t.seasons ?? []).flatMap((count, s) =>
        Array.from({ length: count }, (_, e) => [
          `tt8${t.id.slice(3)}${s}${e}`,
          t.id,
          s + 1,
          e + 1,
        ]),
      ),
    ),
  ),
};
