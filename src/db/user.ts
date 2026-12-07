import { Dexie, type Table } from 'dexie';
import type { StatusSource, StreamingService, WatchStatus } from '@/shared/lookup-types';

/**
 * The user database: everything personal (watched statuses, viewer profiles,
 * later match corrections). A separate database from `wtw-imdb`, so deleting
 * or rebuilding the IMDb data can never touch it (docs/PROJECT.md §7.2).
 *
 * Schema changes: add a `this.version(n)` step below and never edit an old
 * one; Dexie upgrades existing databases step by step and keeps their data.
 */

export interface ProfileRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface WatchedRecord {
  /** `${profileId}:${tconst}`: one status per title per viewer. */
  key: string;
  profileId: string;
  tconst: string;
  status: WatchStatus;
  service?: string;
  serviceId?: string;
  /** When the status was first set to `watched` (0 if it never was). */
  watchedAt: number;
  updatedAt: number;
  source: StatusSource;
  /** Series: the latest season you've seen all of. Not indexed (no schema change). */
  seenThrough?: number;
  /** Automatic statuses: the streaming profile they came from. Not indexed (no schema change). */
  streamingProfile?: string;
}

/** A user's match fix (docs/PROJECT.md §7.1). Shared by all profiles: it's about the title, not the viewer. */
export interface MatchFixRecord {
  /** matchFixKey(service, type, title) */
  key: string;
  service: StreamingService;
  type?: 'movie' | 'series';
  title: string;
  rawTitle: string;
  /** null = "not on IMDb": no badge. */
  tconst: string | null;
  source: 'user';
  /** Service ids of the tiles it was set from (diagnostics; the fix applies by title). */
  serviceIds: string[];
  createdAt: number;
  updatedAt: number;
}

/**
 * A title the viewer wants to watch. Title, year and kind are kept so the list
 * still reads without the IMDb data; rating and votes are always read live.
 * Watched titles stay stored (the list hides them), so nothing automatic can
 * throw away something you added.
 */
export interface WatchlistRecord {
  /** `${profileId}:${tconst}` */
  key: string;
  profileId: string;
  tconst: string;
  title: string;
  /** 0 when unknown. */
  year: number;
  kind: 'movie' | 'series';
  addedAt: number;
  /** `watching`: it came along with a Watching status. */
  source: 'manual' | 'imdbCsv' | 'watching';
  /** Where you found it, with the title's page there. */
  service?: StreamingService;
  serviceId?: string;
  url?: string;
}

class UserDatabase extends Dexie {
  profiles!: Table<ProfileRecord, string>;
  watched!: Table<WatchedRecord, string>;
  matches!: Table<MatchFixRecord, string>;
  watchlist!: Table<WatchlistRecord, string>;

  constructor() {
    super('wtw-user');
    // `[profileId+status]` makes "how many has this profile watched" one index query.
    this.version(1).stores({
      profiles: 'id',
      watched: 'key, profileId, tconst, [profileId+status]',
    });
    // 2 (2026-11-28): the user's match fixes. Adding a table keeps all existing data.
    this.version(2).stores({ matches: 'key, updatedAt' });
    // 3 (2026-12-07): the watchlist.
    this.version(3).stores({ watchlist: 'key, profileId' });
  }
}

export const userDb = new UserDatabase();

export const DEFAULT_PROFILE_ID = 'default';

/** The profile every status belongs to until viewer profiles get their UI. Created once. */
export async function ensureDefaultProfile(name: string): Promise<ProfileRecord> {
  return userDb.transaction('rw', userDb.profiles, async () => {
    const existing = await userDb.profiles.get(DEFAULT_PROFILE_ID);
    if (existing) return existing;
    const profile = { id: DEFAULT_PROFILE_ID, name, createdAt: Date.now() };
    await userDb.profiles.add(profile);
    return profile;
  });
}

const keyOf = (profileId: string, tconst: string) => `${profileId}:${tconst}`;

/** Statuses of the given titles for one profile; titles without a status are left out. */
export async function getStatuses(
  profileId: string,
  tconsts: readonly string[],
): Promise<Record<string, WatchStatus>> {
  const records = await userDb.watched.bulkGet(tconsts.map((t) => keyOf(profileId, t)));
  const out: Record<string, WatchStatus> = {};
  for (const r of records) if (r) out[r.tconst] = r.status;
  return out;
}

export interface SetStatusOptions {
  source: StatusSource;
  service?: string;
  serviceId?: string;
  /** When it was watched, if known (history import); defaults to `now`. */
  watchedAt?: number;
  /** Automatic sources: which streaming profile it was seen on. */
  streamingProfile?: string;
  now?: number;
}

/** Automatic sources may only move a status forward: none -> watching -> watched. */
const RANK: Record<WatchStatus, number> = { watching: 1, watched: 2, not_interested: 3 };

/**
 * Set (or with `null`, clear) a status. Returns whether anything changed.
 *
 * A manual status is the user's own word: automatic sources (progress bars,
 * imports) never overwrite or clear it. Manual changes always apply.
 * Automatic sources also never clear or downgrade each other's status: a
 * progress bar can't turn an imported "watched" back into "watching", and
 * nothing automatic ever sets or replaces "not interested".
 */
