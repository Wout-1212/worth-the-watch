import { storage } from 'wxt/utils/storage';

/**
 * User settings, stored in chrome.storage.local (small data, readable from
 * every part of the extension, with change events).
 *
 * When the shape changes: bump `version` and add a migration, e.g.
 *   version: 2,
 *   migrations: { 2: (old: SettingsV1): Settings => ({ ...old, newField: x }) },
 * WXT runs the migrations once and keeps the user's existing values.
 */

export type Mode = 'ratings' | 'ratingsAndTracking';

/** How often the IMDb data rebuilds itself (src/background/dataset-refresh.ts). */
export type RefreshInterval = 'weekly' | 'monthly' | 'manual';

export interface Settings {
  /** "Ratings only" hides all watched-status UI (docs/PROJECT.md §5). */
  mode: Mode;
  /** Ratings with fewer votes are shown greyed out (a 9.1 from 40 votes means little). */
  minVotes: number;
  /** Dim tiles marked Watched / Not interested. */
  dimWatched: boolean;
  /** Automatic IMDb data update; `manual` = only the "Update now" button. */
  refresh: RefreshInterval;
  /** Release dates from TVmaze for the watchlist. Off until the user asks. */
  airDates: boolean;
}

/** Version 1: before the automatic refresh. */
type SettingsV1 = Omit<Settings, 'refresh' | 'airDates'>;
/** Version 2: before release dates. */
type SettingsV2 = Omit<Settings, 'airDates'>;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'ratingsAndTracking',
  // Starting value; tune after a week of dogfooding.
  minVotes: 100,
  dimWatched: true,
  refresh: 'weekly',
  airDates: false,
};

export const settings = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
  version: 3,
  migrations: {
    // 2 (2026-11-28): automatic weekly refresh, on by default.
    2: (old: SettingsV1): SettingsV2 => ({ ...old, refresh: 'weekly' }),
    // 3 (2026-12-07): optional release dates.
    3: (old: SettingsV2): Settings => ({ ...old, airDates: false }),
  },
});
