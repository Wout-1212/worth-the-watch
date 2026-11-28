/**
 * What a content script asks the background about its tiles, and what it gets
 * back. Content scripts run in the streaming site's origin and can't open the
 * extension's IndexedDB, so every lookup goes through the background.
 */

export interface TileQuery {
  /** Identifies the query in the answer (Prime id, or title/type/year). */
  key: string;
  title: string;
  altTitles: string[];
  type?: 'movie' | 'series';
  year?: number;
}

export interface MatchedTitle {
  tconst: string;
  /** 0–10, one decimal. */
  rating: number;
  votes: number;
  title: string;
  /** 0 when unknown. */
  year: number;
  kind: 'movie' | 'series';
  /** Minutes; 0 when unknown. */
  runtime: number;
  genres: string[];
  /** Series: the year it ended; 0 = still running (or unknown). */
  endYear: number;
  /** Series: episodes per season (index 0 = season 1); empty = unknown. */
  seasons: number[];
}

/** A viewer's status for a title. No status = no record (docs/PROJECT.md §7.1). */
export type WatchStatus = 'watching' | 'watched' | 'not_interested';

export const WATCH_STATUSES: readonly WatchStatus[] = ['watching', 'watched', 'not_interested'];

/** Where a status came from. `manual` always wins over the automatic sources. */
export type StatusSource = 'manual' | 'progressBar' | 'history' | 'csv' | 'auto' | 'sync';

export interface StatusChange {
  tconst: string;
  /** `null` clears the status. */
  status: WatchStatus | null;
  service: 'netflix' | 'prime' | 'disney';
  serviceId?: string;
}

/** A status the extension detected itself (never overrides a manual one, see setStatus). */
export interface AutoStatusChange extends StatusChange {
  status: WatchStatus;
  /** `progressBar`: "Continue watching" tiles. `history`: the service's watch-history page. */
  source: 'progressBar' | 'history';
  /** When it was watched (history import); epoch ms. */
  watchedAt?: number;
}

export type TileLookup =
  /** No IMDb data built yet. */
  | { key: string; state: 'noData' }
  /** No IMDb title with this name (and type/year). */
  | { key: string; state: 'none' }
  /** `rated`: shown as a fact. `uncertain`: shown as `IMDb ?`, `match` is only the best guess. */
  | {
      key: string;
      state: 'rated' | 'uncertain';
      match: MatchedTitle;
      confidence: number;
      /** Why this candidate (diagnostics). */
      reason: string;
      candidates: number;
    };
