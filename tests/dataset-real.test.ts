// @vitest-environment node
// (happy-dom applies browser CORS rules, and datasets.imdbws.com sends no CORS
// headers; the extension may fetch it only thanks to its host permission.)
import { describe, expect, it } from 'vitest';
import { buildIndexChunks, buildTitleChunks } from '@/dataset/chunks';
import { collectRatings, collectTitles } from '@/dataset/collect';
import { IMDB_DATASET_HOST, IMDB_FILES } from '@/dataset/imdb-files';
import { gunzipToText, lineBatches } from '@/dataset/lines';
import { kindOf } from '@/dataset/model';

/**
 * Opt-in measurement on IMDb's real files (~210 MB download):
 *   WTW_REAL_DATA=1 pnpm test dataset-real
 * Skipped by default and in CI. Prints counts and timings for tuning
 * DATASET_MIN_VOTES and the chunk size.
 */
const enabled = process.env.WTW_REAL_DATA === '1';

async function download(file: string) {
  const res = await fetch(IMDB_DATASET_HOST + file);
  if (!res.ok || !res.body) throw new Error(`${file}: HTTP ${res.status}`);
  return lineBatches(gunzipToText(res.body));
}

describe.skipIf(!enabled)('real IMDb dataset', () => {
  it('collects, filters and chunks the real files', { timeout: 15 * 60_000 }, async () => {
    const t0 = performance.now();
    const { ratings, stats: rStats } = await collectRatings(await download(IMDB_FILES.ratings));
    const t1 = performance.now();
    const { titles, stats: tStats } = await collectTitles(
      await download(IMDB_FILES.basics),
      ratings,
    );
    const t2 = performance.now();
    const titleChunks = buildTitleChunks(titles);
    const indexChunks = buildIndexChunks(titles);
    const t3 = performance.now();

    // Live memory (not garbage awaiting collection) needs --expose-gc:
    //   NODE_OPTIONS=--expose-gc WTW_REAL_DATA=1 pnpm test dataset-real
    const gc = (globalThis as { gc?: () => void }).gc;
    gc?.();
    const liveMb = gc ? Math.round(process.memoryUsage().heapUsed / 1024 / 1024) : 'n/a';

    const series = titles.filter((t) => kindOf(t.typeCode) === 'series').length;
    const indexKeys = indexChunks.reduce((n, c) => n + c.keys.length, 0);
    const s = (a: number, b: number) => `${((b - a) / 1000).toFixed(1)} s`;

    console.table({
      'ratings: lines read': rStats.linesRead,
      'ratings: kept (votes >= min)': rStats.kept,
      'basics: lines read': tStats.linesRead,
      'titles kept': tStats.kept,
      '  of which series': series,
      'title chunks': titleChunks.length,
      'index keys': indexKeys,
      'index chunks': indexChunks.length,
      'time: ratings (download + parse)': s(t0, t1),
      'time: basics (download + parse)': s(t1, t2),
      'time: build chunks': s(t2, t3),
      'live heap after GC (MB)': liveMb,
    });

    expect(tStats.kept).toBeGreaterThan(100_000);
    expect(titles.find((t) => t.id === 903747)?.primaryTitle).toBe('Breaking Bad');
  });
});
