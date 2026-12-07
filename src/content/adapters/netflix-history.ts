import type { HistoryEntry, HistorySource } from './types';

/**
 * Netflix's viewing activity (Account → Profile → Viewing activity,
 * https://www.netflix.com/viewingactivity). Verified on a saved page
 * (2026-12-05). One row per thing watched, an episode or a film:
 *
 *   <div data-uia="viewing-activity-page+list-item">
 *     <span>5/12/26</span>
 *     <a data-uia="viewing-activity-page+list-item+description+title-link"
 *        href="…/title/<id>">Narcos: Seizoen 1: "La Catedral"</a>
 *
 * The link's id is that of the thing played. For a film that is the id Wikidata
 * stores (P1874), so matching is exact. For a series it is the *episode's* id
 * (checked on a full history, 2026-12-07: one show, dozens of ids), which says
 * nothing about the show: series are grouped and matched by name.
 *
 * The page shows 20 or so rows; the "Show more" button adds more. "Download all" gives the
 * same history as a file at once (netflix-csv.ts).
 */

/** `/viewingactivity` now redirects to `/settings/viewed` (seen 2026-12-07). */
const PAGE = /\/(viewingactivity|settings\/viewed)\b/i;
const ROW = '[data-uia="viewing-activity-page+list-item"]';
const TITLE_LINK = 'a[data-uia="viewing-activity-page+list-item+description+title-link"]';
const SHOW_MORE = '[data-uia="viewing-activity-page+show-more-btn"]';

/** "Season 2", "Seizoen 2", "Deel 2", "Boek 3" … (Netflix's names for a block of episodes). */
const SEASON_MARKER =
  /^(.*?):\s*(?:(?:seizoen|season|saison|staffel|temporada|stagione|series|serie|deel|part|boek|book|volume)\s*(\d+)|mini-?serie|limited series)$/i;
/** A chapter is part of the episode's name, not a season ("Stranger Things: Hoofdstuk 8"). */
const CHAPTER = /:\s*(?:hoofdstuk|chapter)\s*\d+$/i;
/** `Show: Season 1: "Episode"` or `Show: "Episode"`: everything before the quoted episode name. */
const WITH_EPISODE = /^(.*?):\s*["“„](.+?)["”]$/s;

export interface ParsedRow {
  /** The show or film, as Netflix names it. */
  title: string;
  type: 'movie' | 'series';
  season?: number;
  /** Episode name (series only). */
  episode?: string;
}

/**
 * Netflix's row text: `Show: Season N: "Episode"`, `Show: Limited series: "Episode"`,
 * `Show: "Episode"` (no season), or just `Film`. Show names may contain colons
 * ("Star Wars: Andor: Season 1: …"), so the season and episode are peeled
 * off the end.
 */
export function parseNetflixRow(text: string): ParsedRow | null {
  const raw = text.replace(/\s+/g, ' ').trim();
  const withEpisode = WITH_EPISODE.exec(raw);
  if (!withEpisode) return raw ? { title: raw, type: 'movie' } : null; // no episode name: a film

  const [, head = '', episode = ''] = withEpisode;
  const show = head.replace(CHAPTER, '');
  const marker = SEASON_MARKER.exec(show);
  const title = (marker ? marker[1]! : show).trim();
  if (!title) return null;
  // A limited series has no number: it is season 1.
  const season = marker ? Number(marker[2] ?? 1) : undefined;
  return {
    title,
    type: 'series',
    ...(season !== undefined && { season }),
    episode: episode.trim(),
  };
}

/** Day/month/year order of a list of "5/12/26" dates: the first part over 12 settles it. */
export function dateOrder(dates: string[]): 'dmy' | 'mdy' {
  for (const d of dates) {
    const [a, b] = d.split('/').map(Number);
    if (a! > 12) return 'dmy';
    if (b! > 12) return 'mdy';
  }
  return 'dmy'; // the page uses the account's language; the Dutch one is day first
}

/** "5/12/26" → epoch ms (local noon, so time zones can't move the day), or undefined. */
export function parseNetflixDate(text: string, order: 'dmy' | 'mdy'): number | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text.trim());
  if (!m) return undefined;
  const [first, second] = [Number(m[1]), Number(m[2])];
  const [day, month] = order === 'dmy' ? [first, second] : [second, first];
  const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const time = new Date(year, month - 1, day, 12).getTime();
  return Number.isFinite(time) ? time : undefined;
}

interface Row {
  id?: string;
  text: string;
  date?: string;
}

export interface DatedRow {
  parsed: ParsedRow;
  /** The row as Netflix wrote it. */
  text: string;
  watchedAt?: number;
  /** The id the row links to. */
  id?: string;
}

export function entriesFromRows(rows: Row[]): HistoryEntry[] {
  const order = dateOrder(rows.flatMap((r) => (r.date ? [r.date] : [])));
  return entriesFromParsed(
    rows.flatMap((row) => {
      const parsed = parseNetflixRow(row.text);
      if (!parsed) return [];
      const watchedAt = row.date ? parseNetflixDate(row.date, order) : undefined;
      return [{ parsed, text: row.text, watchedAt, ...(row.id && { id: row.id }) }];
    }),
  );
}

/** Fold rows (episodes, repeats) into one entry per film, and one per season of a series. */
export function entriesFromParsed(rows: DatedRow[]): HistoryEntry[] {
  const byKey = new Map<string, HistoryEntry>();
  for (const row of rows) {
    const { parsed, watchedAt } = row;
    // An episode's id is not the show's: only a film keeps it.
    const id = parsed.type === 'movie' ? row.id : undefined;
    const base = id ?? parsed.title.toLowerCase();
    // Netflix often leaves the season off season 1 ("The Big Bang Theory: "Pilot"").
    const season = parsed.type === 'series' ? (parsed.season ?? 1) : undefined;
    // A series is one entry per season, so the import can tell which seasons are seen.
    const key = season === undefined ? base : `${base}:s${season}`;

    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        key,
        rawTitle: row.text.trim(),
        title: parsed.title,
        altTitles: [],
        type: parsed.type,
        episodeIds: [],
        ...(season !== undefined && { season }),
        ...(id && { serviceId: id }),
      };
      byKey.set(key, entry);
    }
    if (parsed.episode) entry.episodeIds.push(parsed.episode);
    entry.episodeIds = [...new Set(entry.episodeIds)];
    if (watchedAt && (!entry.watchedAt || watchedAt < entry.watchedAt)) entry.watchedAt = watchedAt;
  }
  return [...byKey.values()];
}

export function readViewingActivity(doc: Document): HistoryEntry[] {
  const rows: Row[] = [];
  for (const row of doc.querySelectorAll(ROW)) {
    const link = row.querySelector(TITLE_LINK);
    const text = link?.textContent?.trim();
    if (!text) continue;
    const id = /\/title\/(\d+)/.exec(link?.getAttribute('href') ?? '')?.[1];
    const date = row.querySelector('span')?.textContent?.trim();
    rows.push({ text, ...(id && { id }), ...(date && { date }) });
  }
  return entriesFromRows(rows);
}

export const netflixHistory: HistorySource = {
  matches: (url) => url.hostname === 'www.netflix.com' && PAGE.test(url.pathname),
  read: readViewingActivity,
  stableIds: true,
  // A disabled button may only mean "still loading": keep going while it is
  // there. At the real end, the import's idle timeout stops the loading.
  hasMore: (doc) => doc.querySelector(SHOW_MORE) !== null,
  loadMore: (doc) => doc.querySelector<HTMLElement>(SHOW_MORE)?.click(),
};
