import type { TileLookup, TileQuery } from '@/shared/lookup-types';
import { normalizeTitle } from '@/shared/normalize';
import type { SiteAdapter, TileInfo } from './adapters/types';
import { isOwnNode } from './own-nodes';

/**
 * Watches the page for tiles and gets each one looked up once.
 *
 * - MutationObserver: streaming sites add rows while you scroll and swap
 *   whole pages without reloading (SPA), so the page is rescanned (debounced)
 *   after changes.
 * - IntersectionObserver: a tile is only looked up when it comes near the
 *   screen, not all ~300 at once.
 * - Batching + de-duplication: one message per burst of tiles, and a title
 *   that appears in several rows is asked once.
 */

export interface WatcherOptions {
  adapter: SiteAdapter;
  root: Document;
  lookup: (queries: TileQuery[]) => Promise<TileLookup[]>;
  render: (tile: TileInfo, result: TileLookup) => void;
  /** Only look up tiles near the screen (default). Off in tests: happy-dom never intersects. */
  lazy?: boolean;
  /** Wait for more tiles before sending a lookup. */
  batchMs?: number;
  /** Debounce for rescans after page changes. */
  scanMs?: number;
}

export interface Watcher {
  stop(): void;
  /** Render every known tile again (e.g. after a settings change). */
  rerender(): void;
  /** Ask the background again for every tile already answered (e.g. after a match fix). */
  relookup(): void;
  /** Read the tiles again now (e.g. the site's data arrived): changed titles are looked up again. */
  rescan(): void;
}

/** Same title in several rows -> one lookup. Prime ids differ per season, titles don't. */
export function queryKey(tile: TileInfo, stableIds = false): string {
  return [
    // One id per title (Disney+): two titles with the same name stay apart.
    ...(stableIds ? [tile.serviceId ?? ''] : []),
    tile.type ?? '',
    tile.year ?? '',
    normalizeTitle(tile.title),
    ...tile.altTitles,
  ].join('|');
}

export function startWatcher(options: WatcherOptions): Watcher {
  const { adapter, root, lookup, render, lazy = true, batchMs = 60, scanMs = 250 } = options;

  const keyOf = new WeakMap<HTMLElement, string>(); // element -> the query it was last handled for
  const tiles = new Map<HTMLElement, TileInfo>(); // known tiles still on the page
  const results = new Map<string, TileLookup>();
  const waiting = new Map<string, Set<HTMLElement>>(); // query key -> tiles to render when answered
  const pending = new Map<string, TileQuery>(); // not sent yet
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let scanTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const show = (el: HTMLElement) => {
    const tile = tiles.get(el);
    const result = results.get(keyOf.get(el) ?? '');
    if (!stopped && tile && result && el.isConnected) render(tile, result);
  };

  const flush = async () => {
    flushTimer = undefined;
    const batch = [...pending.values()];
    pending.clear();
    if (!batch.length) return;
    try {
      for (const answer of await lookup(batch)) {
        results.set(answer.key, answer);
        for (const el of waiting.get(answer.key) ?? []) show(el);
        waiting.delete(answer.key);
      }
    } catch (err) {
      // E.g. the extension was reloaded; the tiles get asked again on the next scan.
      for (const q of batch) waiting.delete(q.key);
      console.warn('[Worth The Watch] lookup failed', err);
    }
  };

  const request = (el: HTMLElement) => {
    const key = keyOf.get(el);
    const tile = tiles.get(el);
    if (!key || !tile) return;
    if (results.has(key)) return show(el);
    const set = waiting.get(key);
    if (set) set.add(el);
    else {
      waiting.set(key, new Set([el]));
      pending.set(key, {
        key,
        service: adapter.service,
        ...(adapter.stableIds && tile.serviceId && { serviceId: tile.serviceId }),
        title: tile.title,
        altTitles: tile.altTitles,
        ...(tile.type && { type: tile.type }),
        ...(tile.year && { year: tile.year }),
      });
      flushTimer ??= setTimeout(() => void flush(), batchMs);
    }
  };

  const io =
    lazy && typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              io!.unobserve(entry.target);
              request(entry.target as HTMLElement);
            }
          },
          { rootMargin: '300px' }, // start a little before the tile scrolls into view
        )
      : null;

  const scan = () => {
    scanTimer = undefined;
    if (stopped) return;
    for (const tile of adapter.findTiles(root)) {
      const key = queryKey(tile, adapter.stableIds);
      tiles.set(tile.element, tile);
      if (keyOf.get(tile.element) === key) continue; // already handled, same title
      keyOf.set(tile.element, key);
      if (io) io.observe(tile.element);
      else request(tile.element);
    }
    for (const el of tiles.keys()) if (!el.isConnected) tiles.delete(el);
  };

  const mo = new MutationObserver((records) => {
    const onlyOurs = records.every(
      (r) => r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(isOwnNode),
    );
    if (onlyOurs) return;
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, scanMs);
  });
  mo.observe(root.body ?? root.documentElement, {
    childList: true,
    subtree: true,
    attributes: Boolean(adapter.observedAttributes?.length),
    ...(adapter.observedAttributes?.length && { attributeFilter: adapter.observedAttributes }),
  });

  scan();

  return {
    stop() {
      stopped = true;
      mo.disconnect();
      io?.disconnect();
      clearTimeout(scanTimer);
      clearTimeout(flushTimer);
    },
    rerender() {
      for (const el of tiles.keys()) show(el);
    },
    rescan() {
      clearTimeout(scanTimer);
      scan();
    },
    relookup() {
      // Only tiles that were looked up before: the rest still waits to come near the screen.
      const answered = new Set(results.keys());
      results.clear();
      for (const el of tiles.keys()) {
        if (el.isConnected && answered.has(keyOf.get(el) ?? '')) request(el);
      }
    },
  };
}
