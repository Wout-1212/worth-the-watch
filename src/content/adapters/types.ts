import type { TileLookup, TileQuery } from '@/shared/lookup-types';
/**
 * The contract every streaming-service adapter implements. Adapters are the
 * only place with site-specific code (docs/PROJECT.md §10); everything else
 * (matching, badges, watched status) is shared.
 */

export type ServiceId = 'netflix' | 'prime' | 'disney';

/** Corner of the artwork the badge sits in. */
export type BadgePosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface TileInfo {
  /** The tile's root element. */
  element: HTMLElement;
  /** The service's own id for the title (Prime detail id, Netflix video id, …). Best match key. */
  serviceId?: string;
  /** Cleaned title to match on ("Reacher" for "Reacher - Season 4"). */
  title: string;
  /** Other spellings worth trying, in order (lower confidence than `title`). */
  altTitles: string[];
  /** The title exactly as the site shows it, for match diagnostics. */
  rawTitle: string;
  year?: number;
  type?: 'movie' | 'series';
  /** Season number when the tile is for one season of a series. */
  season?: number;
  /** 0–100 when the tile shows a "continue watching" progress bar. */
  progress?: number;
}

export interface SiteAdapter {
  service: ServiceId;
  /** True when this adapter handles the given page. */
  matches(url: URL): boolean;
  /** Find title tiles under `root` (the document, or a newly added subtree). */
  findTiles(root: ParentNode): TileInfo[];
  /** Optional custom badge placement; defaults to `tile.element`. */
  badgeAnchor?(tile: TileInfo): HTMLElement;
  /**
   * The element the site's own hover preview of a tile lives in. The hover
   * card is placed inside it, so the site counts the pointer on our card as
   * "still on the tile" and keeps its enlarged preview open. Defaults to the
   * badge itself.
   */
  cardMount?(tile: TileInfo): HTMLElement | null;
  /** The corner that doesn't cover the site's own labels; defaults to top-right. */
  badgePosition?: BadgePosition;
  /**
   * Attributes the site changes in place when it reuses a tile element for
   * another title; the page watcher rescans when they change.
   */
  observedAttributes?: string[];
  /** The title's own page on the service (the watchlist links back to it). */
  titleUrl?(tile: TileInfo): string | undefined;
  /** The service's watch-history page, if it has one we can read. */
  history?: HistorySource;
  /**
   * Name of the streaming profile in use ("who's watching" on the site), or
   * null when the page doesn't show it. Automatic tracking only runs on the
   * user's own profile (src/shared/own-profile.ts).
   */
  activeProfile?(doc: Document): string | null;
  /**
   * One service id per title (Disney+), not per season (Prime): the id then
   * identifies a lookup on its own, and the background can map it to an IMDb
   * id directly (Wikidata).
   */
  stableIds?: boolean;
  /**
   * Start listening to data the site provides besides the page (Disney+: its
   * own catalogue responses). Call `onData` when titles may read differently
   * now; the page is then scanned again. Returns a stop function.
   */
  connect?(onData: () => void): () => void;
  /**
   * On a title's detail page: what the page says about it and how far you
   * got (src/content/detail-status.ts turns that into a status). null on
   * other pages, or when the page isn't readable (yet).
   */
  readDetail?(doc: Document, url: URL): DetailInfo | null;
}

/** What a detail page shows about its title and your progress. */
export interface DetailInfo {
  serviceId?: string;
  /** Cleaned title to match on, like TileInfo.title. */
  title: string;
  altTitles: string[];
  rawTitle: string;
  type: 'movie' | 'series';
  year?: number;
  /** Film: 0–100, or 'started' when the page only says how many minutes are left. */
  progress?: number | 'started';
  /** Series: the season shown (1 when the page has no season choice). */
  season?: number;
  /** Series: progress 0–100 of each episode shown for that season. */
  episodes?: number[];
}

/** One title from a watch history (episodes of a series folded into one entry). */
export interface HistoryEntry {
  /** Unique per title in this history (service id when known). */
  key: string;
  rawTitle: string;
  /** Cleaned title to match on, like TileInfo.title. */
  title: string;
  altTitles: string[];
  type: 'movie' | 'series';
  /**
   * IMDb doesn't know this name as a whole, so a match can only come from a
   * shortened spelling: never enough for a status.
   */
  looseName?: true;
  /** Season number, when the title says ("Reacher - Season 2"). */
  season?: number;
  /**
   * The episodes of this title in the history (ids, so the same episode
   * arriving twice counts once); empty for a film.
   */
  episodeIds: string[];
  serviceId?: string;
  year?: number;
  /** Earliest date in the history; epoch ms. */
  watchedAt?: number;
}

export interface HistorySource {
  /** True on the watch-history page. */
  matches(url: URL): boolean;
  /** The entries present in the page now. */
  read(doc: Document): HistoryEntry[];
  /** The entries' service ids identify the title: send them, for exact matches. */
  stableIds?: boolean;
  /**
   * The service's own history download, if it has one: the entries in that file
   * (none when it isn't such a file).
   */
  readFile?(
    text: string,
    lookup: (queries: TileQuery[]) => Promise<TileLookup[]>,
  ): Promise<HistoryEntry[]>;
  /**
   * Optional script to run in the page itself (web-accessible), for history
   * the page loads later; it posts window messages that `hookMessage` reads.
   */
  hookScript?: '/prime-history-hook.js';
  hookMessage?(data: unknown): HistoryEntry[];
  /** More history can still be loaded. */
  hasMore(doc: Document): boolean;
  /** Ask the page to load more (e.g. scroll to the bottom). */
  loadMore(doc: Document): void;
}
