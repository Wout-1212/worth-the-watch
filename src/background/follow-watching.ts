import {
  addToWatchlist,
  getWatching,
  removeFromWatchlist,
  userDb,
  type NewWatchlistItem,
} from '@/db/user';
import type { StatusChange, StreamingService } from '@/shared/lookup-types';
import { watchingListed } from '@/shared/user-state';
import { previewTitle } from './lookup';

/**
 * What you're watching is on your watchlist. Titles are added at the moment
 * they become Watching (not derived from the status), so that Remove sticks and
 * a series stays listed when you've caught up and mark it Watched.
 */

async function item(
  change: Pick<StatusChange, 'tconst' | 'service' | 'serviceId' | 'url'>,
  addedAt: number,
): Promise<NewWatchlistItem | null> {
  const title = await previewTitle(change.tconst);
  if (!title) return null;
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

/** Call with the status changes that were really applied. */
export async function followWatching(profile: string, changes: StatusChange[]): Promise<void> {
  const items: NewWatchlistItem[] = [];
  const cleared: string[] = [];
  for (const change of changes) {
    if (change.status === 'watching') {
      const added = await item(change, Date.now());
      if (added) items.push(added);
    } else if (change.status === null) cleared.push(change.tconst);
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

/** Once: the titles that were Watching before the watchlist followed along. */
export async function listCurrentlyWatching(): Promise<boolean> {
  if (await watchingListed.getValue()) return false;
  const records = await getWatching();
  let complete = true;
  for (const r of records) {
    const added = await item(
      {
        tconst: r.tconst,
        service: r.service as StreamingService,
        ...(r.serviceId && { serviceId: r.serviceId }),
      },
      r.updatedAt,
    );
    if (added) await addToWatchlist(r.profileId, [added]);
    else complete = false; // no IMDb data right now: try again next time
  }
  if (complete) await watchingListed.setValue(true);
  return records.length > 0;
}
