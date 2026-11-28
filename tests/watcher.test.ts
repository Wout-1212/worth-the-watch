import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { primeAdapter } from '@/content/adapters/prime';
import type { TileInfo } from '@/content/adapters/types';
import { startWatcher, type Watcher } from '@/content/watcher';
import type { TileLookup, TileQuery } from '@/shared/lookup-types';

const answer = (q: TileQuery): TileLookup => ({ key: q.key, state: 'none' });

function loadFixture(name: string): Document {
  const html = readFileSync(`tests/fixtures/prime/${name}.html`, 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

const settle = () => new Promise((r) => setTimeout(r, 50));

describe('startWatcher', () => {
  let watcher: Watcher | undefined;
  afterEach(() => watcher?.stop());

  it('looks up every tile of a saved page, asking each title once, in batches', async () => {
    const doc = loadFixture('home-page');
    const lookup = vi.fn(async (queries: TileQuery[]) => queries.map(answer));
    const rendered: TileInfo[] = [];

    watcher = startWatcher({
      adapter: primeAdapter,
      root: doc,
      lookup,
      render: (tile) => rendered.push(tile),
      lazy: false,
      batchMs: 5,
    });
    await settle();

    const tiles = primeAdapter.findTiles(doc);
    expect(rendered).toHaveLength(tiles.length);

    const asked = lookup.mock.calls.flatMap(([queries]) => queries.map((q) => q.key));
    expect(new Set(asked).size).toBe(asked.length); // no title asked twice
    expect(asked.length).toBeLessThan(tiles.length); // the same title in several rows: one query
    expect(lookup.mock.calls.length).toBeLessThan(5); // batched
  });

  it('picks up tiles added later (rows loading while scrolling)', async () => {
    const doc = new DOMParser().parseFromString('<main></main>', 'text/html');
    const rendered: string[] = [];
    watcher = startWatcher({
      adapter: primeAdapter,
      root: doc,
      lookup: async (qs) => qs.map(answer),
      render: (tile) => rendered.push(tile.title),
      lazy: false,
      batchMs: 5,
      scanMs: 5,
    });

    const card = doc.createElement('article');
    card.setAttribute('data-testid', 'card');
    card.setAttribute('data-card-title', 'Reacher - Season 2');
    card.setAttribute('data-card-entity-type', 'TV Show');
    doc.querySelector('main')!.append(card);

    // Wait for the result rather than a fixed time: a busy machine (CI) can be slower.
    await vi.waitFor(() => expect(rendered).toEqual(['Reacher']));
  });

  it('does not rescan for its own badges, dim overlays or hover card', async () => {
    const doc = new DOMParser().parseFromString('<main></main>', 'text/html');
    const findTiles = vi.spyOn(primeAdapter, 'findTiles');
    watcher = startWatcher({
      adapter: primeAdapter,
      root: doc,
      lookup: async (qs) => qs.map(answer),
      render: () => {},
      lazy: false,
      scanMs: 5,
    });
    const scans = findTiles.mock.calls.length;

    for (const cls of ['wtw-badge-host', 'wtw-dim', 'wtw-card-host']) {
      const el = doc.createElement('div');
      el.className = cls;
      doc.querySelector('main')!.append(el);
    }
    await settle();

    expect(findTiles.mock.calls.length).toBe(scans);
    findTiles.mockRestore();
  });

  it('asks again for every answered tile after a match fix (relookup)', async () => {
    const doc = loadFixture('home-page');
    const lookup = vi.fn(async (queries: TileQuery[]) => queries.map(answer));
    watcher = startWatcher({
      adapter: primeAdapter,
      root: doc,
      lookup,
      render: () => {},
      lazy: false,
      batchMs: 5,
    });
    await settle();
    const first = new Set(lookup.mock.calls.flatMap(([qs]) => qs.map((q) => q.key)));
    expect(lookup.mock.calls[0]![0][0]!.service).toBe('prime');

    lookup.mockClear();
    watcher.relookup();
    await settle();
    const again = new Set(lookup.mock.calls.flatMap(([qs]) => qs.map((q) => q.key)));
    expect(again).toEqual(first);
  });

  it('keeps working after a failed lookup and stops cleanly', async () => {
    const doc = loadFixture('detail-movie-page');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    watcher = startWatcher({
      adapter: primeAdapter,
      root: doc,
      lookup: async () => {
        throw new Error('Extension context invalidated');
      },
      render: () => {},
      lazy: false,
      batchMs: 5,
    });
    await settle();
    expect(warn).toHaveBeenCalled();
    watcher.stop();
    warn.mockRestore();
  });
});
