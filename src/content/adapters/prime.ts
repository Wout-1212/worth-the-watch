import type { SiteAdapter, TileInfo } from './types';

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

  badgeAnchor(tile) {
    return tile.element.querySelector<HTMLElement>('[data-testid="packshot"]') ?? tile.element;
  },

  // Prime puts its own labels ("TRENDING", "TOP 10", "TOP DRAMA") top-right
  // and its logo bottom-right; top-left is free (checked live 2026-11-22).
  badgePosition: 'top-left',

  observedAttributes: ['data-card-title', 'href'],
};

export interface ParsedTitle {
  title: string;
  altTitles: string[];
  season?: number;
  year?: number;
}

// "series" is the British word for a season: "Top Gear: Series 21".
const SEASON_WORDS = 'season|series|seizoen|saison|staffel|temporada|stagione';
const ORDINALS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

/** An optional "Part 1" after a season: "The Stinky & Dirty Show - Season 2 Part 1". */
const PART = String.raw`(?:\s*[-–,:]?\s*(?:part|deel|volume|vol\.?)\s*\d+)?`;

/** Season markers at the end of a title, tried in order. Each captures the number. */
const SEASON_SUFFIXES: RegExp[] = [
  // "Reacher - Season 4", "Suits Season 1", "De IRT Affaire - Seizoen 1", "Magnum P.I. ('18), Season 3"
  new RegExp(String.raw`\s*[-–:,]?\s*(?:${SEASON_WORDS})\s*(\d+)${PART}$`, 'i'),
  // "Seks, Zweet en Tranen S1"
  /\s+[-–]?\s*S(\d{1,2})$/,
  // "Person of Interest: The Complete First Season", "The O.C. The Complete First Season"
  /\s*[-–:,]?\s*the complete (\w+) season$/i,
];

/** "4" -> 4, "3rd" -> 3, "First" -> 1; undefined when it isn't a number word. */
function seasonNumber(word: string): number | undefined {
  const digits = /^(\d+)(?:st|nd|rd|th)?$/i.exec(word);
  if (digits) return Number(digits[1]);
  return ORDINALS[word.toLowerCase()];
}

/** '18 -> 2018, '95 -> 1995 (anything later than next year is last century). */
function fullYear(twoDigits: number): number {
  const nextYear = (new Date().getFullYear() + 1) % 100;
  return twoDigits <= nextYear ? 2000 + twoDigits : 1900 + twoDigits;
}

/** Trailing tags that aren't part of the title. */
const FORMAT_TAG =
  /^(4k|uhd|4k uhd|hd|dubbed|subbed|extended|extended cut|director.s cut|theatrical)$/i;

/** Short all-caps channel prefix: "VRT - Onder De Radar". */
const CHANNEL_PREFIX = /^([A-Z0-9][A-Z0-9+&!]{1,9})\s+-\s+(.+)$/;

/**
 * Split a Prime tile title into the title to match plus hints.
 * Prefers false "no match" over a wrong match: anything uncertain becomes an
 * alternative title (lower confidence), not the main one.
 */
export function parsePrimeTitle(raw: string): ParsedTitle {
  let title = raw.replace(/\s+/g, ' ').trim();
  const alts: string[] = [];
  let season: number | undefined;
  let year: number | undefined;

  // Trailing [..] or (..): a region/format tag, a year, or an original title.
  const stripTrailingTags = () => {
    for (;;) {
      const m = /\s*[[(]([^\])]+)[\])]$/.exec(title);
      if (!m || m.index === 0) return;
      const inner = m[1]!.trim();
      title = title.slice(0, m.index).trim();
      const twoDigitYear = /^'(\d{2})$/.exec(inner); // "Magnum P.I. ('18)"
      if (/^(19|20)\d{2}$/.test(inner)) year = Number(inner);
      else if (twoDigitYear) year = fullYear(Number(twoDigitYear[1]));
      else if (/^[A-Z]{2}$/.test(inner) || FORMAT_TAG.test(inner)) {
        // "The Office [US]", "(4K UHD)": not part of the title
      } else alts.push(inner); // "Altijd Kerst (Forever Christmas)"
    }
  };

  // Tags can come after the season ("Bosch Season 1 (4K UHD)") or before it
  // ("Magnum P.I. ('18), Season 3"), so strip them on both sides.
  stripTrailingTags();
  for (const pattern of SEASON_SUFFIXES) {
    const m = pattern.exec(title);
    if (!m) continue;
    const n = seasonNumber(m[1]!);
    if (n) {
      season = n;
      title = title.slice(0, m.index).trim();
    }
    break;
  }
  stripTrailingTags();
  title = title.replace(/[\s,;:–-]+$/, '');

  const channel = CHANNEL_PREFIX.exec(title);
  if (channel) {
    alts.unshift(title);
    title = channel[2]!;
  }

  const result: ParsedTitle = {
    title,
    altTitles: [...new Set(alts)].filter((a) => a && a !== title),
  };
  if (season !== undefined) result.season = season;
  if (year !== undefined) result.year = year;
  return result;
}
