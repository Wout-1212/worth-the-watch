import type { SiteAdapter, TileInfo } from './types';

/**
 * Netflix adapter (docs/ADAPTERS.md, "Netflix"; verified on saved pages
 * 2026-12-05, tests/fixtures/netflix/).
 *
 * Netflix's CSS classes are hashed ("default-ltr-iqcdef-cache-16qxjbe") and
 * change every release, so tiles are found through the link itself: every
 * title tile is an `<a data-uia="standard-card" href="/browse?jbv=<id>"
 * aria-label="<title>">` (`ranked-card` in the Top 10 rows). `jbv` is the
 * title's Netflix id, the same one Wikidata stores (P1874). The picture's alt
 * text is empty; the title is the link's aria-label.
 *
 * Not titles, so no tile: Netflix Games (`cloud-game-card`) and episode tiles
 * (`episodic-card`, labelled with the episode's name: "Pilot").
 * Every Netflix-specific string lives in SELECTORS.
 */
export const SELECTORS = {
  /** The link every title tile is (the older /watch/ form too). */
  link: 'a[href*="jbv="], a[href*="/watch/"]',
  /** Links that look like tiles but aren't titles: games, episodes, buttons. */
  notATile:
    '[data-uia="cloud-game-card"], [data-uia="episodic-card"], button, [role="button"], [data-uia*="play"], [data-uia*="resume"]',
  /** "Continue watching" progress: the filled part's width is the percentage. Not seen on a saved page yet. */
  progress: '.progress-completed, [data-uia*="progress"] [style*="width"]',
  /** The avatar in the account menu: its alt text is the name of the profile in use. */
  profileAvatar: '[data-uia="navigation+profile-menu+trigger"] img',
} as const;

const ID_IN_LINK = /\/watch\/(\d+)|[?&]jbv=(\d+)/;

/** Page controls that are sometimes found where a title should be. */
const NOT_A_TITLE =
  /^(play|resume|continue watching|watch now|more info|my list|add to my list|trailer|episodes?|seasons?)$/i;

/** True for something that can be a title: not a control, a score or a count. */
export function isPlausibleTitle(text: string): boolean {
  const t = text.trim();
  if (t.length < 1 || t.length > 120) return false;
  if (NOT_A_TITLE.test(t)) return false;
  if (/^\d+([.,]\d+)?\s*(\/\s*\d+|%)$/.test(t)) return false; // 7.8/10, 94%
  if (/\b(votes?|match|min)\b/i.test(t) && /\d/.test(t)) return false; // "98% Match"
  return true; // numeric titles are real (1883, 24)
}

/** Tags Netflix puts after a title that aren't part of it. */
function cleanTitle(raw: string): { title: string; season?: number } {
  let title = raw.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
  let season: number | undefined;
  const tag = /\s*[-–:,]?\s*(?:season|seizoen|saison|staffel)\s*(\d+)$/i.exec(title);
  if (tag && tag.index > 0) {
    season = Number(tag[1]);
    title = title.slice(0, tag.index).trim();
  }
  return { title, ...(season && { season }) };
}

/** nodeType instead of `instanceof HTMLElement`: works across frames (and in tests). */
const isElement = (node: ParentNode): node is HTMLElement => (node as Node).nodeType === 1;

/** The ordered title sources of a tile: the link's label (what Netflix fills in), picture alt, text. */
function titleSources(link: HTMLElement): string[] {
  return [
    link.getAttribute('aria-label'),
    link.querySelector('img[alt]:not([alt=""])')?.getAttribute('alt'),
    link.querySelector('.fallback-text')?.textContent,
  ].filter((t): t is string => !!t);
}

export const netflixAdapter: SiteAdapter = {
  service: 'netflix',
  stableIds: true,

  matches(url) {
    return url.hostname === 'www.netflix.com';
  },

  findTiles(root) {
    const links = [...root.querySelectorAll<HTMLElement>(SELECTORS.link)];
    if (isElement(root) && root.matches(SELECTORS.link)) links.unshift(root);

    const tiles: TileInfo[] = [];
    const seen = new Set<HTMLElement>();
    for (const link of links) {
      if (link.matches(SELECTORS.notATile) || link.closest(SELECTORS.notATile)) continue;
      const m = ID_IN_LINK.exec(link.getAttribute('href') ?? '');
      const serviceId = m?.[1] ?? m?.[2];
      if (!serviceId) continue;

      const element = link;
      if (seen.has(element)) continue;
      const rawTitle = titleSources(link).find(isPlausibleTitle)?.trim();
      if (!rawTitle) continue;
      seen.add(element);

      const { title, season } = cleanTitle(rawTitle);
      const tile: TileInfo = { element, serviceId, title, altTitles: [], rawTitle };
      if (season) {
        tile.season = season;
        tile.type = 'series';
      }

      const bar = element.querySelector<HTMLElement>(SELECTORS.progress);
      const width = /([\d.]+)%/.exec(bar?.getAttribute('style') ?? '')?.[1];
      if (width && Number(width) > 0) tile.progress = Number(width);
      tiles.push(tile);
    }
    return tiles;
  },

  badgePosition: 'top-left',

  // Rows are virtualised: Netflix reuses tile elements for other titles.
  observedAttributes: ['href', 'aria-label'],

  activeProfile(doc) {
    return doc.querySelector(SELECTORS.profileAvatar)?.getAttribute('alt')?.trim() || null;
  },
};
