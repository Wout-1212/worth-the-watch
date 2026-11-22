import { writeDataset, type DatasetInfo } from '@/db/imdb';
import type { BuildPhase, BuildProgress } from '@/shared/dataset-status';
import { buildIndexChunks, buildTitleChunks } from './chunks';
import { collectRatings, collectTitles } from './collect';
import { IMDB_DATASET_HOST, IMDB_FILES } from './imdb-files';
import { countBytes, gunzipToText, lineBatches } from './lines';
import { DATASET_FORMAT, DATASET_MIN_VOTES } from './model';

/**
 * A full dataset build, start to finish. Runs inside the Web Worker.
 *
 *   ratings file (~9 MB)   -> which titles have enough votes
 *   basics file (~200 MB)  -> those titles, if they're films or series
 *   -> sorted chunks -> written to the inactive slot -> switched live
 */
export async function buildDataset(options: {
  onProgress: (p: BuildProgress) => void;
  signal: AbortSignal;
}): Promise<DatasetInfo> {
  const { onProgress, signal } = options;
  const started = Date.now();

  const { ratings } = await collectRatings(
    await download(IMDB_FILES.ratings, 'ratings', onProgress, signal),
  );
  const { titles } = await collectTitles(
    await download(IMDB_FILES.basics, 'titles', onProgress, signal),
    ratings,
  );
  ratings.clear(); // free ~50 MB before building chunks

  signal.throwIfAborted();
  onProgress({ phase: 'indexing', done: 0, total: 1 });
  const titleChunks = buildTitleChunks(titles);
  const indexChunks = buildIndexChunks(titles);
  onProgress({ phase: 'indexing', done: 1, total: 1 });

  const info: DatasetInfo = {
    format: DATASET_FORMAT,
    builtAt: Date.now(),
    minVotes: DATASET_MIN_VOTES,
    titleCount: titles.length,
    titleChunks: titleChunks.length,
    indexChunks: indexChunks.length,
    buildMs: 0, // set by writeDataset from startedAt, right before the switch
  };
  titles.length = 0;

  return writeDataset(titleChunks, indexChunks, info, {
    onProgress: ({ written, total }) => onProgress({ phase: 'writing', done: written, total }),
    signal,
    startedAt: started,
  });
}

async function download(
  file: string,
  phase: BuildPhase,
  onProgress: (p: BuildProgress) => void,
  signal: AbortSignal,
) {
  // no-store: don't keep a 200 MB copy in the browser's HTTP cache.
  const res = await fetch(IMDB_DATASET_HOST + file, { signal, cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error(`Download of ${file} failed (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  onProgress({ phase, done: 0, total });
  const body = res.body.pipeThrough(countBytes((done) => onProgress({ phase, done, total })));
  return lineBatches(gunzipToText(body));
}
