import { Dexie, type Table } from 'dexie';
import type { StatusSource, WatchStatus } from '@/shared/lookup-types';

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
}

class UserDatabase extends Dexie {
  profiles!: Table<ProfileRecord, string>;
  watched!: Table<WatchedRecord, string>;

  constructor() {
    super('wtw-user');
    // `[profileId+status]` makes "how many has this profile watched" one index query.
    this.version(1).stores({
      profiles: 'id',
      watched: 'key, profileId, tconst, [profileId+status]',
    });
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
  { source, service, serviceId, watchedAt, now = Date.now() }: SetStatusOptions,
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
