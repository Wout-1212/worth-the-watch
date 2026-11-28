// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { lookupTiles, previewTitle } from '@/background/lookup';
import { clearMatchFix, resetMatchFixCache, saveMatchFix } from '@/background/match-fixes';
import { buildIndexChunks, buildTitleChunks } from '@/dataset/chunks';
import { parseImdbId } from '@/dataset/imdb-files';
import { DATASET_FORMAT, TITLE_TYPE_CODES, type TitleEntry } from '@/dataset/model';
import { writeDataset } from '@/db/imdb';
import { getMatchFixes, userDb } from '@/db/user';
import type { TileQuery } from '@/shared/lookup-types';
import { matchFixKey } from '@/shared/match-fix-key';
import { matchesRevision } from '@/shared/user-state';

describe('matchFixKey', () => {
  it('is the same for every way the site writes the title, and ignores year and alt titles', () => {
    expect(matchFixKey('prime', 'movie', 'Cash Truck')).toBe('prime:movie:cash truck');
    expect(matchFixKey('prime', 'movie', 'CASH TRUCK!')).toBe(
      matchFixKey('prime', 'movie', 'Cash Truck'),
    );
  });

  it('keeps services and types apart', () => {
    expect(matchFixKey('prime', 'movie', 'Dune')).not.toBe(matchFixKey('prime', 'series', 'Dune'));
    expect(matchFixKey('prime', 'movie', 'Dune')).not.toBe(matchFixKey('netflix', 'movie', 'Dune'));
  });
});

describe('parseImdbId', () => {
  it('finds the id in what people paste', () => {
    expect(parseImdbId('https://www.imdb.com/title/tt11083552/?ref_=nv_sr_srsg_0')).toBe(
      'tt11083552',
    );
    expect(parseImdbId('m.imdb.com/title/tt0816692/')).toBe('tt0816692');
    expect(parseImdbId('  TT0816692 ')).toBe('tt0816692');
  });

  it('rejects anything else', () => {
    expect(parseImdbId('Wrath of Man')).toBeNull();
    expect(parseImdbId('tt123')).toBeNull(); // too short
    expect(parseImdbId('https://www.imdb.com/name/nm0000136/')).toBeNull(); // a person
    expect(parseImdbId('xtt0816692')).toBeNull();
  });
});

function entry(id: number, title: string, votes: number): TitleEntry {
  return {
    id,
    typeCode: TITLE_TYPE_CODES.movie,
    rating10: 71,
    votes,
    startYear: 2021,
    endYear: 0,
    runtime: 119,
    genreMask: 0,
    primaryTitle: title,
    originalTitle: title,
  };
}

const query = (title: string): TileQuery => ({
  key: title,
  service: 'prime',
  title,
  altTitles: [],
  type: 'movie',
});

