// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { lookupTiles } from '@/background/lookup';
import { buildIndexChunks, buildTitleChunks } from '@/dataset/chunks';
import { DATASET_FORMAT, TITLE_TYPE_CODES, type TitleEntry } from '@/dataset/model';
import { deleteDataset, writeDataset } from '@/db/imdb';

function entry(id: number, title: string, votes: number, startYear = 2010): TitleEntry {
  return {
    id,
    typeCode: TITLE_TYPE_CODES.movie,
    rating10: 87,
    votes,
    startYear,
    endYear: 0,
    runtime: 169,
    genreMask: 0b101,
    primaryTitle: title,
    originalTitle: title,
  };
}

async function build(entries: TitleEntry[]) {
  await writeDataset(buildTitleChunks(entries), buildIndexChunks(entries), {
    format: DATASET_FORMAT,
    builtAt: Date.now() + Math.random(), // a new build each time: the lookup cache resets
    minVotes: 10,
    titleCount: entries.length,
    titleChunks: 1,
    indexChunks: 1,
    buildMs: 0,
  });
}

describe('lookupTiles', () => {
  beforeEach(async () => {
    await deleteDataset();
  });

  it('answers noData before the first build', async () => {
    expect(
      await lookupTiles([{ key: 'a', service: 'prime', title: 'Interstellar', altTitles: [] }]),
    ).toEqual([{ key: 'a', state: 'noData' }]);
  });

  it('answers rated, uncertain and none per tile, keyed by the query key', async () => {
    await build([
      entry(816692, 'Interstellar', 2_600_000, 2014),
      entry(1, 'The Office', 700_000),
      entry(2, 'The Office', 300_000),
    ]);

    const [rated, uncertain, none] = await lookupTiles([
      { key: 'a', service: 'prime', title: 'Interstellar', altTitles: [], type: 'movie' },
      { key: 'b', service: 'prime', title: 'The Office', altTitles: [], type: 'movie' },
      { key: 'c', service: 'prime', title: 'Not On IMDb', altTitles: [] },
    ]);

    expect(rated).toMatchObject({
      key: 'a',
      state: 'rated',
      match: {
        tconst: 'tt0816692',
        rating: 8.7,
        votes: 2_600_000,
        title: 'Interstellar',
        year: 2014,
        kind: 'movie',
        runtime: 169,
        genres: ['Action', 'Adventure'],
      },
    });
    expect(uncertain).toMatchObject({ key: 'b', state: 'uncertain', candidates: 2 });
    expect(none).toEqual({ key: 'c', state: 'none' });
  });

  it('uses the new data after a rebuild (cache is per dataset)', async () => {
    await build([entry(10, 'Old Name', 5000)]);
    expect(
      (await lookupTiles([{ key: 'a', service: 'prime', title: 'New Name', altTitles: [] }]))[0]!
        .state,
    ).toBe('none');
    await build([entry(20, 'New Name', 5000)]);
    expect(
      (await lookupTiles([{ key: 'a', service: 'prime', title: 'New Name', altTitles: [] }]))[0]!
        .state,
    ).toBe('rated');
  });
});
