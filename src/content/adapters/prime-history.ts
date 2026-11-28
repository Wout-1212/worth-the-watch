import { parsePrimeTitle } from './prime-title';
import type { HistoryEntry, HistorySource } from './types';

/**
 * Prime Video's watch-history page (Account → Watch history,
 * https://www.primevideo.com/settings/watch-history). Prime has no export, so
 * the history is read from the page while the user has it open.
 *
 * Where the data is (from the public-domain "Watch History Exporter for
 * Amazon Prime Video", caret-collective/watch-history-exporter-for-amazon-prime-video,
 * ideas only; NOT yet verified on a saved page, see docs/ADAPTERS.md):
 * - The first part is JSON in <script type="text/template"> elements: an
 *   object with `widgets`, one of which has `widgetType: "watch-history"`
 *   and `content.content.titles`: date sections `{ date, titles: [...] }`.
 * - Each title: `{ title: { text, href }, gti, time, children? }`. `href`
 *   contains `/detail/<id>/` (the same id as on the browse tiles), `time` is
 *   epoch ms, `children` are the episodes watched (so: a series).
 * - Older entries load while scrolling, through fetch() calls returning the
 *   same widget shape. The content script can't see the page's fetch calls,
 *   so a tiny script in the page passes them on (prime-history-hook.ts).
 * - While more can load, the list ends in a <noscript> placeholder.
 */

const PAGE = /\/settings\/watch-history\b/;
const DETAIL_ID = /\/detail\/([A-Z0-9]{10,})/i;
const MORE_PLACEHOLDER = 'div[data-automation-id="activity-history-items"] > div > noscript';

/** Message the page hook posts (window.postMessage) with entries it saw in a response. */
export const HOOK_MESSAGE = 'wtw-prime-history';

interface RawTitle {
  title?: { text?: unknown; href?: unknown };
  gti?: unknown;
  time?: unknown;
  children?: unknown;
}

/** Find the watch-history widgets anywhere in a JSON value (the nesting differs per response). */
function historySections(json: unknown): unknown[] {
  const sections: unknown[] = [];
  const walk = (node: unknown, depth: number): void => {
    if (depth > 30 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    const obj = node as { widgetType?: unknown; content?: { content?: { titles?: unknown } } };
    if (obj.widgetType === 'watch-history') {
      const titles = obj.content?.content?.titles;
      if (Array.isArray(titles)) sections.push(...titles);
      return;
    }
    for (const value of Object.values(node)) walk(value, depth + 1);
  };
  walk(json, 0);
  return sections;
}

const isTime = (v: unknown): v is number =>
  typeof v === 'number' && v > 946_684_800_000 && v < 4_102_444_800_000; // 2000–2100

/**
 * Titles arrive HTML-escaped ("Tom &amp; Jerry"). DOMParser documents are
 * inert (no scripts run, nothing loads), so this only decodes text.
 */
function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${text}`, 'text/html');
  return doc.body.textContent ?? text;
}

/** History entries in a JSON value from the page; one per title (episodes folded into their series). */
export function parseHistoryJson(json: unknown): HistoryEntry[] {
  const byKey = new Map<string, HistoryEntry>();
  for (const section of historySections(json)) {
    const titles = (section as { titles?: unknown })?.titles;
    if (!Array.isArray(titles)) continue;
    for (const item of titles as RawTitle[]) {
      const text = item?.title?.text;
      if (typeof text !== 'string' || !text.trim()) continue;
      const rawTitle = decodeEntities(text).trim();
      const href = typeof item.title?.href === 'string' ? item.title.href : '';
      const serviceId = DETAIL_ID.exec(href)?.[1];
      const episodes = Array.isArray(item.children) ? (item.children as RawTitle[]) : [];
      const times = [item.time, ...episodes.map((e) => e?.time)].filter(isTime);
      const parsed = parsePrimeTitle(rawTitle);
      const episodeIds = episodes
        .map((e) => (typeof e?.gti === 'string' ? e.gti : e?.title?.text))
        .filter((id): id is string => typeof id === 'string' && id !== '');

      const entry: HistoryEntry = {
        key: serviceId ?? (typeof item.gti === 'string' ? item.gti : rawTitle),
        rawTitle,
        title: parsed.title,
        altTitles: parsed.altTitles,
        // Episodes, or a season marker in the title ("Reacher - Season 2"): a series.
        type: episodes.length || parsed.season !== undefined ? 'series' : 'movie',
        episodeIds,
        ...(parsed.season !== undefined && { season: parsed.season }),
        ...(serviceId && { serviceId }),
        ...(parsed.year !== undefined && { year: parsed.year }),
        ...(times.length && { watchedAt: Math.min(...times) }),
      };

      // The same title on several days: one entry, earliest date, all episodes.
      const seen = byKey.get(entry.key);
      if (seen) {
        seen.episodeIds = [...new Set([...seen.episodeIds, ...entry.episodeIds])];
        if (entry.type === 'series') seen.type = 'series';
        if (entry.watchedAt && (!seen.watchedAt || entry.watchedAt < seen.watchedAt)) {
          seen.watchedAt = entry.watchedAt;
        }
      } else byKey.set(entry.key, entry);
    }
  }
  return [...byKey.values()];
}

/** The history in the page's embedded JSON (the part loaded with the page). */
export function readEmbeddedHistory(doc: Document): HistoryEntry[] {
  const all: HistoryEntry[] = [];
  for (const script of doc.querySelectorAll('script[type="text/template"]')) {
    const text = script.textContent ?? '';
    if (!text.includes('watch-history')) continue; // skip unrelated templates without parsing
    try {
      all.push(...parseHistoryJson(JSON.parse(text)));
    } catch {
      // Not JSON: ignore.
    }
  }
  return all;
}

/**
 * Entries posted by the page hook. The page could post anything, so only
 * well-formed entries pass; the user still reviews them before importing.
 */
export function validEntries(data: unknown): HistoryEntry[] {
  if (!data || typeof data !== 'object') return [];
  const { source, entries } = data as { source?: unknown; entries?: unknown };
  if (source !== HOOK_MESSAGE || !Array.isArray(entries)) return [];
  return entries.filter(
    (e): e is HistoryEntry =>
      !!e &&
      typeof e.key === 'string' &&
      typeof e.rawTitle === 'string' &&
      typeof e.title === 'string' &&
      Array.isArray(e.altTitles) &&
      e.altTitles.every((a: unknown) => typeof a === 'string') &&
      (e.type === 'movie' || e.type === 'series') &&
      Array.isArray(e.episodeIds) &&
      e.episodeIds.every((id: unknown) => typeof id === 'string') &&
      (e.season === undefined || typeof e.season === 'number') &&
      (e.serviceId === undefined || typeof e.serviceId === 'string') &&
      (e.year === undefined || typeof e.year === 'number') &&
      (e.watchedAt === undefined || isTime(e.watchedAt)),
  );
}

export const primeHistory: HistorySource = {
  matches: (url) => url.hostname === 'www.primevideo.com' && PAGE.test(url.pathname),
  read: readEmbeddedHistory,
  hookScript: '/prime-history-hook.js',
  hookMessage: (data) => validEntries(data),
  hasMore: (doc) => doc.querySelector(MORE_PLACEHOLDER) !== null,
  loadMore: (doc) => {
    const win = doc.defaultView;
    win?.scrollTo(0, doc.documentElement.scrollHeight);
  },
};
