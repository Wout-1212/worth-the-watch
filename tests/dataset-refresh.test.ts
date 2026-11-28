// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { handleBuildEvent } from '@/background/dataset-build';
import { maybeRefresh } from '@/background/dataset-refresh';
import { refreshPlan, RETRY_AFTER, type RefreshInput } from '@/background/refresh-plan';
import { DATASET_FORMAT } from '@/dataset/model';
import { deleteDataset, imdbDb, type DatasetInfo } from '@/db/imdb';
import { datasetRefresh, datasetStatus } from '@/shared/dataset-status';
import { relativeTime } from '@/shared/relative-time';
import { DEFAULT_SETTINGS, settings } from '@/shared/settings';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 28, 12);

const info = (builtAt: number, extra: Partial<DatasetInfo> = {}): DatasetInfo => ({
  format: DATASET_FORMAT,
  builtAt,
  minVotes: 10,
  titleCount: 1,
  titleChunks: 1,
  indexChunks: 1,
  buildMs: 0,
  episodes: true,
  ...extra,
});

const input = (overrides: Partial<RefreshInput> = {}): RefreshInput => ({
  info: info(NOW - 3 * DAY),
  status: { state: 'idle' },
  settings: { refresh: 'weekly', mode: 'ratingsAndTracking' },
  history: { failures: 0, lastAttemptAt: 0 },
  now: NOW,
  ...overrides,
});

describe('refreshPlan', () => {
  it('never downloads by itself before the user did it once', () => {
    expect(refreshPlan(input({ info: undefined }))).toEqual({
      due: false,
      reason: null,
      dueAt: null,
    });
  });

  it('is due a week after the last build (weekly), a month (monthly)', () => {
    const weekly = (builtAgo: number) => refreshPlan(input({ info: info(NOW - builtAgo) }));
    expect(weekly(7 * DAY - HOUR).due).toBe(false);
    expect(weekly(7 * DAY)).toMatchObject({ due: true, reason: 'age', dueAt: NOW });
    expect(weekly(3 * DAY).dueAt).toBe(NOW + 4 * DAY);

    const monthly = refreshPlan(
      input({ info: info(NOW - 8 * DAY), settings: { refresh: 'monthly', mode: 'ratings' } }),
    );
    expect(monthly).toMatchObject({ due: false, dueAt: NOW + 22 * DAY });
  });

  it('never updates by itself when set to manual', () => {
    const plan = refreshPlan(
      input({ info: info(NOW - 90 * DAY), settings: { refresh: 'manual', mode: 'ratings' } }),
    );
    expect(plan).toEqual({ due: false, reason: null, dueAt: null });
  });

  it('updates at once when the data is from an older version, or lacks the episodes', () => {
    expect(
      refreshPlan(input({ info: info(NOW - HOUR, { format: DATASET_FORMAT - 1 }) })),
    ).toMatchObject({
      due: true,
      reason: 'format',
    });
    expect(refreshPlan(input({ info: info(NOW - HOUR, { episodes: false }) }))).toMatchObject({
      due: true,
      reason: 'episodes',
    });
    // Ratings-only mode doesn't need the episodes.
    expect(
      refreshPlan(
        input({
          info: info(NOW - HOUR, { episodes: false }),
          settings: { refresh: 'weekly', mode: 'ratings' },
        }),
      ).due,
    ).toBe(false);
  });

  it('is not due while a build runs', () => {
    const building = {
      state: 'building',
      startedAt: NOW,
      progress: { phase: 'titles', done: 0, total: 0 },
    } as const;
    expect(refreshPlan(input({ info: info(NOW - 30 * DAY), status: building })).due).toBe(false);
  });

  it('waits longer after each failed automatic attempt: 1 h, 6 h, then 24 h', () => {
    const after = (failures: number, sinceAttempt: number) =>
      refreshPlan(
        input({
          info: info(NOW - 8 * DAY),
          history: { failures, lastAttemptAt: NOW - sinceAttempt },
        }),
      );
    expect(after(1, 59 * 60_000)).toMatchObject({ due: false, reason: 'retry' });
    expect(after(1, RETRY_AFTER[0])).toMatchObject({ due: true });
    expect(after(2, 5 * HOUR).due).toBe(false);
    expect(after(2, 6 * HOUR).due).toBe(true);
    expect(after(5, 23 * HOUR).due).toBe(false);
    expect(after(5, 24 * HOUR).due).toBe(true);
    expect(after(0, 0).due).toBe(true); // a success reset the count
  });
});

