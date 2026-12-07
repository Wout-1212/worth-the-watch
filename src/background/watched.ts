import { i18n } from '#i18n';
import { ensureDefaultProfile, getStatuses, setSeenThrough, setStatus } from '@/db/user';
import { airSchedule } from '@/shared/air-schedule';
import { airedSeason, isoDay } from '@/shared/series-progress';
import type { AutoStatusChange, StatusChange, WatchStatus } from '@/shared/lookup-types';
import { activeProfile, watchedRevision } from '@/shared/user-state';
import { followWatching } from './follow-watching';
import { previewTitle } from './lookup';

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
  if (change.status === 'watched') await rememberCaughtUp(profile, change.tconst);
  await followWatching(profile, [change]);
  await bumpRevision();
}

/**
 * "Watched" on a series means everything that is out: note which season that
 * is, so a later one is recognised as new.
 */
async function rememberCaughtUp(profile: string, tconst: string): Promise<void> {
  const title = await previewTitle(tconst);
  if (title?.kind !== 'series') return;
  const aired = airedSeason({
    seasons: title.seasons,
    endYear: title.endYear,
    schedule: (await airSchedule.getValue())?.shows[tconst] ?? [],
    today: isoDay(),
  });
  if (aired) await setSeenThrough(profile, tconst, aired);
}

/**
 * Detected statuses. `setStatus` decides per title whether it may apply (a
 * manual status always wins; automatic ones only move forward), so sending
 * the same detection again is harmless: re-importing changes nothing.
 */
export async function applyAutoStatuses(changes: AutoStatusChange[]): Promise<number> {
  const profile = await profileId();
  const done: AutoStatusChange[] = [];
  const updated = new Set<string>();
  for (const c of changes) {
    const applied = await setStatus(profile, c.tconst, c.status, {
      source: c.source,
      service: c.service,
      ...(c.serviceId && { serviceId: c.serviceId }),
      ...(c.watchedAt && { watchedAt: c.watchedAt }),
      ...(c.streamingProfile && { streamingProfile: c.streamingProfile }),
    });
    if (applied) done.push(c);
    // Also when the status stays the same: you can be further than last time.
    const further = !!c.seenThrough && (await setSeenThrough(profile, c.tconst, c.seenThrough));
    if (applied || further) updated.add(c.tconst);
  }
  if (!updated.size) return 0;
  await followWatching(profile, done);
  await bumpRevision();
  return updated.size;
}

export async function bumpRevision(): Promise<void> {
  await watchedRevision.setValue((await watchedRevision.getValue()) + 1);
}
