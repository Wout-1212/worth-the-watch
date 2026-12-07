import type { MatchedTitle, TileLookup, WatchStatus } from '@/shared/lookup-types';
import { mayTrackAutomatically, type ProfileGuardState } from '@/shared/own-profile';
import type { DetailInfo } from './adapters/types';

/**
 * A status from what a title's detail page shows (Prime Video, Disney+):
 * the progress of a film, or of the episodes of the season shown. The
 * closest thing to a watch history on Disney+, which has none.
 *
 * Careful by design: Watched only when the page proves it. As every
 * automatic status, it never overrides a manual one and never goes back
 * (setStatus in src/db/user.ts).
 */

/** Played this far = finished (the end credits are rarely watched). */
export const FINISHED = 90;

/** The page must show at least this share of IMDb's episodes for the season (services merge or split some). */
export const SEASON_SHOWN = 0.8;

export interface DetailDecision {
  status: WatchStatus;
  /** Series: this season is finished. */
  seenThrough?: number;
  /** Why, for the dev console. */
  reason: string;
}

export function detailStatus(info: DetailInfo, match: MatchedTitle): DetailDecision | null {
  if (info.type === 'movie') {
    if (info.progress === 'started') return { status: 'watching', reason: 'film started' };
    if (typeof info.progress !== 'number' || info.progress <= 0) return null;
    return info.progress >= FINISHED
      ? { status: 'watched', reason: `film ${Math.round(info.progress)}%` }
      : { status: 'watching', reason: `film ${Math.round(info.progress)}%` };
  }

  const episodes = info.episodes ?? [];
  if (!episodes.some((p) => p > 0)) return null;

  const season = info.season ?? 1;
  const lastSeason = lastSeasonOf(match.seasons);
  const finished = episodes.filter((p) => p >= FINISHED).length;
  const imdbEpisodes = match.seasons[season - 1] ?? 0;
  const describe = `S${season}: ${finished}/${episodes.length} episodes ≥ ${FINISHED}%`;

  const allShownFinished = finished === episodes.length;
  const enoughShown = imdbEpisodes > 0 && episodes.length >= Math.ceil(imdbEpisodes * SEASON_SHOWN);
  const through = allShownFinished && enoughShown ? { seenThrough: season } : {};
  if (
    match.endYear > 0 &&
    lastSeason > 0 &&
    season === lastSeason &&
    allShownFinished &&
    enoughShown
  ) {
    const reason = `${describe}, last season, series ended ${match.endYear}`;
    return { status: 'watched', ...through, reason };
  }
  return { status: 'watching', ...through, reason: describe };
}

/** IMDb's last season with episodes (index 0 = season 1); 0 = unknown. */
function lastSeasonOf(seasons: number[]): number {
  for (let i = seasons.length - 1; i >= 0; i--) if (seasons[i]! > 0) return i + 1;
  return 0;
}

/** Whether a detail page may set a status at all: tracking mode, your own profile, a confident match. */
export function detailAllowed(
  tracking: boolean,
  guard: ProfileGuardState,
  lookup: TileLookup,
): lookup is Extract<TileLookup, { match: MatchedTitle }> & { state: 'rated' } {
  return tracking && mayTrackAutomatically(guard) && lookup.state === 'rated';
}
