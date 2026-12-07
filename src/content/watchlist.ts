import type { WatchlistChange } from '@/shared/lookup-types';

/**
 * The content script's copy of which titles on the page are on the watchlist.
 * Same shape as the status store (src/content/statuses.ts): answers from
 * memory, asks the background in batches, updates at once when you click.
 */

export interface WatchlistStoreOptions {
  fetch: (tconsts: string[]) => Promise<string[]>;
  save: (change: WatchlistChange) => Promise<void>;
  onChange: () => void;
  batchMs?: number;
}

export function createWatchlistStore({
  fetch,
  save,
  onChange,
  batchMs = 60,
}: WatchlistStoreOptions) {
  const known = new Map<string, boolean>(); // missing = not asked yet
  const queued = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const load = async (tconsts: string[]) => {
    if (!tconsts.length) return;
    let listed: Set<string>;
    try {
      listed = new Set(await fetch(tconsts));
    } catch (err) {
      for (const t of tconsts) if (!known.get(t)) known.delete(t); // ask again later
      console.warn('[Worth The Watch] watchlist lookup failed', err);
      return;
    }
    if (stopped) return;
    let changed = false;
    for (const t of tconsts) {
      if (known.get(t) !== listed.has(t)) changed = true;
      known.set(t, listed.has(t));
    }
    if (changed) onChange();
  };

  const flush = () => {
    timer = undefined;
    const batch = [...queued];
    queued.clear();
    void load(batch);
  };

  return {
    has(tconst: string): boolean {
      if (!known.has(tconst)) {
        known.set(tconst, false);
        queued.add(tconst);
        timer ??= setTimeout(flush, batchMs);
      }
      return known.get(tconst)!;
    },

    async set(change: WatchlistChange): Promise<void> {
      const before = known.get(change.tconst) ?? false;
      known.set(change.tconst, change.on);
      onChange();
      try {
        await save(change);
      } catch (err) {
        known.set(change.tconst, before);
        onChange();
        throw err;
      }
    },

    refresh: () => load([...known.keys()]),

    stop(): void {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
