// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildIndexChunks, buildTitleChunks } from '@/dataset/chunks';
import { DATASET_FORMAT, TITLE_TYPE_CODES, type TitleEntry } from '@/dataset/model';
import { normalizeTitle } from '@/shared/normalize';
import {
  deleteDataset,
  findIdsByTitle,
  findTitle,
  getDatasetInfo,
  imdbDb,
  writeDataset,
  type DatasetInfo,
} from '@/db/imdb';

function entry(id: number, title: string, votes = 100): TitleEntry {
  return {
    id,
    typeCode: TITLE_TYPE_CODES.movie,
    rating10: 75,
    votes,
    startYear: 2001,
    endYear: 0,
    runtime: 120,
    genreMask: 0,
    primaryTitle: title,
    originalTitle: title,
  };
}

function info(titleCount: number): DatasetInfo {
  return {
    format: DATASET_FORMAT,
    builtAt: Date.now(),
    minVotes: 10,
    titleCount,
    titleChunks: 0,
    indexChunks: 0,
    buildMs: 0,
  };
}

async function build(entries: TitleEntry[], chunkSize = 2) {
  await writeDataset(
    buildTitleChunks(entries, chunkSize),
    buildIndexChunks(entries, chunkSize),
    info(entries.length),
  );
}

describe('IMDb database', () => {
  beforeEach(async () => {
    await deleteDataset();
  });

  it('has no data before the first build', async () => {
    expect(await getDatasetInfo()).toBeUndefined();
    expect(await findTitle(1)).toBeNull();
    expect(await findIdsByTitle('anything')).toEqual([]);
  });

  it('finds titles by id and by normalised title across chunks', async () => {
    await build([
      entry(903747, 'Breaking Bad'),
      entry(111161, 'The Shawshank Redemption'),
      entry(1, 'Amélie'),
      entry(2, 'Amelie', 5000),
      entry(50, 'Zodiac'),
    ]);

    expect((await findTitle(903747))?.primaryTitle).toBe('Breaking Bad');
    expect((await findTitle(111161))?.primaryTitle).toBe('The Shawshank Redemption');
    expect(await findTitle(999)).toBeNull();

    expect(await findIdsByTitle(normalizeTitle('AMÉLIE'))).toEqual([2, 1]);
    expect(await findIdsByTitle(normalizeTitle('zodiac'))).toEqual([50]);
    expect(await findIdsByTitle('not a title')).toEqual([]);
  });

  it('switches slots on rebuild and clears the old one', async () => {
    await build([entry(10, 'Old Title')]);
    expect((await getDatasetInfo())?.active).toBe('a');

    await build([entry(20, 'New Title')]);
    expect((await getDatasetInfo())?.active).toBe('b');

    expect(await findTitle(10)).toBeNull();
    expect((await findTitle(20))?.primaryTitle).toBe('New Title');
    expect(await imdbDb.titles_a.count()).toBe(0);
  });

  it('keeps serving the old data while a new build is being written', async () => {
    await build([entry(10, 'Old Title')]);

    let seenDuringWrite: string | undefined;
    await writeDataset(
      buildTitleChunks([entry(20, 'New Title')]),
      buildIndexChunks([entry(20, 'New Title')]),
      info(1),
      {
        onProgress: async () => {
          seenDuringWrite ??= (await findTitle(10))?.primaryTitle;
        },
      },
    );
    // onProgress isn't awaited by writeDataset; give the lookup a moment.
    await new Promise((r) => setTimeout(r, 10));
    expect(seenDuringWrite).toBe('Old Title');
  });

  it('leaves the old data live when the build is cancelled', async () => {
    await build([entry(10, 'Old Title')]);
    const controller = new AbortController();
    controller.abort();

    await expect(
      writeDataset(
        buildTitleChunks([entry(20, 'New Title')]),
        buildIndexChunks([entry(20, 'New Title')]),
        info(1),
        { signal: controller.signal },
      ),
    ).rejects.toThrow();

    expect((await getDatasetInfo())?.active).toBe('a');
    expect((await findTitle(10))?.primaryTitle).toBe('Old Title');
  });

  it('records the build time from startedAt', async () => {
    const stored = await writeDataset(buildTitleChunks([entry(1, 'X')]), [], info(1), {
      startedAt: Date.now() - 5000,
    });
    expect(stored.buildMs).toBeGreaterThanOrEqual(5000);
    expect((await getDatasetInfo())?.buildMs).toBe(stored.buildMs);
  });

  it('round-trips typed arrays through IndexedDB', async () => {
    await build([entry(903747, 'Breaking Bad', 2_707_683)]);
    expect(await findTitle(903747)).toMatchObject({ votes: 2_707_683, rating10: 75, runtime: 120 });
  });
});
