import { describe, expect, it } from 'vitest';
import { collectEpisodes, collectRatings, collectTitles } from '@/dataset/collect';
import { gunzipToText, lineBatches } from '@/dataset/lines';
import { TITLE_TYPE_CODES } from '@/dataset/model';

const RATINGS = [
  'tconst\taverageRating\tnumVotes',
  'tt0903747\t9.5\t2707683', // Breaking Bad
  'tt0959621\t9.0\t40000', // an episode: has a rating, but is dropped by type
  'tt0000002\t5.0\t3', // too few votes
  'tt0000003\t6.0\t50', // short with too few votes for a short
  'tt0000004\t7.1\t500', // adult
  'tt0111161\t9.3\t3000000', // The Shawshank Redemption
].join('\n');

const BASICS = [
  'tconst\ttitleType\tprimaryTitle\toriginalTitle\tisAdult\tstartYear\tendYear\truntimeMinutes\tgenres',
  'tt0903747\ttvSeries\tBreaking Bad\tBreaking Bad\t0\t2008\t2013\t45\tCrime,Drama,Thriller',
  'tt0959621\ttvEpisode\tPilot\tPilot\t0\t2008\t\\N\t58\tCrime,Drama',
  'tt0000002\tmovie\tObscure\tObscure\t0\t1999\t\\N\t90\tDrama',
  'tt0000003\tshort\tA Short\tA Short\t0\t2001\t\\N\t5\tShort',
  'tt0000004\tmovie\tAdult\tAdult\t1\t2001\t\\N\t80\tAdult',
  'tt0111161\tmovie\tThe Shawshank Redemption\tThe Shawshank Redemption\t0\t1994\t\\N\t142\tDrama',
  'tt9999999\tmovie\tNo Rating\tNo Rating\t0\t2026\t\\N\t\\N\t\\N',
].join('\n');

/** Simulate a download: gzip the text and stream it in small pieces. */
function gzippedStream(text: string, pieceSize = 64): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  const plain = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += pieceSize)
        controller.enqueue(bytes.slice(i, i + pieceSize));
      controller.close();
    },
  });
  return plain.pipeThrough(
    new CompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>,
  );
}

const batchesOf = (text: string) => lineBatches(gunzipToText(gzippedStream(text)));

describe('lineBatches', () => {
  it('reassembles lines split across stream pieces', async () => {
    const lines: string[] = [];
    for await (const batch of batchesOf('first line\nsecond line\nthird')) lines.push(...batch);
    expect(lines).toEqual(['first line', 'second line', 'third']);
  });
});

describe('collectRatings + collectTitles', () => {
  it('keeps rated films and series and drops the rest', async () => {
    const { ratings, stats: rStats } = await collectRatings(batchesOf(RATINGS), 10);
    expect(rStats).toEqual({ linesRead: 6, kept: 5 });

    const { titles, stats } = await collectTitles(batchesOf(BASICS), ratings);
    expect(stats.linesRead).toBe(7);
    expect(titles.map((t) => t.primaryTitle)).toEqual(['Breaking Bad', 'The Shawshank Redemption']);

    const bb = titles[0]!;
    expect(bb).toMatchObject({
      id: 903747,
      typeCode: TITLE_TYPE_CODES.tvSeries,
      rating10: 95,
      votes: 2707683,
      startYear: 2008,
      endYear: 2013,
      runtime: 45,
    });
  });
});

describe('collectEpisodes', () => {
  const EPISODES = [
    'tconst\tparentTconst\tseasonNumber\tepisodeNumber',
    'tt0959621\ttt0903747\t1\t1',
    'tt0000101\ttt0903747\t1\t2',
    'tt0000102\ttt0903747\t3\t1', // season 2 missing in IMDb's list
    'tt0000103\ttt0903747\t0\t1', // special: ignored
    'tt0000104\ttt0903747\t\\N\t\\N', // no season number: ignored
    'tt0000105\ttt7777777\t1\t1', // a series we didn't keep
    'tt0000106\ttt0000200\t2019\t5', // talk show: season = year
    'tt0000107\ttt0000200\t1\t1',
  ].join('\n');

  it('counts episodes per season for the kept series only', async () => {
    const { seasons } = await collectEpisodes(batchesOf(EPISODES), new Set([903747, 200]));
    expect(seasons.get(903747)).toEqual([2, 0, 1]);
    expect(seasons.has(7777777)).toBe(false);
    expect(seasons.has(200)).toBe(false); // absurd season numbers: no data rather than wrong data
  });
});
