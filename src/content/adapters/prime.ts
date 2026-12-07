import { pageLink } from './links';
import { primeHistory } from './prime-history';
import { parsePrimeTitle } from './prime-title';
import type { DetailInfo, SiteAdapter, TileInfo } from './types';

/**
 * Prime Video adapter.
 *
 * Every tile is an <article data-testid="card"> with its metadata in
 * attributes (verified on saved pages, 2026-11-22, see tests/fixtures/prime/):
 *   data-card-title="Reacher - Season 4"
 *   data-card-entity-type="Movie" | "TV Show" | "EVENT" | "League"
 *   a link to /detail/<id>   (Prime's own id; one per season for series)
 *   [data-testid="packshot"]  the artwork (badge goes here)
 *   [data-testid="progress-bar"][aria-valuenow]  on "Continue watching" tiles
 * data-testid attributes exist for Amazon's own tests, so they change far
 * less often than the hashed class names.
 *
 * Tiles show no year. The page's own data (<script id="dv-web-page-hydration-data">)
 * has `releaseYear` for the rows present at page load, keyed by the same
 * /detail/ link; rows loaded while scrolling aren't in it. For series it's
 * the season's year, which the matcher takes into account.
 */

const TILE_SELECTOR = 'article[data-testid="card"]';
const ACTIVE_PROFILE = 'active-profile-';

/** nodeType instead of `instanceof HTMLElement`: works across frames (and in tests). */
const isElement = (node: ParentNode): node is HTMLElement => (node as Node).nodeType === 1;

const ENTITY_TYPES: Record<string, TileInfo['type']> = {
  Movie: 'movie',
  'TV Show': 'series',
};

const DETAIL_ID = /\/detail\/([A-Z0-9]{10,})/i;

const MIN_PLAUSIBLE_YEAR = 1910;

/** Parsed page data per script element: re-read only when the script changes (SPA navigation). */
let yearsCache: { script: Element; length: number; years: Map<string, number> } | null = null;