describe('maybeRefresh', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await deleteDataset();
  });

  const builtAgo = (ms: number) => imdbDb.meta.put({ key: 'info', active: 'a', ...info(NOW - ms) });

  it('starts an automatic build when due, and not otherwise', async () => {
    const start = vi.fn(async () => {});
    expect(await maybeRefresh(start, NOW)).toBe(false); // no data yet
    await builtAgo(2 * DAY);
    expect(await maybeRefresh(start, NOW)).toBe(false);
    await builtAgo(8 * DAY);
    expect(await maybeRefresh(start, NOW)).toBe(true);
    expect(start).toHaveBeenCalledWith({ automatic: true });
  });

  it('respects the "only when I click Update now" setting', async () => {
    await builtAgo(60 * DAY);
    await settings.setValue({ ...DEFAULT_SETTINGS, refresh: 'manual' });
    const start = vi.fn(async () => {});
    expect(await maybeRefresh(start, NOW)).toBe(false);
  });
});

describe('build bookkeeping', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    // The offscreen document isn't part of the fake browser; nothing to close here.
    Object.assign(fakeBrowser, {
      offscreen: { hasDocument: async () => false, closeDocument: async () => {} },
    });
  });

  const building = (automatic: boolean) =>
    datasetStatus.setValue({
      state: 'building',
      startedAt: NOW,
      progress: { phase: 'titles', done: 0, total: 0 },
      ...(automatic && { automatic }),
    });

  it('counts failed and cancelled automatic builds, not manual ones', async () => {
    await building(true);
    await handleBuildEvent({ type: 'error', message: 'offline' });
    expect((await datasetRefresh.getValue()).failures).toBe(1);
    expect(await datasetStatus.getValue()).toMatchObject({ state: 'failed', automatic: true });

    await building(true);
    await handleBuildEvent({ type: 'cancelled' });
    expect((await datasetRefresh.getValue()).failures).toBe(2);

    await building(false);
    await handleBuildEvent({ type: 'error', message: 'offline' });
    expect((await datasetRefresh.getValue()).failures).toBe(2);
  });

  it('resets the count after any successful build', async () => {
    await datasetRefresh.setValue({ failures: 3, lastAttemptAt: NOW });
    await building(false);
    await handleBuildEvent({ type: 'done', info: info(NOW) });
    expect((await datasetRefresh.getValue()).failures).toBe(0);
  });

  it('keeps "automatic" on the status while progress comes in', async () => {
    await building(true);
    await handleBuildEvent({ type: 'progress', progress: { phase: 'writing', done: 1, total: 2 } });
    expect(await datasetStatus.getValue()).toMatchObject({ state: 'building', automatic: true });
  });
});

describe('relativeTime', () => {
  it('says how long ago or how soon, in the largest unit that fits', () => {
    expect(relativeTime(NOW - 3 * DAY, NOW)).toBe('3 days ago');
    expect(relativeTime(NOW + 4 * DAY, NOW)).toBe('in 4 days');
    expect(relativeTime(NOW + 6 * HOUR, NOW)).toBe('in 6 hours');
    expect(relativeTime(NOW - 5 * 60_000, NOW)).toBe('5 minutes ago');
    expect(relativeTime(NOW - DAY, NOW)).toBe('yesterday');
  });
});

afterEach(() => vi.restoreAllMocks());
