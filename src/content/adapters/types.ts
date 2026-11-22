/**
 * The contract every streaming-service adapter implements. Adapters are the
 * only place with site-specific code (docs/PROJECT.md §10); everything else
 * (matching, badges, watched status) is shared.
 */

export type ServiceId = 'netflix' | 'prime' | 'disney';

export interface TileInfo {
  /** Element the badge attaches to. */
  element: HTMLElement;
  /** The service's own id (Netflix video id, Prime ASIN, …). Best match key. */
  serviceId?: string;
  title: string;
  year?: number;
  type?: 'movie' | 'series';
}

export interface SiteAdapter {
  service: ServiceId;
  /** True when this adapter handles the given page. */
  matches(url: URL): boolean;
  /** Find title tiles under `root` (the document, or a newly added subtree). */
  findTiles(root: ParentNode): TileInfo[];
  /** Optional custom badge placement; defaults to `tile.element`. */
  badgeAnchor?(tile: TileInfo): HTMLElement;
}
