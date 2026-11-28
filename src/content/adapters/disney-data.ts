/**
 * Disney+'s own catalogue data, as the site loads it while you browse
 * (docs/ADAPTERS.md, "Disney+'s own data"). The cards only carry a sentence
 * in the interface language with a localized title; this data has, per card
 * id, the clean title, the start year and the type.
 *
 * Where: JSON responses from disney.api.edge.bamgrid.com/explore/v1.<n>/
 * (page/…, set/…, search). Per title item: `id` (= the card's data-item-id),
 * `visuals.title`, `visuals.metastringParts.releaseYearRange.startYear`, and
 * the type, hidden in the base64 `infoBlock`: it decodes to bytes containing
 * "urn:ds:cmp:eva:movie/<id>" (or series / episode / event).
 *
 * Read in the page itself by src/entrypoints/disney-data.content.ts (only the
 * page's own world sees its fetch calls) and passed to the content script
 * with window messages. Pure code: no extension APIs, so it runs in both worlds.
 */

export type DisneyKind = 'movie' | 'series' | 'episode' | 'event';

export interface DisneyTitle {
  /** The card's data-item-id. */
  id: string;
  /** Movie, series or sports event. An episode (Continue watching) is reported as its series. */
  type: 'movie' | 'series' | 'event';
  /** Localized, without branding ("Vaiana"); for an episode: the series' title. */
  title: string;
  /** Start year; not for episodes (that would be the episode's year). */
  year?: number;
}

/** Page → content script: titles seen in the site's data. */
export const DATA_MESSAGE = 'wtw-disney-data';
/** Content script → page: "I'm listening, send everything you've seen". */
export const READY_MESSAGE = 'wtw-disney-ready';

/** The catalogue responses (not telemetry, not your progress). */
export const EXPLORE_URL = /\/explore\/v1\.\d+\/(page|set|search)\b/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KIND = /urn:ds:cmp:eva:(movie|series|episode|event)\//;

/** The type hidden in an item's base64 infoBlock. Works in the page and in Node. */
export function kindOf(infoBlock: unknown): DisneyKind | null {
  if (typeof infoBlock !== 'string' || !infoBlock) return null;
  let bytes: string;
  try {
    bytes = atob(infoBlock);
  } catch {
    return null;
  }
  return (KIND.exec(bytes)?.[1] as DisneyKind | undefined) ?? null;
}

interface RawItem {
  id?: unknown;
  infoBlock?: unknown;
  visuals?: {
    title?: unknown;
    metastringParts?: { releaseYearRange?: { startYear?: unknown } };
  };
}

/** Every title in one explore response (or any JSON shaped like it). */
export function parseExplore(json: unknown): DisneyTitle[] {
  const out = new Map<string, DisneyTitle>();
  const walk = (node: unknown, depth: number): void => {
    if (!node || typeof node !== 'object' || depth > 40) return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    const item = node as RawItem;
    // Title items have a bare UUID; a detail page has "entity-<uuid>" and its
    // infoBlock names its subject (the film or series the page is about).
    // Rows also carry an id + infoBlock, but theirs names no title kind.
    const pageSubject = typeof item.id === 'string' && /^entity-/.test(item.id);
    const id = typeof item.id === 'string' ? item.id.replace(/^entity-/, '') : '';
    if (UUID.test(id)) {
      const kind = kindOf(item.infoBlock);
      const title = typeof item.visuals?.title === 'string' ? item.visuals.title.trim() : '';
      if (kind && title && (!pageSubject || kind === 'movie' || kind === 'series')) {
        const year = Number(item.visuals?.metastringParts?.releaseYearRange?.startYear);
        out.set(id, {
          id,
          type: kind === 'episode' ? 'series' : kind,
          title,
          ...(kind !== 'episode' && year >= 1900 && year <= 2100 && { year }),
        });
        // A title's own children aren't other titles; a page's are (its rows).
        if (!pageSubject) return;
      }
    }
    for (const value of Object.values(node)) walk(value, depth + 1);
  };
  walk(json, 0);
  return [...out.values()];
}

/**
 * Titles posted by the page. Anything on the page can post a message, so only
 * well-formed entries pass; a wrong one can at worst give one card the wrong
 * search text, and the matcher still decides.
 */
export function validTitles(data: unknown): DisneyTitle[] {
  if (!data || typeof data !== 'object') return [];
  const { source, titles } = data as { source?: unknown; titles?: unknown };
  if (source !== DATA_MESSAGE || !Array.isArray(titles)) return [];
  return titles.filter(
    (t): t is DisneyTitle =>
      !!t &&
      typeof t.id === 'string' &&
      UUID.test(t.id) &&
      typeof t.title === 'string' &&
      t.title.length > 0 &&
      t.title.length < 300 &&
      (t.type === 'movie' || t.type === 'series' || t.type === 'event') &&
      (t.year === undefined || (Number.isInteger(t.year) && t.year >= 1900 && t.year <= 2100)),
  );
}

export interface DisneyCatalog {
  get(id: string): DisneyTitle | undefined;
  /** Add titles; returns how many were new or changed. */
  add(titles: DisneyTitle[]): number;
  readonly size: number;
}

export function createDisneyCatalog(): DisneyCatalog {
  const byId = new Map<string, DisneyTitle>();
  return {
    get: (id) => byId.get(id),
    add(titles) {
      let changed = 0;
      for (const t of titles) {
        const seen = byId.get(t.id);
        if (seen && seen.title === t.title && seen.type === t.type && seen.year === t.year)
          continue;
        byId.set(t.id, t);
        changed++;
      }
      return changed;
    },
    get size() {
      return byId.size;
    },
  };
}
