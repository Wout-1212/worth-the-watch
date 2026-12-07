import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS, settings } from '@/shared/settings';

describe('settings', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('returns the defaults when nothing is stored', async () => {
    expect(await settings.getValue()).toEqual(DEFAULT_SETTINGS);
  });

  it('upgrades version-1 settings: automatic weekly refresh on, everything else kept', async () => {
    // What a browser that ran the extension before the automatic refresh has stored.
    // WXT keeps an item's version in "<key>$".
    await fakeBrowser.storage.local.set({
      settings: { mode: 'ratings', minVotes: 500, dimWatched: false },
      settings$: { v: 1 },
    });
    await settings.migrate();
    expect(await settings.getValue()).toEqual({
      mode: 'ratings',
      minVotes: 500,
      dimWatched: false,
      refresh: 'weekly',
      airDates: false,
    });
  });

  it('persists a change', async () => {
    await settings.setValue({ ...DEFAULT_SETTINGS, mode: 'ratings', minVotes: 500 });

    const stored = await settings.getValue();
    expect(stored.mode).toBe('ratings');
    expect(stored.minVotes).toBe(500);
  });
});
