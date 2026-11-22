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

  it('persists a change', async () => {
    await settings.setValue({ ...DEFAULT_SETTINGS, mode: 'ratings', minVotes: 500 });

    const stored = await settings.getValue();
    expect(stored.mode).toBe('ratings');
    expect(stored.minVotes).toBe(500);
  });
});
