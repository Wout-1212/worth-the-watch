import type { SiteAdapter } from './types';

/**
 * Prime Video adapter. Tile detection is V1.0 work, built against saved HTML
 * fixtures of the real site. Tile links contain the title's ASIN
 * (`/detail/<ASIN>/`), which becomes the service id and the best match key.
 * Until then it finds no tiles.
 */
export const primeAdapter: SiteAdapter = {
  service: 'prime',

  matches(url) {
    return url.hostname === 'www.primevideo.com';
  },

  findTiles() {
    return [];
  },
};
