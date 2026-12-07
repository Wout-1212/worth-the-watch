import { readNetflixCsv } from './netflix-csv';
import { netflixHistory } from './netflix-history';
import type { DetailInfo, SiteAdapter, TileInfo } from './types';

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
 *
 * Netflix's own hover preview (MINI_MODAL) and the title lightbox
 * (DETAIL_MODAL) are dialogs that open on top of the page and cover the
 * tile, and our badge with it. So they get a badge of their own: each is a
 * tile too (the dialog is the element). The preview has a `/title/<id>` link
 * (the title's id; its play button's /watch/ id is an episode's). The
 * lightbox has none: its id is `?jbv=` in the page address, when there.
 * The lightbox is also what `readDetail` reads for a status.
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
  /** Netflix's hover preview and title lightbox, which open on top of the page. */
  dialog: '[role="dialog"][data-uia^="modal-motion-container-"]',
  detailDialog: '[role="dialog"][data-uia="modal-motion-container-DETAIL_MODAL"]',
  /** The dialog's picture area (the badge goes in here); its title-art image's alt is the title. */
  dialogArt: '[data-uia="previewModal--player_container"]',
  /** In the preview: link to the title's page, /title/<id>. */
  titleLink: 'a[href*="/title/"]',
  /** Lightbox of a series: the episode list; each episode has a <progress max="1">. */
  episodeSelector: '[data-uia="episode-selector"]',
  episode: '.episode-item',
  episodeProgress: 'progress',
  /** Lightbox of a started film or series: the bar's filled width is the percentage. */
  titleProgress: '.previewModal-title-progress .progress-completed',
  /** The avatar in the account menu: its alt text is the name of the profile in use. */
  profileAvatar: '[data-uia="navigation+profile-menu+trigger"] img',
} as const;

const ID_IN_LINK = /\/watch\/(\d+)|[?&]jbv=(\d+)/;
const SEASON = /(?:Seizoen|Season|Saison|Staffel|Temporada)\s*(\d+)/i;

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

/** The title shown on a dialog: the first picture in its art area with a text (the title art). */
function dialogTitle(dialog: HTMLElement): string | undefined {
  const images = dialog.querySelectorAll(`${SELECTORS.dialogArt} img[alt]`);
  for (const image of images) {
    const alt = image.getAttribute('alt')?.trim();
    if (alt && isPlausibleTitle(alt)) return alt;
  }
  return undefined;
}

/** The title id from the page address while a lightbox is open (`?jbv=<id>`). */
function jbvOfPage(doc: Document): string | undefined {
  const search = doc.defaultView?.location?.search ?? '';
  return /[?&]jbv=(\d+)/.exec(search)?.[1];
}

/** A dialog as a tile: the preview (id from its /title/ link) or the lightbox. */
function dialogTile(dialog: HTMLElement): TileInfo | null {
  const rawTitle = dialogTitle(dialog);
  if (!rawTitle) return null;
  const isDetail = dialog.matches(SELECTORS.detailDialog);
  const serviceId = isDetail
    ? jbvOfPage(dialog.ownerDocument)
    : /\/title\/(\d+)/.exec(
        dialog.querySelector(SELECTORS.titleLink)?.getAttribute('href') ?? '',
      )?.[1];
  const { title, season } = cleanTitle(rawTitle);
  const tile: TileInfo = { element: dialog, title, altTitles: [], rawTitle };
  if (serviceId) tile.serviceId = serviceId;
  if (isDetail) tile.type = dialog.querySelector(SELECTORS.episodeSelector) ? 'series' : 'movie';
  if (season) tile.season = season;
  return tile;
}

/** Width of a progress bar's filled part in percent ("width: 61%"), or null. */
function filledWidth(bar: Element | null): number | null {
  const width = /([\d.]+)%/.exec(bar?.getAttribute('style') ?? '')?.[1];
  return width === undefined ? null : Number(width);
}

export const netflixAdapter: SiteAdapter = {
  service: 'netflix',
  stableIds: true,
  history: { ...netflixHistory, readFile: readNetflixCsv },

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

    // The dialogs: ones inside `root`, and the one `root` is in (when a part of it was just added).
    const dialogs = new Set(root.querySelectorAll<HTMLElement>(SELECTORS.dialog));
    if (isElement(root)) {
      const own = root.closest<HTMLElement>(SELECTORS.dialog);
      if (own) dialogs.add(own);
    }
    for (const dialog of dialogs) {
      const tile = dialogTile(dialog);
      if (tile) tiles.push(tile);
    }
    return tiles;
  },

  // A dialog's badge goes in its picture area; a tile's on the tile.
  badgeAnchor(tile) {
    return tile.element.matches(SELECTORS.dialog)
      ? (tile.element.querySelector<HTMLElement>(SELECTORS.dialogArt) ?? tile.element)
      : tile.element;
  },

  // Our card goes inside the dialog, so Netflix counts the pointer on it as "still on the preview".
  cardMount(tile) {
    return tile.element.matches(SELECTORS.dialog) ? tile.element : null;
  },

  badgePosition: 'top-left',

  // Rows are virtualised: Netflix reuses tile elements for other titles.
  titleUrl(tile) {
    return tile.serviceId ? `https://www.netflix.com/title/${tile.serviceId}` : undefined;
  },

  observedAttributes: ['href', 'aria-label'],

  // The title lightbox: title, kind, and how far you got. A film: the bar's
  // width (and "89 van 145m" next to it). A series: each episode has its own
  // <progress> (max 1); the season shown is in the episode list's header when
  // the series has several (assumed season 1 otherwise).
  readDetail(doc, url) {
    const dialog = doc.querySelector<HTMLElement>(SELECTORS.detailDialog);
    const rawTitle = dialog && dialogTitle(dialog);
    if (!dialog || !rawTitle) return null;
    const { title } = cleanTitle(rawTitle);
    // The year is an element of its own next to the runtime ("2026", "2 u 25m"):
    // the container's whole text runs them together.
    const year = Number(
      [...dialog.querySelectorAll('[data-uia="videoMetadata--container"] *')]
        .map((el) => /^((?:19|20)\d{2})$/.exec(el.textContent?.trim() ?? '')?.[1])
        .find(Boolean),
    );
    const serviceId = /^\d+$/.exec(url.searchParams.get('jbv') ?? '')?.[0];
    const selector = dialog.querySelector(SELECTORS.episodeSelector);

    const info: DetailInfo = {
      title,
      altTitles: [],
      rawTitle,
      type: selector ? 'series' : 'movie',
      ...(serviceId && { serviceId }),
      ...(year && { year }),
    };
    if (selector) {
      info.season = Number(SEASON.exec(selector.children[0]?.textContent ?? '')?.[1] ?? 1);
      info.episodes = [...selector.querySelectorAll(SELECTORS.episode)].map((episode) => {
        const bar = episode.querySelector(SELECTORS.episodeProgress);
        const value = Number(bar?.getAttribute('value'));
        const max = Number(bar?.getAttribute('max')) || 1;
        return bar && Number.isFinite(value) ? Math.min(100, (value / max) * 100) : 0;
      });
    } else {
      const width = filledWidth(dialog.querySelector(SELECTORS.titleProgress));
      if (width !== null) info.progress = width;
    }
    return info;
  },

  activeProfile(doc) {
    return doc.querySelector(SELECTORS.profileAvatar)?.getAttribute('alt')?.trim() || null;
  },
};
