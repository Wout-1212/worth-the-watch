import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { followWatching, listCurrentlyWatching } from '@/background/follow-watching';
import { addToWatchlist, getListed, getWatchlist, setStatus, userDb } from '@/db/user';

vi.mock('@/background/lookup', () => ({
  previewTitle: async (tconst: string) => ({ tconst, title: 'A show', year: 2020, kind: 'series' }),
}));

const change = { tconst: 'tt1', service: 'netflix' as const };

describe('the watchlist follows Watching', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await userDb.watchlist.clear();
    await userDb.watched.clear();
  });

  it('adds what becomes Watching, and keeps it when you have caught up', async () => {
    await followWatching('me', [{ ...change, status: 'watching' }]);
    expect(await getWatchlist('me')).toMatchObject([{ title: 'A show', source: 'watching' }]);
    await followWatching('me', [{ ...change, status: 'watched' }]);
    expect(await getListed('me', ['tt1'])).toEqual(['tt1']);
  });

  it('takes back only what the status added when the status is cleared', async () => {
    await addToWatchlist('me', [
      { tconst: 'tt2', title: 'Mine', year: 0, kind: 'movie', addedAt: 1, source: 'manual' },
    ]);
    await followWatching('me', [{ ...change, status: 'watching' }]);
    await followWatching('me', [
      { ...change, status: null },
      { ...change, tconst: 'tt2', status: null },
    ]);
    expect(await getListed('me', ['tt1', 'tt2'])).toEqual(['tt2']);
  });

  it('adds the titles you were already watching, once', async () => {
    await setStatus('me', 'tt1', 'watching', { source: 'history', service: 'netflix' });
    await setStatus('me', 'tt3', 'watched', { source: 'history', service: 'netflix' });
    await listCurrentlyWatching();
    expect((await getWatchlist('me')).map((r) => r.tconst)).toEqual(['tt1']);
    await userDb.watchlist.clear(); // removed by hand
    await listCurrentlyWatching();
    expect(await getWatchlist('me')).toEqual([]);
  });
});
