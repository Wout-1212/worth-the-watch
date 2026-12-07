import { i18n } from '#i18n';
import { ensureDefaultProfile, getStatuses, setStatus } from '@/db/user';
import type { AutoStatusChange, StatusChange, WatchStatus } from '@/shared/lookup-types';
import { activeProfile, watchedRevision } from '@/shared/user-state';
import { followWatching } from './follow-watching';

/**
 * Status messages from the content scripts. The background picks the active
 * profile itself, so content scripts never decide whose data they touch.
 */

export async function profileId(): Promise<string> {
  const id = await activeProfile.getValue();
  // Until viewer profiles get their UI there is only the default profile.
  if (id === 'default') await ensureDefaultProfile(i18n.t('profileDefaultName'));
  return id;
}

export async function getTileStatuses(tconsts: string[]): Promise<Record<string, WatchStatus>> {
  return getStatuses(await profileId(), tconsts);
}

export async function setTileStatus(change: StatusChange): Promise<void> {
  const profile = await profileId();
  const changed = await setStatus(profile, change.tconst, change.status, {
    source: 'manual',
    service: change.service,
    ...(change.serviceId && { serviceId: change.serviceId }),
  });
  if (!changed) return;
  await followWatching(profile, [change]);
  await bumpRevision();
}

/**
 * Detected statuses. `setStatus` decides per title whether it may apply (a
 * manual status always wins; automatic ones only move forward), so sending
 * the same detection again is harmless: re-importing changes nothing.
 */
export async function applyAutoStatuses(changes: AutoStatusChange[]): Promise<number> {
  const profile = await profileId();
  const done: AutoStatusChange[] = [];
  for (const c of changes) {
    const applied = await setStatus(profile, c.tconst, c.status, {
      source: c.source,
      service: c.service,
      ...(c.serviceId && { serviceId: c.serviceId }),
      ...(c.watchedAt && { watchedAt: c.watchedAt }),
      ...(c.streamingProfile && { streamingProfile: c.streamingProfile }),
    });
    if (applied) done.push(c);
  }
  if (!done.length) return 0;
  await followWatching(profile, done);
  await bumpRevision();
  return done.length;
}

export async function bumpRevision(): Promise<void> {
  await watchedRevision.setValue((await watchedRevision.getValue()) + 1);
}