export async function setStatus(
  profileId: string,
  tconst: string,
  status: WatchStatus | null,
  { source, service, serviceId, watchedAt, streamingProfile, now = Date.now() }: SetStatusOptions,
): Promise<boolean> {
  const key = keyOf(profileId, tconst);
  return userDb.transaction('rw', userDb.watched, async () => {
    const existing = await userDb.watched.get(key);
    if (source !== 'manual') {
      if (existing?.source === 'manual' || status === null) return false;
      if (existing && RANK[status] <= RANK[existing.status]) return false;
    }
    if (status === null) {
      if (!existing) return false;
      await userDb.watched.delete(key);
      return true;
    }
    if (existing?.status === status && existing.source === source) return false;
    const svc = service ?? existing?.service;
    const svcId = serviceId ?? existing?.serviceId;
    await userDb.watched.put({
      key,
      profileId,
      tconst,
      status,
      ...(svc && { service: svc }),
      ...(svcId && { serviceId: svcId }),
      // Keep the earliest "watched" date (switching back and forth, re-imports).
      watchedAt:
        status === 'watched'
          ? Math.min(existing?.watchedAt || Infinity, watchedAt ?? now)
          : (existing?.watchedAt ?? 0),
      updatedAt: now,
      source,
      ...(streamingProfile && { streamingProfile }),
      ...(existing?.seenThrough && { seenThrough: existing.seenThrough }),
    });
    return true;
  });
}

/** Number of titles per status for one profile (popup, later statistics). */
export async function countByStatus(profileId: string): Promise<Record<WatchStatus, number>> {
  const count = (status: WatchStatus) =>
    userDb.watched.where('[profileId+status]').equals([profileId, status]).count();
  const [watching, watched, notInterested] = await Promise.all([
    count('watching'),
    count('watched'),
    count('not_interested'),
  ]);
  return { watching, watched, not_interested: notInterested };
}

/** All match fixes, newest first. */
export async function getMatchFixes(): Promise<MatchFixRecord[]> {
  return userDb.matches.orderBy('updatedAt').reverse().toArray();
}

export async function getMatchFix(key: string): Promise<MatchFixRecord | undefined> {
  return userDb.matches.get(key);
}

/** Save a fix; a second fix for the same title replaces the first (keeping when it was created). */
export async function setMatchFix(
  fix: Omit<MatchFixRecord, 'source' | 'createdAt' | 'updatedAt' | 'serviceIds'> & {
    serviceId?: string;
  },
  now = Date.now(),
): Promise<MatchFixRecord> {
  return userDb.transaction('rw', userDb.matches, async () => {
    const existing = await userDb.matches.get(fix.key);
    const ids = new Set(existing?.serviceIds ?? []);
    if (fix.serviceId) ids.add(fix.serviceId);
    const record: MatchFixRecord = {
      key: fix.key,
      service: fix.service,
      ...(fix.type && { type: fix.type }),
      title: fix.title,
      rawTitle: fix.rawTitle,
      tconst: fix.tconst,
      source: 'user',
      serviceIds: [...ids],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await userDb.matches.put(record);
    return record;
  });
}

export async function removeMatchFix(key: string): Promise<void> {
  await userDb.matches.delete(key);
}

export type NewWatchlistItem = Omit<WatchlistRecord, 'key' | 'profileId'>;

/** Which of these titles are on the watchlist. */
export async function getListed(profileId: string, tconsts: readonly string[]): Promise<string[]> {
  const records = await userDb.watchlist.bulkGet(tconsts.map((t) => keyOf(profileId, t)));
  return records.flatMap((r) => (r ? [r.tconst] : []));
}

export async function getWatchlist(profileId: string): Promise<WatchlistRecord[]> {
  return userDb.watchlist.where('profileId').equals(profileId).toArray();
}

/**
 * Add titles; one already on the list keeps its date and where you found it.
 * Returns the ids actually added.
 */
export async function addToWatchlist(
  profileId: string,
  items: readonly NewWatchlistItem[],
): Promise<string[]> {
  return userDb.transaction('rw', userDb.watchlist, async () => {
    const listed = new Set(
      await getListed(
        profileId,
        items.map((i) => i.tconst),
      ),
    );
    const fresh = new Map<string, WatchlistRecord>();
    for (const item of items) {
      if (listed.has(item.tconst)) continue;
      fresh.set(item.tconst, { ...item, key: keyOf(profileId, item.tconst), profileId });
    }
    await userDb.watchlist.bulkAdd([...fresh.values()]);
    return [...fresh.keys()];
  });
}

export async function removeFromWatchlist(
  profileId: string,
  tconsts: readonly string[],
): Promise<void> {
  await userDb.watchlist.bulkDelete(tconsts.map((t) => keyOf(profileId, t)));
}

/** Every profile's titles with this status. */
export async function getByStatus(status: WatchStatus): Promise<WatchedRecord[]> {
  return userDb.watched.filter((r) => r.status === status).toArray();
}

/**
 * Record how far you are in a series that has a status. Detected seasons only
 * move forward; `exact` (your own click) also lowers or, with `null`, forgets.
 */
export async function setSeenThrough(
  profileId: string,
  tconst: string,
  season: number | null,
  { exact = false }: { exact?: boolean } = {},
): Promise<boolean> {
  const key = keyOf(profileId, tconst);
  return userDb.transaction('rw', userDb.watched, async () => {
    const record = await userDb.watched.get(key);
    if (!record || record.status === 'not_interested') return false;
    const before = record.seenThrough ?? 0;
    if (!exact && (season ?? 0) <= before) return false;
    if ((season ?? 0) === before) return false;
    const next: WatchedRecord = { ...record };
    if (season) next.seenThrough = season;
    else delete next.seenThrough;
    await userDb.watched.put(next);
    return true;
  });
}

/** The status records of these titles (those that have one). */
export async function getWatchedRecords(
  profileId: string,
  tconsts: readonly string[],
): Promise<WatchedRecord[]> {
  const records = await userDb.watched.bulkGet(tconsts.map((t) => keyOf(profileId, t)));
  return records.flatMap((r) => (r ? [r] : []));
}
