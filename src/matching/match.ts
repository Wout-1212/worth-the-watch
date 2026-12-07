import { kindOf, type TitleEntry } from '@/dataset/model';
import { normalizeTitle } from '@/shared/normalize';

/**
 * Tile -> IMDb title. Technical priority #1 (docs/PROJECT.md §7.3): a wrong
 * rating destroys trust, so when in doubt the answer is "uncertain" (the
 * badge shows `IMDb ?`), never a guess presented as fact.
 *
 * Pure logic: the lookups are passed in, so the same code runs against the
 * real IndexedDB in the extension and against in-memory data in tests.
 */

/** Bump when the rules below change in a way that changes results. */
export const MATCHER_VERSION = 2; // 2: half a film's name is never enough (2026-12-07)

/** At or above this, the rating is shown as a fact. Below it: `IMDb ?`. */
export const CONFIDENT = 0.7;

export interface MatchQuery {
  title: string;
  altTitles: string[];
  type?: 'movie' | 'series';
  year?: number;
}

export interface MatchLookups {
  /** IMDb ids whose title normalises to `key` (most votes first). */
  idsByTitle(key: string): Promise<number[]>;
  titleById(id: number): Promise<TitleEntry | null>;
}

export type MatchMethod = 'title' | 'altTitle' | 'beforeColon' | 'noCredit' | 'article';

export interface MatchResult {
  /** Best candidate, also when uncertain (shown as a suggestion, not as the rating). */
  entry: TitleEntry | null;
  confidence: number;
  confident: boolean;
  /** Which spelling found it, and how many candidates were left. Diagnostics only. */
  method: MatchMethod | null;
  titleMatched: string | null;
  candidates: number;
  reason: string;
}

interface Variant {
  text: string;
  method: MatchMethod;
  /** Subtracted from the confidence: the further from what the site shows, the less sure. */
  penalty: number;
}

