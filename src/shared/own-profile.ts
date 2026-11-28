import type { StreamingService } from './lookup-types';
import { ownStreamingProfiles, type OwnProfile } from './user-state';

/**
 * One browser is (almost always) one person. The risk is someone else's
 * streaming profile in your browser: the automatic tracking would write
 * their viewing into your list. So the extension remembers which profile is
 * yours (by name: Prime shows no id for the active profile) and automatic
 * tracking only runs there. Manual statuses, badges and the hover card work
 * on every profile.
 *
 *   own        the active profile is yours
 *   other      someone else's profile: no automatic tracking
 *   unclaimed  nothing remembered yet: the active one becomes yours
 *   unknown    the page doesn't show a profile
 */
export type ProfileGuardState = 'own' | 'other' | 'unclaimed' | 'unknown';

export function profileGuard(
  own: OwnProfile | undefined,
  current: string | null,
): ProfileGuardState {
  if (!current) return 'unknown';
  if (!own) return 'unclaimed';
  return own.name === current ? 'own' : 'other';
}

/**
 * Automatic tracking may run. `unknown` fails open on purpose: a change in
 * the site's layout would otherwise silently switch it off for everyone
 * (the same choice Universal Trakt Scrobbler makes).
 */
export function mayTrackAutomatically(state: ProfileGuardState): boolean {
  return state === 'own' || state === 'unknown';
}

export async function claimProfile(
  service: StreamingService,
  name: string,
  now = Date.now(),
): Promise<void> {
  const all = await ownStreamingProfiles.getValue();
  if (all[service]?.name === name) return;
  await ownStreamingProfiles.setValue({ ...all, [service]: { name, since: now } });
}

export async function forgetProfile(service: StreamingService): Promise<void> {
  const all = { ...(await ownStreamingProfiles.getValue()) };
  delete all[service];
  await ownStreamingProfiles.setValue(all);
}
