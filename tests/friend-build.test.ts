// Must come first: installs an in-memory IndexedDB before Dexie is loaded.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { actionBadge, resetActionBadge, updateActionBadge } from '@/background/action-badge';
import { onInstall } from '@/background/install';
import { deleteDataset } from '@/db/imdb';
import { phaseText, type DatasetStatus } from '@/shared/dataset-status';
import { manifestFor, MINIMUM_CHROME_VERSION } from '../manifest.config';

const t = (key: string, subs: string[] = []) => `${key}(${subs.join(',')})`;

describe('phaseText', () => {
  it('shows the download size while downloading, the step otherwise', () => {
    const mb = 1024 * 1024;
    expect(phaseText({ phase: 'titles', done: 120 * mb, total: 230 * mb }, t)).toBe(
      'datasetPhaseTitles() 120 / 230 MB',
    );
    expect(phaseText({ phase: 'episodes', done: 5, total: 0 }, t)).toBe('datasetPhaseEpisodes()');
    expect(phaseText({ phase: 'writing', done: 1, total: 2 }, t)).toBe('datasetPhaseWriting()');
  });
});

describe('actionBadge (toolbar icon)', () => {
  const idle: DatasetStatus = { state: 'idle' };
  const building: DatasetStatus = {
    state: 'building',
    startedAt: 0,
    progress: { phase: 'titles', done: 50, total: 100 },
  };

  it('shows "!" until the IMDb data is there', () => {
    expect(actionBadge(false, idle, t)).toEqual({ text: '!', title: 'actionSetup()' });
  });

  it('shows the percentage while building', () => {
    // ratings 7% + half of titles (62%) = 38%
    expect(actionBadge(false, building, t)).toEqual({
      text: '38%',
      title: 'actionBuilding(38%)',
    });
  });

  it('shows nothing when all is well', () => {
    expect(actionBadge(true, idle, t)).toEqual({ text: '', title: 'extName()' });
  });

  it('applies it to the toolbar icon', async () => {
    fakeBrowser.reset();
    resetActionBadge();
    await deleteDataset();
    const setBadgeText = vi.fn(async () => {});
    const setTitle = vi.fn(async () => {});
    Object.assign(fakeBrowser, {
      action: {
        setBadgeText,
        setTitle,
        setBadgeBackgroundColor: async () => {},
        setBadgeTextColor: async () => {},
      },
    });
    // The fake browser has no translations.
    vi.spyOn(fakeBrowser.i18n, 'getMessage').mockImplementation((key: string) => key);
    await updateActionBadge();
    expect(setBadgeText).toHaveBeenCalledWith({ text: '!' });
    expect(setTitle).toHaveBeenCalledWith({ title: expect.stringContaining('actionSetup') });
    await updateActionBadge(); // nothing changed: no second round of calls
    expect(setBadgeText).toHaveBeenCalledTimes(1);
  });
});

describe('onInstall', () => {
  beforeEach(() => fakeBrowser.reset());
  afterEach(() => vi.useRealTimers());

  it('opens the welcome page on a fresh install', async () => {
    vi.useFakeTimers();
    const create = vi.spyOn(fakeBrowser.tabs, 'create');
    await onInstall('install', 10);
    expect(create).toHaveBeenCalledWith({ url: expect.stringMatching(/\/welcome\.html$/) });
  });

  it('opens nothing on an update', async () => {
    const create = vi.spyOn(fakeBrowser.tabs, 'create');
    await onInstall('update');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('manifest (friend build)', () => {
  it('fixes the extension id in production builds only', () => {
    const production = manifestFor({ mode: 'production' });
    expect(production.key).toBe(readFileSync('keys/extension-public-key.txt', 'utf8').trim());
    expect(manifestFor({ mode: 'development' }).key).toBeUndefined();
  });

  it('asks for a browser new enough for the IMDb data build', () => {
    expect(manifestFor({ mode: 'production' }).minimum_chrome_version).toBe(MINIMUM_CHROME_VERSION);
  });

  it('only asks for the permissions it uses', () => {
    const m = manifestFor({ mode: 'production' });
    expect(m.permissions).toEqual(['storage', 'offscreen', 'unlimitedStorage', 'alarms']);
    expect(m.host_permissions).toEqual(['https://datasets.imdbws.com/*']);
  });
});

describe('icons', () => {
  it.each([16, 32, 48, 128])('public/icon/%i.png is a %i×%i PNG with transparency', (size) => {
    const png = readFileSync(`public/icon/${size}.png`);
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(png.toString('ascii', 12, 16)).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(size);
    expect(png.readUInt32BE(20)).toBe(size);
    expect(png[25]).toBe(6); // RGBA
    // The pixel data unpacks to one filter byte + 4 bytes per pixel, per row.
    const idat = png.indexOf('IDAT');
    const length = png.readUInt32BE(idat - 4);
    expect(inflateSync(png.subarray(idat + 4, idat + 4 + length)).length).toBe(
      size * (size * 4 + 1),
    );
  });
});