/** "Guy Ritchie's The Covenant" -> "The Covenant". A first and last name with 's. */
const CREDIT_PREFIX = /^\p{Lu}[\p{L}.]+\s\p{Lu}[\p{L}-]+['’]s\s+(.+)$/u;

/** All spellings to try, in order of preference. */
export function variantsOf(query: MatchQuery): Variant[] {
  const out: Variant[] = [{ text: query.title, method: 'title', penalty: 0 }];
  for (const alt of query.altTitles) out.push({ text: alt, method: 'altTitle', penalty: 0.1 });

  const t = query.title;
  const credit = CREDIT_PREFIX.exec(t);
  if (credit) out.push({ text: credit[1]!, method: 'noCredit', penalty: 0.1 });

  // "Lord of the Rings: The Two Towers" <-> "The Lord of the Rings: The Two Towers"
  if (/^the\s/i.test(t))
    out.push({ text: t.replace(/^the\s+/i, ''), method: 'article', penalty: 0.15 });
  else out.push({ text: `The ${t}`, method: 'article', penalty: 0.15 });

  // "The Continental: From the World of John Wick" -> "The Continental". Not when
  // the dropped part names another work: "Jujutsu Kaisen: … - The Movie" is a
  // film, not the series (a real wrong match on Prime, 2026-11-22).
  const colon = t.indexOf(':');
  if (colon > 0 && !/\b(movie|film|special)\b/i.test(t.slice(colon))) {
    out.push({ text: t.slice(0, colon), method: 'beforeColon', penalty: 0.2 });
  }

  // Same normalised text twice is the same lookup: keep the first (lowest penalty).
  const seen = new Set<string>();
  return out.filter((v) => {
    const key = normalizeTitle(v.text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Can this IMDb entry be the tile? The type must agree. A known year must fit:
 * a film's year within one of IMDb's; for a series, the site's year is often
 * the season's (Prime: "Tom Clancy's Jack Ryan" 2023, the show started in 2018),
 * so it only has to fall within the show's run.
 */
function compatible(entry: TitleEntry, query: MatchQuery): boolean {
  if (query.type && kindOf(entry.typeCode) !== query.type) return false;
  if (!query.year || !entry.startYear) return true;
  if (kindOf(entry.typeCode) === 'movie') return Math.abs(entry.startYear - query.year) <= 1;
  if (query.year < entry.startYear - 1) return false;
  return !entry.endYear || query.year <= entry.endYear + 1;
}

/**
 * Low-vote guards, from wrong matches found on real Prime tiles (2026-11-22):
 * "Harry Potter and the Philosopher's Stone" matched an audiobook entry with
 * 459 votes (the film is "…Sorcerer's Stone" on IMDb), "Yule Log: Cozy
 * Fireplace" matched an unrelated 163-vote "Yule Log". An obscure winner is
 * fine when its name is unique and spelled exactly as on the site (small
 * local shows), not when it beat namesakes or needed a changed spelling.
 */
const MIN_VOTES_AMONG_SEVERAL = 2000;
const MIN_VOTES_CHANGED_SPELLING = 1000;
const LOW_VOTES_CAP = 0.5;
const HALF_NAME_CAP = 0.5;

/**
 * How sure we are about the most-voted of several same-named candidates.
 * Votes are the only tie-breaker a Prime tile allows (it shows no year):
 * a title with 20× the votes of the next one is almost always the one on a
 * streaming service; 2–3× (The Office US vs UK) is a coin toss.
 */
function confidenceAmong(sorted: TitleEntry[]): { confidence: number; reason: string } {
  if (sorted.length === 1) return { confidence: 0.95, reason: 'only candidate' };
  const ratio = sorted[0]!.votes / Math.max(1, sorted[1]!.votes);
  if (ratio >= 20) return { confidence: 0.9, reason: `${ratio.toFixed(0)}× the votes of the next` };
  if (ratio >= 5) return { confidence: 0.75, reason: `${ratio.toFixed(1)}× the votes of the next` };
  return { confidence: 0.4, reason: `only ${ratio.toFixed(1)}× the votes of the next` };
}

const NO_MATCH: MatchResult = {
  entry: null,
  confidence: 0,
  confident: false,
  method: null,
  titleMatched: null,
  candidates: 0,
  reason: 'no IMDb title with this name',
};

/**
 * When the site's year rules out every candidate, the year itself may be
 * wrong (Prime's data gave a 2018 series the year 1905) or the site means a
 * title IMDb knows under another name ("Cash Truck" = Wrath of Man, 2021).
 * Then the best name match is still worth showing, but only as `IMDb ?`.
 */
const YEAR_MISMATCH_CAP = 0.5;

export async function matchTitle(query: MatchQuery, lookups: MatchLookups): Promise<MatchResult> {
  const result = await matchVariants(query, lookups);
  if (result || !query.year) return result ?? NO_MATCH;

  const withoutYear = await matchVariants({ ...query, year: undefined }, lookups);
  if (!withoutYear) return NO_MATCH;
  const confidence = Math.min(withoutYear.confidence, YEAR_MISMATCH_CAP);
  return {
    ...withoutYear,
    confidence,
    confident: false,
    reason: `${withoutYear.reason}; year differs (site says ${query.year})`,
  };
}

async function matchVariants(
  query: MatchQuery,
  lookups: MatchLookups,
): Promise<MatchResult | null> {
  for (const variant of variantsOf(query)) {
    const ids = await lookups.idsByTitle(normalizeTitle(variant.text));
    if (!ids.length) continue;

    const entries = (await Promise.all(ids.map((id) => lookups.titleById(id)))).filter(
      (e): e is TitleEntry => e !== null && compatible(e, query),
    );
    // Names found, but none of the right type/year: try the next spelling.
    if (!entries.length) continue;

    entries.sort((a, b) => b.votes - a.votes);
    const best = entries[0]!;
    const { confidence: base, reason: why } = confidenceAmong(entries);
    let confidence = Math.max(0, base - variant.penalty);
    const reasons = [why];
    if (variant.penalty) reasons.push(`via ${variant.method}`);
    if (entries.length > 1 && best.votes < MIN_VOTES_AMONG_SEVERAL) {
      confidence = Math.min(confidence, LOW_VOTES_CAP);
      reasons.push('few votes among namesakes');
    }
    // "Spider-Man: Een nieuw universum" is not "Spider-Man": for a film, the part
    // before the colon is usually the series of films, not this one. A year that
    // fits is the only thing that says otherwise.
    if (variant.method === 'beforeColon' && kindOf(best.typeCode) === 'movie' && !query.year) {
      confidence = Math.min(confidence, HALF_NAME_CAP);
      reasons.push('only part of a film title');
    }
    if (variant.penalty && best.votes < MIN_VOTES_CHANGED_SPELLING) {
      confidence = Math.min(confidence, LOW_VOTES_CAP);
      reasons.push('few votes for a changed spelling');
    }
    return {
      entry: best,
      confidence,
      confident: confidence >= CONFIDENT,
      method: variant.method,
      titleMatched: variant.text,
      candidates: entries.length,
      reason: reasons.join('; '),
    };
  }
  return null;
}
