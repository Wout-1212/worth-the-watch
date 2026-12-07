import { getDatasetInfo } from '@/db/imdb';
import {
  addToWatchlist,
  getByStatus,
  removeFromWatchlist,
  userDb,
  type NewWatchlistItem,
} from '@/db/user';
import type {
  MatchedTitle,
  StatusChange,
  StreamingService,
  WatchStatus,
} from '@/shared/lookup-types';
import { caughtUpListed, watchingListed } from '@/shared/user-state';
import { previewTitle } from './lookup';

/**
 * What you're following is on your watchlist: everything Watching, and a series
 * you've Watched that is still running. Titles are added at the moment they get
 * that status (not derived from it), so that Remove sticks.
 */

function item(
  change: Pick<StatusChange, 'tconst' | 'service' | 'serviceId' | 'url'>,
  title: MatchedTitle,
  addedAt: number,
): NewWatchlistItem {
  const { tconst, service, serviceId, url } = change;
  return {
    tconst,
    title: title.title,
    year: title.year,
    kind: title.kind,
    addedAt,
    source: 'watching',
    ...(service && { service }),
    ...(serviceId && { serviceId }),
    ...(url && { url }),
  };
}

/** Whether a title with this status belongs on the watchlist by itself. */
const follows = (status: WatchStatus | null, title: MatchedTitle) =>
  status === 'watching' || (status === 'watched' && title.kind === 'series' && !title.endYear);

/** Call with the status changes that were really applied. */
export async function followWatching(profile: string, changes: StatusChange[]): Promise<void> {
  const items: NewWatchlistItem[] = [];
  const cleared: string[] = [];
  for (const change of changes) {
    if (change.status === null) cleared.push(change.tconst);
    else if (change.status !== 'not_interested') {
      const title = await previewTitle(change.tconst);
      if (title && follows(change.status, title)) items.push(item(change, title, Date.now()));
    }
  }
  if (items.length) await addToWatchlist(profile, items);
  // Taking the status away also takes back what only the status had added.
  if (cleared.length) {
    const records = await userDb.watchlist.bulkGet(cleared.map((t) => `${profile}:${t}`));
    await removeFromWatchlist(
      profile,
      records.flatMap((r) => (r?.source === 'watching' ? [r.tconst] : [])),
    );
  }
}

/** Add the titles that already had `status`. One that isn't in the IMDb data is skipped. */
async function addExisting(status: 'watching' | 'watched'): Promise<void> {
  for (const r of await getByStatus(status)) {
    const title = await previewTitle(r.tconst);
    if (!title || !follows(status, title)) continue;
    const change = {
      tconst: r.tconst,
      service: r.service as StreamingService,
      ...(r.serviceId && { serviceId: r.serviceId }),
    };
    await addToWatchlist(r.profileId, [item(change, title, r.updatedAt)]);
  }
}

/**
 * Once each: what had a status before the watchlist followed along. Two flags,
 * so what you removed after the first round doesn't come back with the second.
 * Without IMDb data (not downloaded yet) it waits for a later start.
 */
export async function listCurrentlyWatching(): Promise<boolean> {
  if (!(await getDatasetInfo())) return false;
  let added = false;
  for (const [flag, status] of [
    [watchingListed, 'watching'],
    [caughtUpListed, 'watched'],
  ] as const) {
    if (await flag.getValue()) continue;
    await addExisting(status);
    await flag.setValue(true);
    added = true;
  }
  return added;
}
