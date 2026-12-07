import { normalizeTitle } from '@/shared/normalize';
import type { TileLookup, TileQuery } from '@/shared/lookup-types';
import { entriesFromParsed, parseNetflixDate, dateOrder, type ParsedRow } from './netflix-history';
import type { HistoryEntry } from './types';

/**
 * The file behind "Download all" on Netflix's viewing activity page
 * (NetflixViewingHistory.csv): `"Title","Date"`, newest first. Much faster than
 * loading the page, but poorer: no ids, and no quotes around episode names, so
 * `Spider-Man: Brand New Day` (a film) looks like `Trinity: De boot` (an
 * episode). A line with a season in it is an episode; for the others IMDb
 * decides:
 *
 *   1. a film with exactly this whole name          → that film
 *   2. else a series named like a part before a ":"  → an episode of it
 *   3. else a part shared with other lines           → an episode of an unknown show
 *   4. else                                          → a film
 *
 * A film of case 4 with a colon is marked `looseName`: "Spider-Man: Een nieuw
 * universum" must not become "Spider-Man".
 *
 * A line read wrongly as an episode is the only one of its "show", and the
 * import leaves a series with one episode unticked.
 */

type Lookup = (queries: TileQuery[]) => Promise<TileLookup[]>;

export interface CsvLine {
  title: string;
  date: string;
}

const LINE = /^\s*"((?:[^"]|"")*)"\s*,\s*"?(\d{1,2}\/\d{1,2}\/\d{2,4})"?\s*$/;

/** The data lines; the header (and anything else without a date) is left out. */
export function parseCsv(text: string): CsvLine[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = LINE.exec(line);
    const title = m?.[1]!.replaceAll('""', '"').replace(/\s+/g, ' ').trim();
    // ": Aflevering 3" is a show Netflix no longer names: nothing to match.
    return title && !title.startsWith(':') ? [{ title, date: m![2]! }] : [];
  });
}

/** `Show: Season 4: Episode`. The first marker counts: episode names have colons too. */
const SEASON =
  /^(.+?): (?:(?:seizoen|season|saison|staffel|temporada|stagione|series|serie|deel|part|boek|book|volume) (\d+)|mini-?serie|limited series): (.+)$/i;
/** `Stranger Things: Stranger Things 2: …`: the show's name and a number. */
const NUMBERED_SHOW = /^(.+?): \1 (\d+): (.+)$/i;

/** A line that says itself which show and season it belongs to, or null. */
export function parseMarkedLine(title: string): ParsedRow | null {
  const m = NUMBERED_SHOW.exec(title) ?? SEASON.exec(title);
  if (!m) return null;
  return { title: m[1]!, type: 'series', season: Number(m[2] ?? 1), episode: m[3]! };
}

/** Every way to split at a colon into "show" and "episode", longest show first. */
function splits(title: string): { show: string; episode: string }[] {
  const out: { show: string; episode: string }[] = [];
  for (let at = title.lastIndexOf(': '); at > 0; at = title.lastIndexOf(': ', at - 1)) {
    out.push({ show: title.slice(0, at), episode: title.slice(at + 2) });
  }
  return out;
}

const BATCH = 150;

/** Which of these names IMDb has, under exactly that name, as this kind. */
async function known(
  names: string[],
  type: 'movie' | 'series',
  lookup: Lookup,
): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < names.length; i += BATCH) {
    const queries = names
      .slice(i, i + BATCH)
      .map((title): TileQuery => ({ key: title, service: 'netflix', title, altTitles: [], type }));
    for (const answer of await lookup(queries)) {
      if (answer.state !== 'rated' && answer.state !== 'uncertain') continue;
      // "Only the part before the colon matched" doesn't count; a fix of yours does.
      const fixed = answer.state === 'rated' && answer.fixed;
      if (fixed || normalizeTitle(answer.match.title) === normalizeTitle(answer.key)) {
        found.add(answer.key);
      }
    }
  }
  return found;
}

export async function readNetflixCsv(text: string, lookup: Lookup): Promise<HistoryEntry[]> {
  const lines = parseCsv(text);
  const marked = lines.map((line) => parseMarkedLine(line.title));
  const unmarked = [...new Set(lines.filter((_, i) => !marked[i]).map((line) => line.title))];

  const films = await known(unmarked, 'movie', lookup);
  const rest = unmarked.filter((title) => !films.has(title));
  const series = await known(
    [...new Set(rest.flatMap((title) => splits(title).map((s) => s.show)))],
    'series',
    lookup,
  );
  // Shows the file itself names, with a season.
  for (const row of marked) if (row) series.add(row.title);

  const shared = new Map<string, number>();
  for (const title of rest) {
    for (const { show } of splits(title)) shared.set(show, (shared.get(show) ?? 0) + 1);
  }

  const classify = (title: string): ParsedRow => {
    if (films.has(title)) return { title, type: 'movie' };
    const options = splits(title);
    const split =
      options.find((s) => series.has(s.show)) ?? options.find((s) => shared.get(s.show)! > 1);
    return split
      ? { title: split.show, type: 'series', episode: split.episode }
      : { title, type: 'movie' };
  };

  // The file writes the month first; a day over 12 shows if one ever doesn't.
  const dates = lines.map((line) => line.date);
  const order = dates.some((d) => Number(d.split('/')[0]) > 12) ? dateOrder(dates) : 'mdy';
  const entries = entriesFromParsed(
    lines.map((line, i) => ({
      parsed: marked[i] ?? classify(line.title),
      text: line.title,
      watchedAt: parseNetflixDate(line.date, order),
    })),
  );
  return entries.map((entry) =>
    entry.type === 'movie' && entry.title.includes(': ') && !films.has(entry.title)
      ? { ...entry, looseName: true }
      : entry,
  );
}
