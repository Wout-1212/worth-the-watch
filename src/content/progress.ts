import type { TileLookup } from '@/shared/lookup-types';
import { mayTrackAutomatically, type ProfileGuardState } from '@/shared/own-profile';
import type { TileInfo } from './adapters/types';
import { canHaveStatus } from './badge';

/**
 * Report a "Continue watching" progress bar as Watching? Only in tracking
 * mode, only for a confident match, and only on the user's own streaming
 * profile (or when the page doesn't say which profile is active).
 */
export function shouldDetectProgress(
  tracking: boolean,
  guard: ProfileGuardState,
  result: TileLookup,
  tile: Pick<TileInfo, 'progress'>,
): boolean {
  return tracking && mayTrackAutomatically(guard) && canHaveStatus(result) && !!tile.progress;
}
