import { describe, expect, it } from 'vitest';
import { parseCsv, parseMarkedLine, readNetflixCsv } from '@/content/adapters/netflix-csv';
import type { TileLookup, TileQuery } from '@/shared/lookup-types';

/** A stand-in for the matcher over a few made-up IMDb names. */
const IMDB: Record<'movie' | 'series', string[]> = {
  movie: ['Spider-Man: Brand New Day', 'Shooter', 'Some Film'],
  series: ['Shooter', 'Star Trek: Enterprise', 'Stranger Things'],
};

const lookup = async (queries: TileQuery[]): Promise<TileLookup[]> =>
  queries.map((q) => {
    const names = IMDB[q.type!];
    // Like the real matcher, it also tries the part before a colon.
    const title =
      names.find((name) => name === q.title) ??
      names.find((name) => name === q.title.split(': ')[0]);
    return title
      ? ({ key: q.key, state: 'rated', match: { title } } as TileLookup)
      : { key: q.key, state: 'none' };
  });

const csv = (...titles: string[]) =>
  ['Title,Date', ...titles.map((t) => `"${t}","12/5/26"`)].join('\r\n');

const read = async (...titles: string[]) =>
  (await readNetflixCsv(csv(...titles), lookup)).map((e) => ({
    title: e.title,
    type: e.type,
    ...(e.season && { season: e.season }),
    ...(e.episodeIds.length && { episodes: e.episodeIds }),
  }));

describe('parseCsv', () => {
  it('reads titles and dates, leaving out the header', () => {
    expect(parseCsv('Title,Date\n"A ""quoted"" film","12/5/26"\n\n')).toEqual([
      { title: 'A "quoted" film', date: '12/5/26' },
    ]);
    expect(parseCsv('name,email\nsomething else')).toEqual([]);
  });
});

describe('parseMarkedLine', () => {
  it('reads the show and season, keeping colons in the episode name', () => {
    expect(parseMarkedLine('Avatar: Boek 3: Sozins komeet: Deel 4: Aang')).toEqual({
      title: 'Avatar',
      type: 'series',
      season: 3,
      episode: 'Sozins komeet: Deel 4: Aang',
    });
    expect(parseMarkedLine('Zero Day: Miniserie: Aflevering 6')?.season).toBe(1);
    expect(parseMarkedLine('Stranger Things: Stranger Things 2: Hoofdstuk een')).toMatchObject({
      title: 'Stranger Things',
      season: 2,
    });
    expect(parseMarkedLine('Spider-Man: Brand New Day')).toBeNull();
  });
});

describe('readNetflixCsv', () => {
  it('takes a whole name IMDb has as a film', async () => {
    expect(await read('Spider-Man: Brand New Day')).toEqual([
      { title: 'Spider-Man: Brand New Day', type: 'movie' },
    ]);
  });

  it('reads an episode of a series, also when a film has the series name', async () => {
    expect(await read('Shooter: Exfil', 'Star Trek: Enterprise: Shockwave: Part 1')).toEqual([
      { title: 'Shooter', type: 'series', season: 1, episodes: ['Exfil'] },
      {
        title: 'Star Trek: Enterprise',
        type: 'series',
        season: 1,
        episodes: ['Shockwave: Part 1'],
      },
    ]);
  });

  it('groups a show IMDb does not know, and leaves a lone unknown line a film', async () => {
    expect(await read('Onbekend: Een', 'Onbekend: Twee', 'Vreemde film: Het vervolg')).toEqual([
      { title: 'Onbekend', type: 'series', season: 1, episodes: ['Een', 'Twee'] },
      { title: 'Vreemde film: Het vervolg', type: 'movie' },
    ]);
  });

  it('marks a film IMDb only knows by the part before the colon', async () => {
    const entries = await readNetflixCsv(
      csv('Some Film: Een nieuw universum', 'Spider-Man: Brand New Day', 'Some Film'),
      lookup,
    );
    expect(entries.map((e) => e.looseName ?? false)).toEqual([true, false, false]);
  });

  it('leaves out lines without a show name', async () => {
    expect(await read(' : Aflevering 24', ' : Aflevering 23')).toEqual([]);
  });

  it('reads the month-first dates', async () => {
    const [entry] = await readNetflixCsv(csv('Some Film'), lookup);
    expect(new Date(entry!.watchedAt!).getMonth()).toBe(11);
  });
});
