import { storage } from 'wxt/utils/storage';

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
 * Bumped by the background after every status change. Content scripts watch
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
