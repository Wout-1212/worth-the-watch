import type { DatasetInfo } from '@/db/imdb';
import { DATASET_FORMAT } from '@/dataset/model';
import type { DatasetStatus, RefreshHistory } from '@/shared/dataset-status';
import type { Settings } from '@/shared/settings';

/**
 * When the IMDb data should rebuild itself next, and why. Pure, so the
 * scheduler (dataset-refresh.ts) and the dashboard tell the same story
 * (an idea from Lwolf12/show-imdb-ratings, MIT).
 *
 * Decision 2026-11-28 (docs/PROJECT.md §7.4): a full rebuild every week, not
 * a ratings-only pass: without an outside lookup service, new releases would
 * otherwise stay unrated until the next full rebuild.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const REFRESH_EVERY: Record<'weekly' | 'monthly', number> = {
  weekly: 7 * DAY,
  monthly: 30 * DAY,
};

/** Waiting time after 1, 2, 3+ failed (or cancelled) automatic attempts in a row. */
export const RETRY_AFTER = [HOUR, 6 * HOUR, 24 * HOUR] as const;

export type RefreshReason = 'age' | 'format' | 'episodes' | 'retry';

export interface RefreshPlan {
  due: boolean;
  /** Why it is due (or, when not due yet, what will make it due). */
  reason: RefreshReason | null;
  /** When the next automatic update may start; null = never by itself. */
  dueAt: number | null;
}

export interface RefreshInput {
  info: DatasetInfo | undefined;
  status: DatasetStatus;
  settings: Pick<Settings, 'refresh' | 'mode'>;
  history: RefreshHistory;
  now: number;
}

const NEVER: RefreshPlan = { due: false, reason: null, dueAt: null };

export function refreshPlan({ info, status, settings, history, now }: RefreshInput): RefreshPlan {
  // The first download is the user's own choice (and ~300 MB): never automatic.
  if (!info) return NEVER;
  if (settings.refresh === 'manual') return NEVER;

  // What would make it due, ignoring failures.
  let reason: RefreshReason;
  let dueAt: number;
  if (info.format !== DATASET_FORMAT) {
    reason = 'format'; // built by an older version: lookups may miss things
    dueAt = now;
  } else if (settings.mode === 'ratingsAndTracking' && !info.episodes) {
    reason = 'episodes'; // switched from ratings-only: get the season data
    dueAt = now;
  } else {
    reason = 'age';
    dueAt = info.builtAt + REFRESH_EVERY[settings.refresh];
  }

  // After failed or cancelled automatic attempts: wait longer each time.
  if (history.failures > 0) {
    const wait = RETRY_AFTER[Math.min(history.failures, RETRY_AFTER.length) - 1]!;
    const retryAt = history.lastAttemptAt + wait;
    if (retryAt > dueAt) {
      dueAt = retryAt;
      reason = 'retry';
    }
  }

  if (status.state === 'building') return { due: false, reason, dueAt };
  return { due: now >= dueAt, reason, dueAt };
}
