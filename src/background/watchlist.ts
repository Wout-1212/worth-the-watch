import { addToWatchlist, getListed, removeFromWatchlist } from '@/db/user';
import type { WatchlistChange } from '@/shared/lookup-types';
import { bumpRevision, profileId } from './watched';

/** Watchlist messages from the content scripts, for the active profile. */

export async function getTileListed(tconsts: string[]): Promise<string[]> {
  return getListed(await profileId(), tconsts);
}

export async function setTileListed({ on, ...title }: WatchlistChange): Promise<void> {
  const profile = await profileId();
  if (on) await addToWatchlist(profile, [{ ...title, addedAt: Date.now(), source: 'manual' }]);
  else await removeFromWatchlist(profile, [title.tconst]);
  await bumpRevision();
}
