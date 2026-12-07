import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addToWatchlist,
  getListed,
  getWatchlist,
  removeFromWatchlist,
  userDb,
  type NewWatchlistItem,
} from '@/db/user';
import { createWatchlistStore } from '@/content/watchlist';
import { parseCsvRows, readImdbExport } from '@/watchlist/imdb-export';

const item = (tconst: string, addedAt = 1): NewWatchlistItem => ({
  tconst,
  title: tconst,
  year: 2020,
  kind: 'movie',
  addedAt,
  source: 'manual',
});

describe('watchlist storage', () => {
  beforeEach(() => userDb.watchlist.clear());

  it('adds each title once, keeping the first date, per profile', async () => {
    expect(await addToWatchlist('me', [item('tt1'), item('tt1'), item('tt2')])).toEqual([
      'tt1',
      'tt2',
    ]);
    expect(await addToWatchlist('me', [item('tt1', 9), item('tt3')])).toEqual(['tt3']);
    expect((await getWatchlist('me')).find((r) => r.tconst === 'tt1')?.addedAt).toBe(1);
    expect(await getListed('other', ['tt1'])).toEqual([]);
    await removeFromWatchlist('me', ['tt1', 'tt3']);
    expect(await getListed('me', ['tt1', 'tt2', 'tt3'])).toEqual(['tt2']);
  });
});

describe('IMDb export', () => {
  it('reads quoted fields with commas, quotes and line breaks', () => {
    expect(parseCsvRows('a,"b, ""c""\r\nd",\r\ne')).toEqual([['a', 'b, "c"\r\nd', ''], ['e']]);
  });

  it('takes the IMDb id, and the name, type, year and date when there', () => {
    const csv = [
      'Position,Const,Created,Description,Title,Title Type,Year',
      '1,tt0903747,2024-03-05,"Great, really",Breaking Bad,TV Series,2008',
      '2,tt0816692,,,Interstellar,Movie,2014',
      '3,nm0000001,2024-01-01,,A person,,',
      '',
    ].join('\r\n');
    expect(readImdbExport('\uFEFF' + csv, 42)).toEqual([
      {
        tconst: 'tt0903747',
        title: 'Breaking Bad',
        year: 2008,
        kind: 'series',
        addedAt: Date.parse('2024-03-05'),
        source: 'imdbCsv',
      },
      {
        tconst: 'tt0816692',
        title: 'Interstellar',
        year: 2014,
        kind: 'movie',
        addedAt: 42,
        source: 'imdbCsv',
      },
    ]);
  });

  it('rejects another file', () => {
    expect(readImdbExport('Title,Date\n"Friends","1/2/26"', 1)).toBeNull();
  });
});

describe('content watchlist store', () => {
  it('asks once per batch, and takes a failed save back', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => ['tt1']);
    const store = createWatchlistStore({
      fetch,
      save: async () => {
        throw new Error('no');
      },
      onChange: () => {},
    });
    expect(store.has('tt1')).toBe(false);
    store.has('tt2');
    await vi.runAllTimersAsync();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(['tt1', 'tt2']);
    expect(store.has('tt1')).toBe(true);
    await expect(
      store.set({ tconst: 'tt2', on: true, title: '', year: 0, kind: 'movie', service: 'prime' }),
    ).rejects.toThrow('no');
    expect(store.has('tt2')).toBe(false);
    vi.useRealTimers();
  });
});
