import { storage } from 'wxt/utils/storage';
import type { StreamingService } from './lookup-types';

/**
 * Small pieces of user state in chrome.storage.local. Unlike IndexedDB,
 * chrome.storage is readable from content scripts and fires change events in
 * every tab, which is what makes these useful.
 */

/** The viewer profile statuses are read and written for. Viewer-profile UI comes later. */
export const activeProfile = storage.defineItem<string>('local:activeProfile', {
  fallback: 'default',
  version: 1,
});

/**
 * Bumped after every status or watchlist change. Content scripts watch
 * it and re-fetch their statuses, so a status set in one tab shows up in the
 * others without a `tabs` permission or a broadcast to every tab.
 */
export const watchedRevision = storage.defineItem<number>('local:watchedRevision', {
  fallback: 0,
  version: 1,
});

/** Bumped after every match fix change: tabs look their tiles up again. */
export const matchesRevision = storage.defineItem<number>('local:matchesRevision', {
  fallback: 0,
  version: 1,
});

/**
 * Titles (IMDb ids) you unticked in a watch-history import, so the next import
 * doesn't offer them as ticked again.
 */
export const historyLeftOut = storage.defineItem<string[]>('local:historyLeftOut', {
  fallback: [],
  version: 1,
});

export interface OwnProfile {
  /** The profile's name as the site shows it (local only, never sent anywhere). */
  name: string;
  /** When it was remembered (epoch ms). */
  since: number;
}

export type OwnProfiles = Partial<Record<StreamingService, OwnProfile>>;

/**
 * "Your" streaming profile per service. Automatic tracking (progress bars,
 * history import) only runs on it, so someone else's viewing on this
 * computer doesn't end up in your list (src/shared/own-profile.ts).
 */
export const ownStreamingProfiles = storage.defineItem<OwnProfiles>('local:ownStreamingProfiles', {
  fallback: {},
  version: 1,
});

/** Whether the titles you were already watching have been put on the watchlist. */
export const watchingListed = storage.defineItem<boolean>('local:watchingListed', {
  fallback: false,
  version: 1,
});

/** The same, later, for watched series that are still running. */
export const caughtUpListed = storage.defineItem<boolean>('local:caughtUpListed', {
  fallback: false,
  version: 1,
});
