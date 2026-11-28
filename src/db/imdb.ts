import { Dexie, type Table } from 'dexie';
import {
  findInIndexChunk,
  findInTitleChunk,
  type IndexChunk,
  type TitleChunk,
} from '@/dataset/chunks';
import type { TitleEntry } from '@/dataset/model';

/**
 * The IMDb database: rebuildable data only. User data (watched, matches,
 * profiles) lives in a separate database, so a rebuild can never touch it
 * (docs/PROJECT.md §7.2).
 *
 * Two slots (a/b) of the same tables. A build fills the inactive slot, then
 * flips `meta.active` in one small transaction: lookups always see either the
 * complete old data or the complete new data, never a half-built mix.
 */

export type Slot = 'a' | 'b';

export interface DatasetInfo {
  /** DATASET_FORMAT the data was built with; a mismatch means "rebuild". */
  format: number;
  builtAt: number;
  minVotes: number;
  titleCount: number;
  titleChunks: number;
  indexChunks: number;
  /** Total build time in ms (download + parse + write). */
  buildMs: number;
  /** Built with the episodes file (seasons per series). Missing in older data = false. */
  episodes?: boolean;
}

export interface MetaRecord extends DatasetInfo {
  key: 'info';
  active: Slot;
}

class ImdbDatabase extends Dexie {
  titles_a!: Table<TitleChunk, number>;
  titles_b!: Table<TitleChunk, number>;
  index_a!: Table<IndexChunk, string>;
  index_b!: Table<IndexChunk, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('wtw-imdb');
    // Only the primary key `k` is indexed: chunks are found by key range.
    this.version(1).stores({
      titles_a: 'k',
      titles_b: 'k',
      index_a: 'k',
      index_b: 'k',
      meta: 'key',
    });
  }

  titles(slot: Slot): Table<TitleChunk, number> {
    return slot === 'a' ? this.titles_a : this.titles_b;
  }

  index(slot: Slot): Table<IndexChunk, string> {
    return slot === 'a' ? this.index_a : this.index_b;
  }
}

export const imdbDb = new ImdbDatabase();

const other = (slot: Slot): Slot => (slot === 'a' ? 'b' : 'a');

export async function getDatasetInfo(): Promise<MetaRecord | undefined> {
  return imdbDb.meta.get('info');
}

/** Chunks written per bulkPut: big enough to be fast, small enough for progress updates. */
const WRITE_BATCH = 50;

export interface WriteProgress {
  written: number;
  total: number;
}

export interface WriteOptions {
  onProgress?: (p: WriteProgress) => void;
  /** Checked before every batch and before the switch: a cancel leaves the old data live. */
  signal?: AbortSignal;
  /** When the whole build started; used to record `buildMs`. */
  startedAt?: number;
}

/**
 * Store a freshly built dataset and make it the active one.
 * The previous data stays readable until the switch, then is cleared.
 * Returns the info as stored.
 */
export async function writeDataset(
  titleChunks: readonly TitleChunk[],
  indexChunks: readonly IndexChunk[],
  info: DatasetInfo,
  { onProgress, signal, startedAt }: WriteOptions = {},
): Promise<DatasetInfo> {
  const current = (await getDatasetInfo())?.active;
  const target: Slot = current ? other(current) : 'a';
  const titles = imdbDb.titles(target);
  const index = imdbDb.index(target);

  // Leftovers from an interrupted build in this slot.
  await Promise.all([titles.clear(), index.clear()]);

  const total = titleChunks.length + indexChunks.length;
  let written = 0;
  const putAll = async <T>(table: Table<T>, chunks: readonly T[]) => {
    for (let i = 0; i < chunks.length; i += WRITE_BATCH) {
      signal?.throwIfAborted();
      const batch = chunks.slice(i, i + WRITE_BATCH);
      await table.bulkPut(batch);
      written += batch.length;
      onProgress?.({ written, total });
    }
  };
  await putAll(titles, titleChunks);
  await putAll(index, indexChunks);

  // The switch: one small transaction.
  signal?.throwIfAborted();
  const stored: DatasetInfo = {
    ...info,
    buildMs: startedAt === undefined ? info.buildMs : Date.now() - startedAt,
  };
  await imdbDb.meta.put({ key: 'info', active: target, ...stored });

  // Free the space of the old slot.
  if (current) {
    await Promise.all([imdbDb.titles(current).clear(), imdbDb.index(current).clear()]);
  }
  return stored;
}

/** The chunk that would contain `key`: the last one whose first key is <= key. */
async function chunkFor<K extends number | string, C>(table: Table<C, K>, key: K) {
  return table.where('k').belowOrEqual(key).last();
}

/** One title by IMDb id number (903747 for tt0903747), in a known slot. */
export async function findTitleIn(slot: Slot, id: number): Promise<TitleEntry | null> {
  const chunk = await chunkFor(imdbDb.titles(slot), id);
  return chunk ? findInTitleChunk(chunk, id) : null;
}

/** IMDb ids whose primary or original title normalises to `key` (most votes first), in a known slot. */
export async function findIdsByTitleIn(slot: Slot, normalizedKey: string): Promise<number[]> {
  if (!normalizedKey) return [];
  const chunk = await chunkFor(imdbDb.index(slot), normalizedKey);
  return chunk ? findInIndexChunk(chunk, normalizedKey) : [];
}

/** Look up one title in the active slot. For many lookups, read the slot once and use findTitleIn. */
export async function findTitle(id: number): Promise<TitleEntry | null> {
  const info = await getDatasetInfo();
  return info ? findTitleIn(info.active, id) : null;
}

/** Title lookup in the active slot. For many lookups, use findIdsByTitleIn. */
export async function findIdsByTitle(normalizedKey: string): Promise<number[]> {
  const info = await getDatasetInfo();
  return info ? findIdsByTitleIn(info.active, normalizedKey) : [];
}

/** "Delete database" in the dashboard: removes all IMDb data (not user data). */
export async function deleteDataset(): Promise<void> {
  await imdbDb.transaction(
    'rw',
    [imdbDb.titles_a, imdbDb.titles_b, imdbDb.index_a, imdbDb.index_b, imdbDb.meta],
    async () => {
      await Promise.all(
        [imdbDb.titles_a, imdbDb.titles_b, imdbDb.index_a, imdbDb.index_b, imdbDb.meta].map((t) =>
          t.clear(),
        ),
      );
    },
  );
}
