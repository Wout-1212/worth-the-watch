import { afterEach, describe, expect, it, vi } from 'vitest';
import { badgeView, removeAllBadges, renderBadge, type BadgeOptions } from '@/content/badge';
import type { TileLookup } from '@/shared/lookup-types';

const options: BadgeOptions = {
  minVotes: 100,
  locale: 'en',
  tracking: true,
  dimWatched: true,
  t: (key, subs = []) => `${key}(${subs.join(',')})`,
};

const match = {
  tconst: 'tt0816692',
  rating: 8.7,
  votes: 2_637_300,
  title: 'Interstellar',
  year: 2014,
  kind: 'movie' as const,
  runtime: 169,
  genres: ['Adventure', 'Drama', 'Sci-Fi'],
  endYear: 0,
  seasons: [],
};

const rated: TileLookup = {
  key: 'k',
  state: 'rated',
  match,
  confidence: 0.95,
  reason: '',
  candidates: 1,
};

describe('badgeView', () => {
  it('shows rating and compact votes, linking to the IMDb page', () => {
    expect(badgeView(rated, options)).toEqual({
      variant: 'rated',
      label: '8.7',
      votes: '2.6M',
      tooltip: 'badgeTooltipRated(Interstellar,2014,8.7,2,637,300)',
      href: 'https://www.imdb.com/title/tt0816692/',
      status: null,
      listed: false,
      dim: false,
    });
  });

  it('marks a title on the watchlist until it is watched, in tracking mode', () => {
    const view = badgeView(rated, options, '', undefined, true);
    expect(view).toMatchObject({ listed: true, dim: false });
    expect(view.tooltip.startsWith('badgeOnWatchlist() · ')).toBe(true);
    expect(badgeView(rated, options, '', 'watching', true).listed).toBe(true);
    expect(badgeView(rated, options, '', 'watched', true).listed).toBe(false);
    // A watched series stays until IMDb says it ended: new episodes may come.
    const running = { ...rated, match: { ...match, kind: 'series' as const, endYear: 0 } };
    expect(badgeView(running, options, '', 'watched', true)).toMatchObject({
      listed: true,
      dim: false,
    });
    expect(badgeView(running, options, '', 'not_interested', true).listed).toBe(false);
    const ended = { ...running, match: { ...running.match, endYear: 2019 } };
    expect(badgeView(ended, options, '', 'watched', true).listed).toBe(false);
    expect(badgeView(rated, { ...options, tracking: false }, '', undefined, true).listed).toBe(
      false,
    );
  });

  it('shows the status and dims Watched and Not interested, not Watching', () => {
    const watched = badgeView(rated, options, 'Interstellar', 'watched');
    expect(watched).toMatchObject({ status: 'watched', dim: true });
    expect(watched.tooltip).toMatch(/^statusWatched\(\) · badgeTooltipRated/);
    expect(badgeView(rated, options, '', 'not_interested').dim).toBe(true);
    expect(badgeView(rated, options, '', 'watching')).toMatchObject({
      status: 'watching',
      dim: false,
    });
  });

  it('keeps the icon but drops the dimming when the setting is off', () => {
    const view = badgeView(rated, { ...options, dimWatched: false }, '', 'watched');
    expect(view).toMatchObject({ status: 'watched', dim: false });
  });

  it('shows no status at all in ratings-only mode', () => {
    const view = badgeView(rated, { ...options, tracking: false }, '', 'watched');
    expect(view).toMatchObject({ status: null, dim: false });
    expect(view.tooltip).not.toContain('status');
  });

  it('never shows a status on an uncertain match', () => {
    const uncertain = { ...rated, state: 'uncertain' } as TileLookup;
    expect(badgeView(uncertain, options, '', 'watched')).toMatchObject({
      status: null,
      dim: false,
    });
  });

  it('formats numbers for the given locale', () => {
    const nl = badgeView(rated, { ...options, locale: 'nl' });
    expect(nl.label).toBe('8,7');
  });

  it('greys out a rating with fewer votes than the setting', () => {
    const few = { ...rated, match: { ...match, votes: 40 } } as TileLookup;
    expect(badgeView(few, options).variant).toBe('lowVotes');
  });

  it('shows IMDb ? for an uncertain match and links to a search', () => {
    const view = badgeView({ ...rated, state: 'uncertain' } as TileLookup, options);
    expect(view).toMatchObject({ variant: 'uncertain', label: 'badgeUncertain()', votes: '' });
    expect(view.href).toBe('https://www.imdb.com/find/?q=Interstellar&s=tt');
  });

  it('searches IMDb for the site’s title, not for our guess', () => {
    const view = badgeView(
      { ...rated, state: 'uncertain', confidence: 0.5 } as TileLookup,
      options,
      'Mission: Impossible - Dead Reckoning',
    );
    expect(view.href).toBe(
      'https://www.imdb.com/find/?q=Mission%3A%20Impossible%20-%20Dead%20Reckoning&s=tt',
    );
  });

  it('hides a weak guess from the tooltip', () => {
    const weak = { ...rated, state: 'uncertain', confidence: 0.2 } as TileLookup;
    expect(badgeView(weak, options).tooltip).toBe('badgeTooltipNoReliableMatch()');
    const fair = { ...rated, state: 'uncertain', confidence: 0.5 } as TileLookup;
    expect(badgeView(fair, options).tooltip).toContain('badgeTooltipUncertain(Interstellar');
  });

  it('shows nothing when there is no match or no data', () => {
    expect(badgeView({ key: 'k', state: 'none' }, options).variant).toBe('hidden');
    expect(badgeView({ key: 'k', state: 'noData' }, options).variant).toBe('hidden');
  });
});

