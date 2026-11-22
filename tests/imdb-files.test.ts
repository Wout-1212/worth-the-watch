import { describe, expect, it } from 'vitest';
import { idToTconst, parseBasicsLine, parseRatingLine, tconstToId } from '@/dataset/imdb-files';
import { genresToMask, kindOf, maskToGenres, typeCodeOf } from '@/dataset/model';

describe('tconst <-> id', () => {
  it('round-trips with padding', () => {
    expect(tconstToId('tt0903747')).toBe(903747);
    expect(idToTconst(903747)).toBe('tt0903747');
    expect(idToTconst(12345678)).toBe('tt12345678');
  });

  it('rejects non-title ids', () => {
    expect(tconstToId('nm0000123')).toBeNaN();
    expect(tconstToId('tconst')).toBeNaN();
  });
});

describe('parseRatingLine', () => {
  it('parses a row and stores the rating × 10', () => {
    expect(parseRatingLine('tt0903747\t9.5\t2707683')).toEqual({
      id: 903747,
      rating10: 95,
      votes: 2707683,
    });
  });

  it('rejects broken rows', () => {
    expect(parseRatingLine('tt0903747\t\\N\t5')).toBeNull();
    expect(parseRatingLine('garbage')).toBeNull();
  });
});

describe('parseBasicsLine', () => {
  it('parses a series row', () => {
    const row = parseBasicsLine(
      'tt0903747\ttvSeries\tBreaking Bad\tBreaking Bad\t0\t2008\t2013\t45\tCrime,Drama,Thriller',
    );
    expect(row).toEqual({
      id: 903747,
      titleType: 'tvSeries',
      primaryTitle: 'Breaking Bad',
      originalTitle: 'Breaking Bad',
      isAdult: false,
      startYear: 2008,
      endYear: 2013,
      runtimeMinutes: 45,
      genres: ['Crime', 'Drama', 'Thriller'],
    });
  });

  it('turns \\N into null / empty', () => {
    const row = parseBasicsLine('tt0000001\tmovie\tX\t\\N\t0\t\\N\t\\N\t\\N\t\\N');
    expect(row).toMatchObject({
      originalTitle: 'X',
      startYear: null,
      endYear: null,
      runtimeMinutes: null,
      genres: [],
    });
  });

  it('rejects rows with missing columns', () => {
    expect(parseBasicsLine('tt0000001\tmovie\tX')).toBeNull();
  });
});

describe('model helpers', () => {
  it('maps kept title types and their kind', () => {
    expect(typeCodeOf('tvEpisode')).toBeNull();
    expect(kindOf(typeCodeOf('tvMiniSeries')!)).toBe('series');
    expect(kindOf(typeCodeOf('tvMovie')!)).toBe('movie');
  });

  it('round-trips genres through the bit mask, including the last bit', () => {
    const genres = ['Crime', 'Drama', 'Western'];
    const mask = genresToMask(genres);
    expect(mask).toBeGreaterThan(0);
    expect(maskToGenres(mask)).toEqual(genres);
    expect(genresToMask(['Unknown-New-Genre'])).toBe(0);
  });
});
