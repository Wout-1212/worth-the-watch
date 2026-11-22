import type { SiteAdapter } from './types';

/**
 * Netflix adapter. Tile detection is V1.0 work: it will use Netflix's stable
 * `data-uia` attributes and `aria-label`s, not its hashed class names
 * (docs/PROJECT.md §6.2). Until then it finds no tiles.
 */
export const netflixAdapter: SiteAdapter = {
  service: 'netflix',

  matches(url) {
    return url.hostname === 'www.netflix.com';
  },

  findTiles() {
    return [];
  },
};
