import type { AutoStatusChange, StatusChange, WatchStatus } from '@/shared/lookup-types';

/**
 * The content script's copy of the statuses of the titles on the page.
 *
 * - `get` answers from memory and, for a title not asked yet, queues a fetch
 *   (batched: one message for a whole row of tiles).
 * - `set` updates memory first (the badge changes at once), then saves; if
 *   saving fails the old status comes back.
 * - `refresh` re-fetches everything known: called when another tab changed a
 *   status (the background bumps `watchedRevision`).
 * - `detected` reports a status the page shows (a progress bar), once per
 *   title per page load, batched. The background decides whether it applies;
 *   if it does, the revision bump makes every tab (this one too) refresh.
 *
 * `onChange` fires only when a status actually differs, so the usual case
 * (most titles have no status) doesn't re-render the page.
 */

export interface StatusStoreOptions {
  fetch: (tconsts: string[]) => Promise<Record<string, WatchStatus>>;
  save: (change: StatusChange) => Promise<void>;
  saveDetected: (changes: AutoStatusChange[]) => Promise<number>;
  onChange: () => void;
  batchMs?: number;
}

export interface StatusStore {
  /** The known status; `undefined` while unknown or when there is none. */
  get(tconst: string): WatchStatus | undefined;
  set(change: StatusChange): Promise<void>;
  refresh(): Promise<void>;
  detected(change: AutoStatusChange): void;
  stop(): void;
}

export function createStatusStore({
  fetch,
  save,
  saveDetected,
  onChange,
  batchMs = 60,
}: StatusStoreOptions): StatusStore {
  /** `null` = asked, no status. Missing = not asked yet. */
  const known = new Map<string, WatchStatus | null>();
  const queued = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  // "tconst:status" already detected on this page: the same status once, but
  // a title may still move on (Watching on season 1, Watched on the last season).
  const reported = new Set<string>();
  const reportKey = (c: AutoStatusChange) => `${c.tconst}:${c.status}:${c.seenThrough ?? ''}`;
  let detections: AutoStatusChange[] = [];
  let detectTimer: ReturnType<typeof setTimeout> | undefined;

  const flushDetected = () => {
    detectTimer = undefined;
    const batch = detections;
    detections = [];
    if (!batch.length || stopped) return;
    saveDetected(batch).catch((err: unknown) => {
      for (const c of batch) reported.delete(reportKey(c)); // try again on the next render
      console.warn('[Worth The Watch] saving detected statuses failed', err);
    });
  };

  const load = async (tconsts: string[]) => {
    if (!tconsts.length) return;
    let answer: Record<string, WatchStatus>;
    try {
      answer = await fetch(tconsts);
    } catch (err) {
      // E.g. the extension was reloaded; forget them so a later render asks again.
      for (const t of tconsts) if (known.get(t) === null) known.delete(t);
      console.warn('[Worth The Watch] status lookup failed', err);
      return;
    }
    if (stopped) return;
    let changed = false;
    for (const t of tconsts) {
      const status = answer[t] ?? null;
      if (known.get(t) !== status) changed = true;
      known.set(t, status);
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
    get(tconst) {
      if (!known.has(tconst)) {
        known.set(tconst, null);
        queued.add(tconst);
        timer ??= setTimeout(flush, batchMs);
      }
      return known.get(tconst) ?? undefined;
    },

    async set(change) {
      const before = known.get(change.tconst) ?? null;
      known.set(change.tconst, change.status);
      onChange();
      try {
        await save(change);
      } catch (err) {
        known.set(change.tconst, before);
        onChange();
        throw err;
      }
    },

    refresh() {
      return load([...known.keys()]);
    },

    detected(change) {
      if (reported.has(reportKey(change))) return;
      reported.add(reportKey(change));
      detections.push(change);
      detectTimer ??= setTimeout(flushDetected, batchMs);
    },

    stop() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(detectTimer);
    },
  };
}
