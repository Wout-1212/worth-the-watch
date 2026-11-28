import { describe, expect, it } from 'vitest';
import {
  buildIndexChunks,
  buildTitleChunks,
  findInIndexChunk,
  findInTitleChunk,
  type IndexChunk,
  type TitleChunk,
} from '@/dataset/chunks';
import type { TitleEntry } from '@/dataset/model';

function entry(id: number, title: string, votes: number, original = title): TitleEntry {
  return {
    id,
    typeCode: 1,
    rating10: 70,
    votes,
    startYear: 2000,
    endYear: 0,
    runtime: 100,
    genreMask: 0,
    primaryTitle: title,
    originalTitle: original,
  };
}

/** What IndexedDB will do: the last chunk whose first key is <= the wanted key. */
function chunkFor<C extends { k: number | string }>(chunks: C[], key: C['k']): C | undefined {
  return chunks.filter((c) => c.k <= key).at(-1);
}

describe('title chunks', () => {
  const entries = [entry(30, 'C', 1), entry(10, 'A', 1), entry(20, 'B', 1), entry(40, 'D', 1)];
  const chunks: TitleChunk[] = buildTitleChunks(entries, 2);

  it('sorts by id and splits into chunks keyed by their first id', () => {
    expect(chunks.map((c) => c.k)).toEqual([10, 30]);
    expect(Array.from(chunks[0]!.ids)).toEqual([10, 20]);
  });

  it('finds every entry and nothing else', () => {
    for (const e of entries) {
      expect(findInTitleChunk(chunkFor(chunks, e.id)!, e.id)?.primaryTitle).toBe(e.primaryTitle);
    }
    expect(findInTitleChunk(chunkFor(chunks, 25)!, 25)).toBeNull();
  });

  it('stores an original title only when it differs', () => {
    const [chunk] = buildTitleChunks([
      entry(1, 'Amelie', 1, 'Le fabuleux destin'),
      entry(2, 'X', 1),
    ]);
    expect(chunk!.originalTitles).toEqual(['Le fabuleux destin', '']);
    expect(findInTitleChunk(chunk!, 2)?.originalTitle).toBe('X');
  });

  it('stores episodes per season, and reads chunks built before that column existed', () => {
    const [chunk] = buildTitleChunks([
      { ...entry(1, 'Show', 1), seasons: [7, 13, 0] },
      entry(2, 'Film', 1),
    ]);
    expect(findInTitleChunk(chunk!, 1)?.seasons).toEqual([7, 13, 0]);
    expect(findInTitleChunk(chunk!, 2)?.seasons).toEqual([]);

    const old = { ...chunk! };
    delete old.seasons; // DATASET_FORMAT 1
    expect(findInTitleChunk(old, 1)?.seasons).toEqual([]);
  });
});

describe('index chunks', () => {
  const entries = [
    entry(1, 'The Office', 500, 'The Office'),
    entry(2, 'The Office', 9000),
    entry(3, 'Amélie', 800, 'Le Fabuleux Destin d’Amélie Poulain'),
    entry(4, 'Zorro', 10),
  ];
  const chunks: IndexChunk[] = buildIndexChunks(entries, 2);

  const lookup = (key: string) => {
    const chunk = chunkFor(chunks, key);
    return chunk ? findInIndexChunk(chunk, key) : [];
  };

  it('finds titles by their normalised form, most votes first', () => {
    expect(lookup('the office')).toEqual([2, 1]);
  });

  it('indexes the original title too', () => {
    expect(lookup('amelie')).toEqual([3]);
    expect(lookup('le fabuleux destin damelie poulain')).toEqual([3]);
  });

  it('returns [] for unknown titles, including keys before the first chunk', () => {
    expect(lookup('nope')).toEqual([]);
    expect(lookup('aaa')).toEqual([]);
  });

  it('keys chunks in sorted order', () => {
    const keys = chunks.map((c) => c.k);
    expect([...keys].sort()).toEqual(keys);
  });
});
