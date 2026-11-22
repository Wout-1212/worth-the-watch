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
  /** The corner that doesn't cover the site's own labels; defaults to top-right. */
  badgePosition?: BadgePosition;
  /**
   * Attributes the site changes in place when it reuses a tile element for
   * another title; the page watcher rescans when they change.
   */
  observedAttributes?: string[];
}
