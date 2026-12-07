import { describe, expect, it } from 'vitest';
import type { DetailInfo } from '@/content/adapters/types';
import { detailAllowed, detailStatus } from '@/content/detail-status';
import type { MatchedTitle, TileLookup } from '@/shared/lookup-types';

const match = (overrides: Partial<MatchedTitle> = {}): MatchedTitle => ({
  tconst: 'tt0903747',
  rating: 9.5,
  votes: 2_000_000,
  title: 'Breaking Bad',
  year: 2008,
  kind: 'series',
  runtime: 49,
  genres: [],
  endYear: 2013,
  seasons: [7, 13, 13, 13, 16],
  ...overrides,
});

const series = (season: number, episodes: number[]): DetailInfo => ({
  title: 'Breaking Bad',
  altTitles: [],
  rawTitle: 'Breaking Bad',
  type: 'series',
  season,
  episodes,
});
const film = (progress: DetailInfo['progress']): DetailInfo => ({
  title: 'Elf',
  altTitles: [],
  rawTitle: 'Elf',
  type: 'movie',
  ...(progress !== undefined && { progress }),
});
const all = (n: number, p: number) => Array.from({ length: n }, () => p);

describe('detailStatus: films', () => {
  it('Watched when (nearly) finished, Watching when started, nothing when untouched', () => {
    const elf = match({ kind: 'movie', endYear: 0, seasons: [] });
    expect(detailStatus(film(95), elf)?.status).toBe('watched');
    expect(detailStatus(film(90), elf)?.status).toBe('watched');
    expect(detailStatus(film(40), elf)?.status).toBe('watching');
    expect(detailStatus(film('started'), elf)?.status).toBe('watching');
    expect(detailStatus(film(0), elf)).toBeNull();
    expect(detailStatus(film(undefined), elf)).toBeNull();
  });
});

describe('detailStatus: series', () => {
  it('nothing when no episode was started', () => {
    expect(detailStatus(series(1, all(7, 0)), match())).toBeNull();
  });

  it('Watching as soon as one episode was started', () => {
    expect(detailStatus(series(1, [100, 40, 0, 0, 0, 0, 0]), match())?.status).toBe('watching');
  });

  it('Watched: the last season of an ended series, every episode finished', () => {
    const decision = detailStatus(series(5, all(16, 100)), match());
    expect(decision?.status).toBe('watched');
    expect(decision?.reason).toContain('last season');
  });

  it('only Watching when the series is still running, even if all is seen', () => {
    expect(detailStatus(series(5, all(16, 100)), match({ endYear: 0 }))?.status).toBe('watching');
  });

  it('only Watching when it is not the last season', () => {
    expect(detailStatus(series(4, all(13, 100)), match())?.status).toBe('watching');
  });

  it('only Watching when too few episodes are shown, or one is unfinished', () => {
    expect(detailStatus(series(5, all(10, 100)), match())?.status).toBe('watching'); // 10 of 16
    expect(detailStatus(series(5, [...all(15, 100), 50]), match())?.status).toBe('watching');
  });

  it('tolerates a few episodes difference with IMDb (80%)', () => {
    expect(detailStatus(series(5, all(13, 95)), match())?.status).toBe('watched'); // 13 of 16
  });

  it('never Watched without season data from IMDb', () => {
    expect(detailStatus(series(1, all(7, 100)), match({ seasons: [] }))?.status).toBe('watching');
  });
});

describe('detailStatus: how far you are', () => {
  it('notes a season once every episode of it is finished', () => {
    const running = match({ endYear: 0 });
    expect(detailStatus(series(2, all(13, 100)), running)?.seenThrough).toBe(2);
    expect(detailStatus(series(2, [...all(12, 100), 20]), running)?.seenThrough).toBeUndefined();
  });
});

describe('detailAllowed', () => {
  const rated = {
    key: 'k',
    state: 'rated',
    match: match(),
    confidence: 1,
    reason: '',
    candidates: 1,
  } as TileLookup;

  it('only in tracking mode, on your own profile, for a confident match', () => {
    expect(detailAllowed(true, 'own', rated)).toBe(true);
    expect(detailAllowed(true, 'unknown', rated)).toBe(true);
    expect(detailAllowed(false, 'own', rated)).toBe(false);
    expect(detailAllowed(true, 'other', rated)).toBe(false);
    expect(detailAllowed(true, 'own', { ...rated, state: 'uncertain' } as TileLookup)).toBe(false);
  });
});
