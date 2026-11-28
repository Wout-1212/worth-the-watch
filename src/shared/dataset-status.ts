import { storage } from 'wxt/utils/storage';
import type { DatasetInfo } from '@/db/imdb';

/**
 * Progress of the IMDb dataset build, shared between the background (which
 * writes it) and the extension pages (which watch it). Kept in storage rather
 * than only in messages, so a dashboard opened mid-build shows the right state.
 */

export type BuildPhase = 'ratings' | 'titles' | 'episodes' | 'indexing' | 'writing';

export interface BuildProgress {
  phase: BuildPhase;
  /** Bytes downloaded (ratings, titles) or chunks written (writing). */
  done: number;
  /** 0 when unknown. */
  total: number;
}

/** What the worker reports (worker -> offscreen -> background). */
export type BuildEvent =
  | { type: 'progress'; progress: BuildProgress }
  | { type: 'done'; info: DatasetInfo }
  | { type: 'cancelled' }
  | { type: 'error'; message: string };

export type DatasetStatus =
  | { state: 'idle' }
  | { state: 'building'; startedAt: number; progress: BuildProgress }
  | { state: 'failed'; at: number; message: string }
  | { state: 'cancelled'; at: number };

export const datasetStatus = storage.defineItem<DatasetStatus>('local:datasetStatus', {
  fallback: { state: 'idle' },
  version: 1,
});

/**
 * Share of the total build time per phase, measured on the real files
 * (docs/PROJECT.md §7.4): the titles download dominates.
 */
const PHASES: readonly { phase: BuildPhase; weight: number }[] = [
  { phase: 'ratings', weight: 0.07 },
  { phase: 'titles', weight: 0.62 },
  // Skipped in ratings-only mode: the bar then jumps this part.
  { phase: 'episodes', weight: 0.15 },
  { phase: 'indexing', weight: 0.09 },
  { phase: 'writing', weight: 0.07 },
];

/** Overall progress from 0 to 1, for a single progress bar. */
export function overallProgress(progress: BuildProgress): number {
  let before = 0;
  for (const { phase, weight } of PHASES) {
    if (phase === progress.phase) {
      const part = progress.total > 0 ? Math.min(1, progress.done / progress.total) : 0;
      return before + weight * part;
    }
    before += weight;
  }
  return 0;
}
