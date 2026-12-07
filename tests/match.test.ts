import { describe, expect, it } from 'vitest';
import { TITLE_TYPE_CODES, type TitleEntry } from '@/dataset/model';
import { CONFIDENT, matchTitle, variantsOf, type MatchLookups } from '@/matching/match';
import { normalizeTitle } from '@/shared/normalize';

function title(
  id: number,
  primaryTitle: string,
  votes: number,
  type: 'movie' | 'series' = 'movie',
  startYear = 2000,
): TitleEntry {
  return {
    id,
    typeCode: type === 'movie' ? TITLE_TYPE_CODES.movie : TITLE_TYPE_CODES.tvSeries,
    rating10: 70,
    votes,
    startYear,
    endYear: 0,
    runtime: 100,
    genreMask: 0,
    primaryTitle,
    originalTitle: primaryTitle,
  };
}

/** In-memory stand-in for the IMDb database. */
function lookups(entries: TitleEntry[]): MatchLookups {
  const byKey = new Map<string, number[]>();
  for (const e of entries) {
    const key = normalizeTitle(e.primaryTitle);
    byKey.set(key, [...(byKey.get(key) ?? []), e.id]);
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  return {
    idsByTitle: async (key) => byKey.get(key) ?? [],
    titleById: async (id) => byId.get(id) ?? null,
  };
}

const DB = lookups([
  title(1, 'Interstellar', 2_300_000),
  title(2, 'Reacher', 300_000, 'series'),
  title(3, 'Reacher', 4_000), // an unrelated film with the same name
  title(10, 'The Office', 700_000, 'series', 2005), // US
  title(11, 'The Office', 180_000, 'series', 2001), // UK
  title(20, 'The Continental', 40_000, 'series'),
  title(30, 'The Covenant', 250_000, 'movie', 2023),
  title(31, 'The Covenant', 60_000, 'movie', 2006),
  title(40, 'The Lord of the Rings: The Two Towers', 1_900_000),
  title(50, 'Ballerina', 90_000, 'movie', 2025),
  title(51, 'Ballerina', 40_000, 'movie', 2023),
  title(60, 'Hannibal', 300_000, 'series', 2013),
  title(61, 'Hannibal', 290_000, 'movie', 2001),
  // Real failure: an obscure namesake "wins" because the famous film has another name on IMDb.
  title(70, "Harry Potter and the Philosopher's Stone", 459, 'movie', 2025),
  title(71, "Harry Potter and the Philosopher's Stone", 49, 'movie', 2001),
  // Real failure: a changed spelling ("Yule Log: Cozy Fireplace" -> "Yule Log") hits an obscure title.
  title(80, 'Yule Log', 163, 'movie', 2023),
  // Small local show: unique exact name, few votes, and that's fine.
  title(90, 'Jorik', 146, 'series', 2024),
  // A series with a season-year on the site.
  { ...title(100, 'Jack Ryan', 198_000, 'series', 2018), endYear: 2023 },
]);

describe('matchTitle', () => {
  it('is confident about a unique title', async () => {
    const r = await matchTitle({ title: 'Interstellar', altTitles: [], type: 'movie' }, DB);
    expect(r).toMatchObject({ confident: true, method: 'title', candidates: 1 });
    expect(r.entry?.id).toBe(1);
  });

  it('uses the type to pick between a series and a film of the same name', async () => {
    const series = await matchTitle({ title: 'Reacher', altTitles: [], type: 'series' }, DB);
    expect(series.entry?.id).toBe(2);
    expect(series.confident).toBe(true);

    const film = await matchTitle({ title: 'Hannibal', altTitles: [], type: 'movie' }, DB);
    expect(film.entry?.id).toBe(61);
  });

  it('says "uncertain" when same-named titles are close in votes', async () => {
    const r = await matchTitle({ title: 'The Office', altTitles: [], type: 'series' }, DB);
    expect(r.confident).toBe(false);
    expect(r.confidence).toBeLessThan(CONFIDENT);
    expect(r.entry?.id).toBe(10); // still kept as the suggestion
    expect(r.candidates).toBe(2);
  });

  it('uses a known year to settle it', async () => {
    const r = await matchTitle(
      { title: 'The Office', altTitles: [], type: 'series', year: 2001 },
      DB,
    );
    expect(r).toMatchObject({ confident: true, candidates: 1 });
    expect(r.entry?.id).toBe(11);
  });

  it('drops a subtitle IMDb doesn’t use, with lower confidence', async () => {
    const r = await matchTitle(
      { title: 'The Continental: From the World of John Wick', altTitles: [], type: 'series' },
      DB,
    );
    expect(r).toMatchObject({ method: 'beforeColon', confident: true });
    expect(r.confidence).toBeLessThan(0.95);
  });

  it('never rates a film on the part before the colon, unless the year fits', async () => {
    const query = { title: 'Interstellar: Another Story', altTitles: [], type: 'movie' as const };
    expect(await matchTitle(query, DB)).toMatchObject({ method: 'beforeColon', confident: false });
    expect(await matchTitle({ ...query, year: 2000 }, DB)).toMatchObject({ confident: true });
  });

  it('drops a "First Last’s" credit prefix', async () => {
    const r = await matchTitle(
      { title: "Guy Ritchie's The Covenant", altTitles: [], type: 'movie' },
      DB,
    );
    expect(r.method).toBe('noCredit');
    expect(r.entry?.id).toBe(30);
    expect(r.confident).toBe(false); // 250k vs 60k votes: not enough to be sure
  });

  it('adds a missing leading "The"', async () => {
    const r = await matchTitle(
      { title: 'Lord of the Rings: The Two Towers', altTitles: [], type: 'movie' },
      DB,
    );
    expect(r).toMatchObject({ method: 'article', confident: true });
    expect(r.entry?.id).toBe(40);
  });

  it('does not trust a subtitle drop when the short name is ambiguous', async () => {
    const r = await matchTitle(
      { title: 'BALLERINA: FROM THE WORLD OF JOHN WICK', altTitles: [], type: 'movie' },
      DB,
    );
    expect(r.method).toBe('beforeColon');
    expect(r.confident).toBe(false);
  });

  it('does not trust an obscure winner among namesakes', async () => {
    const r = await matchTitle(
      { title: "Harry Potter and the Philosopher's Stone", altTitles: [], type: 'movie' },
      DB,
    );
    expect(r.confident).toBe(false);
    expect(r.reason).toContain('few votes among namesakes');
  });

  it('does not trust an obscure hit for a changed spelling', async () => {
    const r = await matchTitle({ title: 'Yule Log: Cozy Fireplace', altTitles: [] }, DB);
    expect(r).toMatchObject({ method: 'beforeColon', confident: false });
  });

  it('trusts a small show whose exact name is unique', async () => {
    const r = await matchTitle({ title: 'Jorik', altTitles: [], type: 'series' }, DB);
    expect(r.confident).toBe(true);
  });

  it('accepts a season year within the run of a series', async () => {
    const inRun = await matchTitle(
      { title: 'Jack Ryan', altTitles: [], type: 'series', year: 2023 },
      DB,
    );
    expect(inRun).toMatchObject({ confident: true });
    expect(inRun.entry?.id).toBe(100);
  });

  it('falls back to "uncertain" when the site’s year rules out every candidate', async () => {
    // Real case: Prime's data said 1905 for a series that started in 2018.
    const r = await matchTitle(
      { title: 'Jack Ryan', altTitles: [], type: 'series', year: 1905 },
      DB,
    );
    expect(r.entry?.id).toBe(100);
    expect(r.confident).toBe(false);
    expect(r.reason).toContain('year differs (site says 1905)');
  });

  it('does not trust a film whose year is off by more than one', async () => {
    const r = await matchTitle(
      { title: 'Interstellar', altTitles: [], type: 'movie', year: 2020 },
      DB,
    );
    expect(r.confident).toBe(false);
    expect(r.reason).toContain('year differs');
  });

  it('prefers a candidate that fits the year over the fallback', async () => {
    const r = await matchTitle(
      { title: 'The Office', altTitles: [], type: 'series', year: 2001 },
      DB,
    );
    expect(r.reason).not.toContain('year differs');
  });

  it('returns no entry when nothing matches', async () => {
    const r = await matchTitle({ title: 'Some Fireplace Video', altTitles: [] }, DB);
    expect(r).toMatchObject({ entry: null, confident: false, candidates: 0 });
  });

  it('skips a name whose only candidates have the wrong type', async () => {
    const r = await matchTitle({ title: 'Interstellar', altTitles: [], type: 'series' }, DB);
    expect(r.entry).toBeNull();
  });
});

describe('variantsOf', () => {
  it('does not shorten a title whose subtitle names another work', () => {
    const variants = variantsOf({
      title: 'JUJUTSU KAISEN: Hidden Inventory / Premature Death - The Movie',
      altTitles: [],
    });
    expect(variants.map((v) => v.method)).not.toContain('beforeColon');
  });

  it('lists each normalised spelling once, cheapest first', () => {
    const variants = variantsOf({ title: 'The Office', altTitles: ['the office!'] });
    expect(variants.map((v) => v.method)).toEqual(['title', 'article']);
  });
});
