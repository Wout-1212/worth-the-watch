/**
 * What a content script asks the background about its tiles, and what it gets
 * back. Content scripts run in the streaming site's origin and can't open the
 * extension's IndexedDB, so every lookup goes through the background.
 */

export type StreamingService = 'netflix' | 'prime' | 'disney';

export interface TileQuery {
  /** Identifies the query in the answer (Prime id, or title/type/year). */
  key: string;
  /** Which site asks: the user's match fixes are per service. */
  service: StreamingService;
  /**
   * The site's own id for the title, when it has one per title (Disney+):
   * the background maps it to an IMDb id directly where known (Wikidata).
   */
  serviceId?: string;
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
export type StatusSource =
  'manual' | 'progressBar' | 'history' | 'detailPage' | 'csv' | 'auto' | 'sync';

export interface StatusChange {
  tconst: string;
  /** `null` clears the status. */
  status: WatchStatus | null;
  service: StreamingService;
  serviceId?: string;
  /** The title's page on that service, when it's known. */
  url?: string;
}

/** Put a title on the watchlist (`on`), or take it off. */
export interface WatchlistChange {
  tconst: string;
  on: boolean;
  title: string;
  year: number;
  kind: 'movie' | 'series';
  service: StreamingService;
  serviceId?: string;
  /** The title's page on that service. */
  url?: string;
}

/** A status the extension detected itself (never overrides a manual one, see setStatus). */
export interface AutoStatusChange extends StatusChange {
  status: WatchStatus;
  /** `progressBar`: "Continue watching" tiles. `history`: the service's watch-history page. */
  source: 'progressBar' | 'history' | 'detailPage';
  /** Series: the latest season seen all of. */
  seenThrough?: number;
  /** When it was watched (history import); epoch ms. */
  watchedAt?: number;
  /** The streaming profile it was seen on (lets wrong-profile data be found later). */
  streamingProfile?: string;
}

export type TileLookup =
  /** No IMDb data built yet. */
  | { key: string; state: 'noData' }
  /** No IMDb title with this name (and type/year), or the user said "not on IMDb" (`fixed`). */
  | { key: string; state: 'none'; fixed?: boolean }
  /** `rated`: shown as a fact. `uncertain`: shown as `IMDb ?`, `match` is only the best guess. */
  | {
      key: string;
      state: 'rated' | 'uncertain';
      match: MatchedTitle;
      confidence: number;
      /** Why this candidate (diagnostics). */
      reason: string;
      candidates: number;
      /** The user fixed this match (always `rated`). */
      fixed?: boolean;
    };

/**
 * The user's fix for a title on a service: "this is tt1234567", or "this
 * isn't on IMDb" (`tconst: null`). Applies to every tile with the same
 * cleaned title and type on that service (all rows, all seasons).
 */
export interface MatchFixRequest {
  service: StreamingService;
  type?: 'movie' | 'series';
  /** The cleaned title the matcher searched for ("Reacher"). */
  title: string;
  /** As the site shows it ("Reacher - Season 2"), for the dashboard list. */
  rawTitle: string;
  serviceId?: string;
  tconst: string | null;
}
