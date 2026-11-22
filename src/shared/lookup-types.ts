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