describe('lookups with match fixes', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await userDb.matches.clear();
    resetMatchFixCache();
    await writeDataset(
      buildTitleChunks([
        entry(11083552, 'Wrath of Man', 250_000),
        entry(400000, 'Cash Truck', 900),
      ]),
      buildIndexChunks([
        entry(11083552, 'Wrath of Man', 250_000),
        entry(400000, 'Cash Truck', 900),
      ]),
      {
        format: DATASET_FORMAT,
        builtAt: Date.now() + Math.random(),
        minVotes: 10,
        titleCount: 2,
        titleChunks: 1,
        indexChunks: 1,
        buildMs: 0,
      },
    );
  });

  const fix = (tconst: string | null, title = 'Cash Truck') =>
    saveMatchFix({ service: 'prime', type: 'movie', title, rawTitle: title, tconst });

  it('uses the fix instead of the matcher', async () => {
    expect((await lookupTiles([query('Cash Truck')]))[0]).toMatchObject({
      state: 'rated',
      match: { tconst: 'tt0400000' },
    });
    await fix('tt11083552');
    expect((await lookupTiles([query('Cash Truck')]))[0]).toMatchObject({
      state: 'rated',
      fixed: true,
      confidence: 1,
      match: { tconst: 'tt11083552', title: 'Wrath of Man' },
    });
  });

  it('hides the badge for "not on IMDb", and undo brings the match back', async () => {
    await fix(null);
    expect((await lookupTiles([query('Cash Truck')]))[0]).toEqual({
      key: 'Cash Truck',
      state: 'none',
      fixed: true,
    });
    await clearMatchFix(matchFixKey('prime', 'movie', 'Cash Truck'));
    expect((await lookupTiles([query('Cash Truck')]))[0]!.state).toBe('rated');
  });

  it('survives a service-worker restart (stored, not only in memory)', async () => {
    await fix('tt11083552');
    resetMatchFixCache();
    expect((await lookupTiles([query('Cash Truck')]))[0]).toMatchObject({ fixed: true });
    expect(await getMatchFixes()).toHaveLength(1);
  });

  it('falls back to the matcher when the fixed title is not in the data', async () => {
    await fix('tt9999999');
    expect((await lookupTiles([query('Cash Truck')]))[0]).toMatchObject({
      state: 'rated',
      match: { tconst: 'tt0400000' },
    });
  });

  it('tells the open tabs to look their tiles up again', async () => {
    const before = await matchesRevision.getValue();
    await fix('tt11083552');
    expect(await matchesRevision.getValue()).toBe(before + 1);
  });

  it('refuses something that is not an IMDb id', async () => {
    await expect(fix('wrath of man')).rejects.toThrow();
  });

  it('previews what a pasted id points to', async () => {
    expect(await previewTitle('tt11083552')).toMatchObject({ title: 'Wrath of Man', year: 2021 });
    expect(await previewTitle('tt9999999')).toBeNull();
  });
});

describe('lookups by service id (Wikidata, Disney+)', () => {
  // A real entry of src/data/wikidata-disney.json: Disney+ "Vaiana" (2026) = tt27419466.
  const VAIANA = '46bee9e1-869a-4a04-a145-de2c28552866';
  const vaiana = (overrides: Partial<TitleEntry> = {}): TitleEntry => ({
    ...entry(27419466, 'Moana', 60_000),
    startYear: 2026,
    ...overrides,
  });
  const build = (entries: TitleEntry[]) =>
    writeDataset(buildTitleChunks(entries), buildIndexChunks(entries), {
      format: DATASET_FORMAT,
      builtAt: Date.now() + Math.random(),
      minVotes: 10,
      titleCount: entries.length,
      titleChunks: 1,
      indexChunks: 1,
      buildMs: 0,
    });
  const disneyQuery = (type: 'movie' | 'series' = 'movie'): TileQuery => ({
    key: 'k',
    service: 'disney',
    serviceId: VAIANA,
    title: 'Vaiana', // localized: the title matcher alone would find nothing
    altTitles: [],
    type,
  });

  beforeEach(async () => {
    fakeBrowser.reset();
    await userDb.matches.clear();
    resetMatchFixCache();
  });

  it('matches exactly by id, where the title alone finds nothing', async () => {
    await build([vaiana()]);
    expect((await lookupTiles([disneyQuery()]))[0]).toMatchObject({
      state: 'rated',
      confidence: 1,
      reason: 'by id (Wikidata)',
      match: { tconst: 'tt27419466', title: 'Moana' },
    });
  });

  it('ignores the id when IMDb says it is another kind of title (a Wikidata mistake)', async () => {
    await build([vaiana()]);
    expect((await lookupTiles([disneyQuery('series')]))[0]!.state).toBe('none');
  });

  it("ignores the id when that title isn't in the IMDb data", async () => {
    await build([entry(1, 'Something Else', 500)]);
    expect((await lookupTiles([disneyQuery()]))[0]!.state).toBe('none');
  });

  it("lets the user's own fix win over the id", async () => {
    await build([vaiana(), entry(2, 'Other Film', 5000)]);
    await saveMatchFix({
      service: 'disney',
      type: 'movie',
      title: 'Vaiana',
      rawTitle: 'Vaiana',
      tconst: 'tt0000002',
    });
    expect((await lookupTiles([disneyQuery()]))[0]).toMatchObject({
      fixed: true,
      match: { tconst: 'tt0000002' },
    });
  });

  it('only applies to the service it belongs to', async () => {
    await build([vaiana()]);
    expect((await lookupTiles([{ ...disneyQuery(), service: 'prime' }]))[0]!.state).toBe('none');
  });
});
