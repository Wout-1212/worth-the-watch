import type { WatchStatus } from './lookup-types';

/**
 * Whether a title on the watchlist is done with, and so out of view: you don't
 * want it, or you watched it and nothing more is coming. A series IMDb gives no
 * end year may get new episodes, so Watched keeps it on the list.
 */
export function offWatchlist(
  status: WatchStatus | null | undefined,
  kind: 'movie' | 'series',
  endYear: number,
): boolean {
  if (status === 'not_interested') return true;
  return status === 'watched' && (kind === 'movie' || endYear > 0);
}