/** Release years from the page's own data: /detail/ id -> year. */
function pageYears(root: ParentNode): Map<string, number> {
  const doc = isElement(root) ? root.ownerDocument : (root as Document);
  const script = doc?.getElementById?.('dv-web-page-hydration-data');
  const text = script?.textContent ?? '';
  if (!script || !text) return new Map();
  if (yearsCache?.script === script && yearsCache.length === text.length) return yearsCache.years;

  const years = new Map<string, number>();
  try {
    const walk = (node: unknown, depth: number): void => {
      if (depth > 40 || !node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
      const obj = node as { releaseYear?: unknown; link?: { url?: unknown } };
      const year = Number(obj.releaseYear);
      const id = typeof obj.link?.url === 'string' ? DETAIL_ID.exec(obj.link.url)?.[1] : undefined;
      // Prime's data has placeholder years (1905 for a 2018 series, seen live
      // 2026-11-22): ignore anything that early. A year is only a hint.
      if (id && year >= MIN_PLAUSIBLE_YEAR && year <= 2100) years.set(id, year);
      for (const value of Object.values(node)) walk(value, depth + 1);
    };
    walk(JSON.parse(text), 0);
  } catch {
    // Unexpected format: no years, matching still works (with less certainty).
  }
  yearsCache = { script, length: text.length, years };
  return years;
}

export const primeAdapter: SiteAdapter = {
  service: 'prime',

  matches(url) {
    return url.hostname === 'www.primevideo.com';
  },

  findTiles(root) {
    const tiles: TileInfo[] = [];
    const candidates = [...root.querySelectorAll<HTMLElement>(TILE_SELECTOR)];
    if (isElement(root) && root.matches(TILE_SELECTOR)) candidates.unshift(root);

    const years = candidates.length ? pageYears(root) : new Map<string, number>();

    for (const element of candidates) {
      const rawTitle = element.getAttribute('data-card-title')?.trim();
      const type = ENTITY_TYPES[element.getAttribute('data-card-entity-type') ?? ''];
      if (!rawTitle || !type) continue; // sports events, leagues, placeholders

      const parsed = parsePrimeTitle(rawTitle);
      const tile: TileInfo = { element, rawTitle, type, ...parsed };

      const href = element.querySelector('a[href*="/detail/"]')?.getAttribute('href') ?? '';
      const id = DETAIL_ID.exec(href)?.[1];
      if (id) {
        tile.serviceId = id;
        const year = years.get(id);
        if (year && tile.year === undefined) tile.year = year;
      }

      const progress = Number(
        element.querySelector('[data-testid="progress-bar"]')?.getAttribute('aria-valuenow'),
      );
      if (Number.isFinite(progress) && progress > 0) tile.progress = progress;

      tiles.push(tile);
    }
    return tiles;
  },

  // The account menu on every page: data-testid="active-profile-<name>" (twice,
  // identical). Prime shows no id for the active profile, only the name.
  activeProfile(doc) {
    const testId = doc
      .querySelector(`[data-testid^="${ACTIVE_PROFILE}"]`)
      ?.getAttribute('data-testid');
    const name = testId?.slice(ACTIVE_PROFILE.length).trim();
    return name || null;
  },

  // Prime's enlarged hover preview (bigger image + the text box below it,
  // div[standard-mini-details]) all lives inside section[card-section], which
  // Prime raises above its neighbours while hovered; nothing in it clips
  // (checked live 2026-11-28 with the dev inspect shortcut). Leaving that
  // section closes the preview, so our card goes inside it.
  cardMount(tile) {
    return tile.element.querySelector<HTMLElement>('[data-testid="card-section"]');
  },

  // A title's page: /detail/<id>. Title = the title art's image alt; a season
  // selector or an episode list means a series. Episode progress:
  // [data-testid="episode-list-item"] [data-testid="progress-bar"][aria-valuenow]
  // (verified on a saved series page, 2026-11-28). Film progress: a progress
  // bar outside the episode list (not on the saved film page: checked live).
  readDetail(doc, url) {
    const id = DETAIL_ID.exec(url.pathname)?.[1];
    if (!id) return null;
    const art = doc.querySelector('h1[data-testid="title-art"]');
    const rawTitle = (
      art?.querySelector('img')?.getAttribute('alt') ||
      art?.textContent ||
      ''
    ).trim();
    if (!rawTitle) return null;
    const parsed = parsePrimeTitle(rawTitle);
    const year = Number(
      doc.querySelector(
        '[data-automation-id="release-year-badge"], [data-testid="release-year-badge"]',
      )?.textContent,
    );
    const selector = doc.querySelector('[data-testid="dp-season-selector"]');
    const episodes = [...doc.querySelectorAll('[data-testid="episode-list-item"]')];
    const percent = (bar: Element | null | undefined) => {
      const value = Number(bar?.getAttribute('aria-valuenow'));
      return Number.isFinite(value) ? value : 0;
    };
    const info: DetailInfo = {
      serviceId: id,
      title: parsed.title,
      altTitles: parsed.altTitles,
      rawTitle,
      type: selector || episodes.length ? 'series' : 'movie',
      ...(year >= 1900 && year <= 2100 && { year }),
    };
    if (info.type === 'series') {
      // The selector's text starts with the season shown: "Season 4Season 4Season 3…".
      const shown = /(?:Season|Seizoen|Saison|Staffel|Temporada)\s*(\d+)/i.exec(
        selector?.textContent ?? '',
      );
      info.season = shown ? Number(shown[1]) : (parsed.season ?? 1);
      info.episodes = episodes.map((ep) =>
        percent(ep.querySelector('[data-testid="progress-bar"]')),
      );
    } else {
      const bar = [...doc.querySelectorAll('[data-testid="progress-bar"]')].find(
        (b) => !b.closest('[data-testid="card"], [data-testid="episode-list-item"]'),
      );
      if (bar) info.progress = percent(bar);
    }
    return info;
  },

  badgeAnchor(tile) {
    return tile.element.querySelector<HTMLElement>('[data-testid="packshot"]') ?? tile.element;
  },

  // Prime puts its own labels ("TRENDING", "TOP 10", "TOP DRAMA") top-right
  // and its logo bottom-right; top-left is free (checked live 2026-11-22).
  badgePosition: 'top-left',

  titleUrl(tile) {
    const link = tile.element.querySelector('a[href*="/detail/"]');
    return pageLink(tile.element, link?.getAttribute('href'));
  },

  observedAttributes: ['data-card-title', 'href'],

  history: primeHistory,
};

export { parsePrimeTitle, type ParsedTitle } from './prime-title';
