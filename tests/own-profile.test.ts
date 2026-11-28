import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { primeAdapter } from '@/content/adapters/prime';
import { shouldDetectProgress } from '@/content/progress';
import type { TileLookup } from '@/shared/lookup-types';
import {
  claimProfile,
  forgetProfile,
  mayTrackAutomatically,
  profileGuard,
} from '@/shared/own-profile';
import { ownStreamingProfiles } from '@/shared/user-state';

describe('primeAdapter.activeProfile', () => {
  // Synthetic: the real account menu is stripped from the committed fixtures (personal data).
  const page = (html: string) => new DOMParser().parseFromString(html, 'text/html');

  it('reads the active profile name from the account menu', () => {
    const doc = page(
      '<nav><span data-testid="active-profile-Alex"></span><span data-testid="active-profile-Alex"></span></nav>',
    );
    expect(primeAdapter.activeProfile!(doc)).toBe('Alex');
  });

  it('returns null when the page shows no profile', () => {
    expect(primeAdapter.activeProfile!(page('<main></main>'))).toBeNull();
    expect(
      primeAdapter.activeProfile!(page('<span data-testid="active-profile-"></span>')),
    ).toBeNull();
  });
});

describe('profileGuard', () => {
  const own = { name: 'Alex', since: 1 };

  it('tells own, other, unclaimed and unknown apart', () => {
    expect(profileGuard(own, 'Alex')).toBe('own');
    expect(profileGuard(own, 'Partner')).toBe('other');
    expect(profileGuard(undefined, 'Alex')).toBe('unclaimed');
    expect(profileGuard(own, null)).toBe('unknown');
  });

  it('only tracks automatically on your own profile, or when the page does not say', () => {
    expect(mayTrackAutomatically('own')).toBe(true);
    expect(mayTrackAutomatically('unknown')).toBe(true); // fail open: a layout change must not switch tracking off
    expect(mayTrackAutomatically('other')).toBe(false);
    expect(mayTrackAutomatically('unclaimed')).toBe(false);
  });
});

describe('claimProfile / forgetProfile', () => {
  beforeEach(() => fakeBrowser.reset());

  it('remembers a profile per service and forgets it again', async () => {
    await claimProfile('prime', 'Alex', 1000);
    await claimProfile('netflix', 'W', 2000);
    expect(await ownStreamingProfiles.getValue()).toEqual({
      prime: { name: 'Alex', since: 1000 },
      netflix: { name: 'W', since: 2000 },
    });
    await forgetProfile('prime');
    expect(await ownStreamingProfiles.getValue()).toEqual({ netflix: { name: 'W', since: 2000 } });
  });

  it('keeps the original date when the same profile is claimed again', async () => {
    await claimProfile('prime', 'Alex', 1000);
    await claimProfile('prime', 'Alex', 5000);
    expect((await ownStreamingProfiles.getValue()).prime?.since).toBe(1000);
  });
});

describe('shouldDetectProgress', () => {
  const rated = {
    key: 'k',
    state: 'rated',
    match: { tconst: 'tt1' },
    confidence: 1,
    reason: '',
    candidates: 1,
  } as unknown as TileLookup;
  const tile = { progress: 40 };

  it('reports a progress bar on your own profile', () => {
    expect(shouldDetectProgress(true, 'own', rated, tile)).toBe(true);
  });

  it("never on someone else's profile, in ratings-only mode, or without a bar", () => {
    expect(shouldDetectProgress(true, 'other', rated, tile)).toBe(false);
    expect(shouldDetectProgress(false, 'own', rated, tile)).toBe(false);
    expect(shouldDetectProgress(true, 'own', rated, {})).toBe(false);
    expect(
      shouldDetectProgress(true, 'own', { ...rated, state: 'uncertain' } as TileLookup, tile),
    ).toBe(false);
  });
});
