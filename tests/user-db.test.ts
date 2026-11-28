// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteDataset } from '@/db/imdb';
import {
  countByStatus,
  DEFAULT_PROFILE_ID,
  ensureDefaultProfile,
  getStatuses,
  setStatus,
  userDb,
} from '@/db/user';

const P = DEFAULT_PROFILE_ID;
const manual = { source: 'manual' as const, service: 'prime' };

describe('user database', () => {
  beforeEach(async () => {
    await Promise.all([userDb.profiles.clear(), userDb.watched.clear()]);
  });

  it('creates the default profile once', async () => {
    const first = await ensureDefaultProfile('Me');
    const second = await ensureDefaultProfile('Ik');
    expect(second).toEqual(first);
    expect(await userDb.profiles.count()).toBe(1);
  });

  it('sets, reads and clears a status', async () => {
    expect(await setStatus(P, 'tt0816692', 'watched', manual)).toBe(true);
    expect(await getStatuses(P, ['tt0816692', 'tt0000001'])).toEqual({ tt0816692: 'watched' });

    expect(await setStatus(P, 'tt0816692', null, manual)).toBe(true);
    expect(await getStatuses(P, ['tt0816692'])).toEqual({});
  });

  it('reports no change when nothing changes', async () => {
    await setStatus(P, 'tt1', 'watching', manual);
    expect(await setStatus(P, 'tt1', 'watching', manual)).toBe(false);
    expect(await setStatus(P, 'tt2', null, manual)).toBe(false);
  });

  it('keeps statuses per profile', async () => {
    await setStatus('alex', 'tt1', 'watched', manual);
    await setStatus('partner', 'tt1', 'not_interested', manual);
    expect(await getStatuses('alex', ['tt1'])).toEqual({ tt1: 'watched' });
    expect(await getStatuses('partner', ['tt1'])).toEqual({ tt1: 'not_interested' });
  });

  it('never lets an automatic source overwrite or clear a manual status', async () => {
    await setStatus(P, 'tt1', 'watched', manual);
    expect(await setStatus(P, 'tt1', 'watching', { source: 'progressBar' })).toBe(false);
    expect(await setStatus(P, 'tt1', null, { source: 'progressBar' })).toBe(false);
    expect(await getStatuses(P, ['tt1'])).toEqual({ tt1: 'watched' });
  });

  it('lets automatic sources only move a status forward', async () => {
    const auto = (source: 'progressBar' | 'history') => ({ source, service: 'prime' });
    expect(await setStatus(P, 'tt1', 'watching', auto('progressBar'))).toBe(true);
    expect(await setStatus(P, 'tt1', 'watched', auto('history'))).toBe(true);
    // A progress bar later (rewatching) doesn't turn Watched back into Watching.
    expect(await setStatus(P, 'tt1', 'watching', auto('progressBar'))).toBe(false);
    expect(await setStatus(P, 'tt1', null, auto('history'))).toBe(false);
    expect(await getStatuses(P, ['tt1'])).toEqual({ tt1: 'watched' });
  });

  it('never lets an automatic source replace Not interested', async () => {
    await setStatus(P, 'tt1', 'not_interested', manual);
    expect(await setStatus(P, 'tt1', 'watched', { source: 'history' })).toBe(false);
  });

  it('stores the date from the history and keeps the earliest one', async () => {
    await setStatus(P, 'tt1', 'watched', { source: 'history', watchedAt: 5000, now: 9000 });
    await setStatus(P, 'tt2', 'watched', { source: 'history', watchedAt: 5000, now: 9000 });
    await setStatus(P, 'tt2', 'watched', { ...manual, watchedAt: 3000, now: 9500 });
    expect((await userDb.watched.get(`${P}:tt1`))?.watchedAt).toBe(5000);
    expect((await userDb.watched.get(`${P}:tt2`))?.watchedAt).toBe(3000);
  });

  it('lets a manual status replace an automatic one', async () => {
    await setStatus(P, 'tt1', 'watching', { source: 'progressBar' });
    expect(await setStatus(P, 'tt1', 'watched', manual)).toBe(true);
    expect((await userDb.watched.get(`${P}:tt1`))?.source).toBe('manual');
  });

  it('keeps the first watched date and the service id', async () => {
    await setStatus(P, 'tt1', 'watched', { ...manual, serviceId: 'amzn1.x', now: 1000 });
    await setStatus(P, 'tt1', 'watching', { ...manual, now: 2000 });
    await setStatus(P, 'tt1', 'watched', { ...manual, now: 3000 });
    const record = await userDb.watched.get(`${P}:tt1`);
    expect(record).toMatchObject({ watchedAt: 1000, updatedAt: 3000, serviceId: 'amzn1.x' });
  });

  it('counts per status for one profile', async () => {
    await setStatus(P, 'tt1', 'watched', manual);
    await setStatus(P, 'tt2', 'watched', manual);
    await setStatus(P, 'tt3', 'watching', manual);
    await setStatus('other', 'tt4', 'watched', manual);
    expect(await countByStatus(P)).toEqual({ watched: 2, watching: 1, not_interested: 0 });
  });

  it('is untouched when the IMDb data is deleted', async () => {
    await setStatus(P, 'tt1', 'watched', manual);
    await deleteDataset();
    expect(await getStatuses(P, ['tt1'])).toEqual({ tt1: 'watched' });
  });
});
