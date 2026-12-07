import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { compactSchedule } from '@/background/air-dates';
import { collectEpisodes } from '@/dataset/collect';
import { setSeenThrough, setStatus, userDb } from '@/db/user';
import { airedSeason, seriesProgress, type AirEntry } from '@/shared/series-progress';

const today = '2026-12-07';
const facts = (seasons: number[], schedule: AirEntry[] = [], endYear = 0) => ({
  seasons,
  schedule,
  endYear,
  today,
});

describe('airedSeason', () => {
  it('takes IMDb without dates, and holds back a season that has one in the future', () => {
    expect(airedSeason(facts([8, 8, 8]))).toBe(3);
    expect(airedSeason(facts([8, 8, 8], [[3, 1, '2027-03-12']]))).toBe(2);
    expect(airedSeason(facts([8, 8], [[3, 1, '2027-03-12']]))).toBe(2);
  });

  it('does not count a placeholder for an announced season', () => {
    expect(airedSeason(facts([6, 12, 12, 1]))).toBe(3);
    expect(airedSeason(facts([2, 2]))).toBe(2);
    expect(airedSeason(facts([8, 0]))).toBe(1);
    expect(airedSeason(facts([1]))).toBe(1);
    // With a date that has passed, it is out after all.
    expect(airedSeason(facts([12, 2], [[2, 1, '2026-12-01']]))).toBe(2);
  });

  it('counts a season that has started, also when IMDb is behind', () => {
    expect(airedSeason(facts([8, 8], [[3, 5, '2026-12-14']]))).toBe(3);
    expect(airedSeason(facts([8, 8], [[3, 1, '2026-11-20']]))).toBe(3);
  });

  it('ignores seasons numbered by year', () => {
    expect(airedSeason(facts([8, 8], [[2026, 3, '2026-11-20']]))).toBe(2);
  });
});

describe('seriesProgress', () => {
  it('is caught up when you saw all that is out of a running series', () => {
    const state = { status: 'watching' as const, seenThrough: 2 };
    expect(seriesProgress(facts([8, 8]), state).label).toBe('caughtUp');
    expect(seriesProgress(facts([8, 8, 8]), state).label).toBeNull();
    expect(seriesProgress(facts([8, 8], [], 2020), state).label).toBeNull();
    expect(seriesProgress(facts([8, 8]), { status: 'watched' }).label).toBe('caughtUp');
    expect(seriesProgress(facts([8, 8]), { status: 'watching' }).label).toBeNull();
  });

  it('names a recently started season you have not seen, not an old one', () => {
    const state = { status: 'watching' as const, seenThrough: 2 };
    expect(seriesProgress(facts([8, 8], [[3, 1, '2026-11-20']]), state).label).toBe('newSeason');
    expect(seriesProgress(facts([8, 8, 8], [[3, 1, '2026-01-01']]), state).label).toBeNull();
  });

  it('gives the date of the next season', () => {
    const progress = seriesProgress(facts([8, 8, 8], [[3, 1, '2027-03-12']]), {
      status: 'watching',
      seenThrough: 2,
    });
    expect(progress).toEqual({ label: 'caughtUp', next: { season: 3, date: '2027-03-12' } });
  });
});

describe('compactSchedule', () => {
  const episode = (imdb: string | null, season: number, number: number, airdate: string) => ({
    season,
    number,
    airdate,
    _embedded: { show: { externals: { imdb } } },
  });

  it('keeps the next episode and premieres, plus dates that have passed', () => {
    const shows = compactSchedule(
      [
        episode('tt1', 2, 5, '2026-12-10'),
        episode('tt1', 2, 6, '2026-12-17'),
        episode('tt1', 3, 1, '2027-09-01'),
        episode(null, 1, 1, '2027-01-01'),
      ],
      {
        fetchedAt: 0,
        shows: {
          tt1: [
            [2, 1, '2026-11-01'],
            [4, 1, '2027-12-01'],
          ],
          tt2: [[5, 1, '2026-12-01']],
        },
      },
      today,
    );
    expect(shows).toEqual({
      tt1: [
        [2, 1, '2026-11-01'],
        [2, 5, '2026-12-10'],
        [3, 1, '2027-09-01'],
      ],
      tt2: [[5, 1, '2026-12-01']],
    });
  });
});

describe('setSeenThrough', () => {
  const seen = async () => (await userDb.watched.get('me:tt1'))?.seenThrough;

  it('only moves forward unless you say so, and survives a new status', async () => {
    expect(await setSeenThrough('me', 'tt1', 2)).toBe(false); // no status yet
    await setStatus('me', 'tt1', 'watching', { source: 'history' });
    await setSeenThrough('me', 'tt1', 3);
    expect(await setSeenThrough('me', 'tt1', 2)).toBe(false);
    await setStatus('me', 'tt1', 'watched', { source: 'manual' });
    expect(await seen()).toBe(3);
    await setSeenThrough('me', 'tt1', null, { exact: true });
    expect(await seen()).toBeUndefined();
  });
});

describe('collectEpisodes', () => {
  const rows = async function* (...lines: [episode: number, season: number][]) {
    yield lines.map(([e, s]) => `tt${e}\ttt0000001\t${s}\t1`);
  };

  it('leaves off announced seasons: none of their episodes has a rating', async () => {
    const episodes: [number, number][] = [
      [11, 1],
      [12, 2],
      [13, 3],
    ];
    const series = new Set([1]);
    const rated = await collectEpisodes(rows(...episodes), series, new Map([[12, 1]]));
    expect(rated.seasons.get(1)).toEqual([1, 1]);
    const unknown = await collectEpisodes(rows(...episodes), series, new Map());
    expect(unknown.seasons.get(1)).toEqual([1, 1, 1]);
    const over = await collectEpisodes(rows(...episodes), series, new Map([[12, 1]]), series);
    expect(over.seasons.get(1)).toEqual([1, 1, 1]);
  });
});