describe('renderBadge', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  const anchor = () => {
    const el = document.createElement('div');
    document.body.append(el);
    return el;
  };

  it('adds one badge per anchor and updates it in place', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options));
    renderBadge(a, badgeView({ ...rated, state: 'uncertain' } as TileLookup, options));
    const hosts = a.querySelectorAll('.wtw-badge-host');
    expect(hosts).toHaveLength(1);
    const badge = hosts[0]!.shadowRoot!.querySelector('[role="link"]')!;
    expect(badge.className).toBe('badge uncertain');
  });

  it('removes the badge when the result becomes hidden', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options));
    renderBadge(a, badgeView({ key: 'k', state: 'none' }, options));
    expect(a.querySelector('.wtw-badge-host')).toBeNull();
  });

  it('opens IMDb on click without letting the click reach the tile', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const tileClick = vi.fn();
    const a = anchor();
    a.addEventListener('click', tileClick);
    renderBadge(a, badgeView(rated, options));

    a.querySelector<HTMLElement>('.wtw-badge-host')!.click();
    expect(open).toHaveBeenCalledWith(
      'https://www.imdb.com/title/tt0816692/',
      '_blank',
      'noopener,noreferrer',
    );
    expect(tileClick).not.toHaveBeenCalled();
  });

  it('sits in the corner the adapter asks for, and can move', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options), 'top-left');
    const host = a.querySelector<HTMLElement>('.wtw-badge-host')!;
    expect(host.style.getPropertyValue('left')).toBe('6px');
    expect(host.style.getPropertyValue('right')).toBe('');

    renderBadge(a, badgeView(rated, options), 'bottom-right');
    expect(host.style.getPropertyValue('bottom')).toBe('6px');
    expect(host.style.getPropertyValue('top')).toBe('');
    expect(host.style.getPropertyValue('left')).toBe('');
  });

  it('makes a static anchor the positioning context', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options));
    expect(a.style.position).toBe('relative');
  });

  it('shows the status icon in the badge', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options, '', 'watched'));
    const icon = a.querySelector('.wtw-badge-host')!.shadowRoot!.querySelector('.status')!;
    expect(icon.textContent).toBe('✓');
    expect(icon.className).toBe('status watched');

    renderBadge(a, badgeView(rated, options));
    expect(icon.textContent).toBe('');
  });

  it('adds one dim overlay for a watched tile and removes it again', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options, '', 'watched'));
    renderBadge(a, badgeView(rated, options, '', 'not_interested'));
    expect(a.querySelectorAll('.wtw-dim')).toHaveLength(1);
    expect(a.querySelector<HTMLElement>('.wtw-dim')!.style.pointerEvents).toBe('none');

    renderBadge(a, badgeView(rated, options, '', 'watching'));
    expect(a.querySelector('.wtw-dim')).toBeNull();
  });

  it('removes the dim overlay together with the badge', () => {
    const a = anchor();
    renderBadge(a, badgeView(rated, options, '', 'watched'));
    renderBadge(a, badgeView({ key: 'k', state: 'none' }, options));
    expect(a.querySelector('.wtw-dim')).toBeNull();
  });

  it('returns the badge host, or null when hidden', () => {
    const a = anchor();
    expect(renderBadge(a, badgeView(rated, options))).toBe(a.querySelector('.wtw-badge-host'));
    expect(renderBadge(a, badgeView({ key: 'k', state: 'none' }, options))).toBeNull();
  });

  it('removeAllBadges cleans up badges and overlays', () => {
    renderBadge(anchor(), badgeView(rated, options));
    renderBadge(anchor(), badgeView(rated, options, '', 'watched'));
    removeAllBadges(document);
    expect(document.querySelectorAll('.wtw-badge-host, .wtw-dim')).toHaveLength(0);
  });
});
