import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  hoverCardView,
  startHoverCard,
  type CardContext,
  type CardOptions,
  type HoverCard,
} from '@/content/hover-card';
import { badgeView, renderBadge, type BadgeOptions } from '@/content/badge';
import type {
  MatchedTitle,
  MatchFixRequest,
  StatusChange,
  TileLookup,
  WatchStatus,
} from '@/shared/lookup-types';

const t = (key: string, subs: string[] = []) => `${key}(${subs.join(',')})`;
const options: CardOptions = { locale: 'en', tracking: true, t };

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
const uncertain = { ...rated, state: 'uncertain', confidence: 0.5 } as TileLookup;
const weak = { ...rated, state: 'uncertain', confidence: 0.1 } as TileLookup;

describe('hoverCardView', () => {
  it('shows what was matched, the rating, a link to IMDb and status buttons', () => {
    const view = hoverCardView(rated, 'watched', options)!;
    expect(view.heading).toBe('Interstellar (2014)');
    expect(view.details).toEqual(['cardMovie()', 'cardRuntime(169)', 'Adventure · Drama · Sci-Fi']);
    expect(view.rating).toBe('cardRating(8.7,2,637,300)');
    expect(view.link.href).toBe('https://www.imdb.com/title/tt0816692/');
    expect(view.statuses?.map((s) => [s.status, s.active])).toEqual([
      ['watching', false],
      ['watched', true],
      ['not_interested', false],
    ]);
  });

  it('offers the watchlist only for a confident match in tracking mode', () => {
    expect(hoverCardView(rated, undefined, options)!.watchlist).toEqual({
      active: false,
      label: 'cardWatchlistAdd()',
    });
    expect(hoverCardView(rated, undefined, options, '', true)!.watchlist?.active).toBe(true);
    expect(hoverCardView(uncertain, undefined, options)!.watchlist).toBeNull();
    expect(hoverCardView(weak, undefined, options)!.watchlist).toBeNull();
    expect(hoverCardView(rated, undefined, { ...options, tracking: false })!.watchlist).toBeNull();
  });

  it('leaves out unknown runtime and genres', () => {
    const bare = { ...rated, match: { ...match, runtime: 0, genres: [] } } as TileLookup;
    expect(hoverCardView(bare, undefined, options)!.details).toEqual(['cardMovie()']);
  });

  it('labels an uncertain match as a guess, searches IMDb and offers no statuses', () => {
    const view = hoverCardView(uncertain, undefined, options, 'Site Title')!;
    expect(view.heading).toBe('cardBestGuess(Interstellar (2014))');
    expect(view.link.href).toBe('https://www.imdb.com/find/?q=Site%20Title&s=tt');
    expect(view.statuses).toBeNull();
  });

  it('hides a weak guess completely', () => {
    const view = hoverCardView(weak, undefined, options)!;
    expect(view).toMatchObject({ heading: 'cardNoReliableMatch()', details: [], rating: '' });
    expect(view.statuses).toBeNull();
  });

  it('has no status buttons in ratings-only mode', () => {
    expect(hoverCardView(rated, undefined, { ...options, tracking: false })!.statuses).toBeNull();
  });

  it('has nothing to show without a match', () => {
    expect(hoverCardView({ key: 'k', state: 'none' }, undefined, options)).toBeNull();
  });
});

describe('hoverCardView: match fix actions', () => {
  it('offers confirm, fix and not-on-IMDb for a guess', () => {
    expect(hoverCardView(uncertain, undefined, options)!.fix).toBe('confirm');
  });
  it('offers fix and not-on-IMDb when there is no usable guess', () => {
    expect(hoverCardView(weak, undefined, options)!.fix).toBe('fixOnly');
  });
  it('offers "wrong title" for a confident match, and undo for the user\'s own fix', () => {
    expect(hoverCardView(rated, undefined, options)!.fix).toBe('wrong');
    expect(hoverCardView({ ...rated, fixed: true } as TileLookup, undefined, options)!.fix).toBe(
      'fixed',
    );
  });
});

describe('startHoverCard', () => {
  const badgeOptions: BadgeOptions = {
    minVotes: 100,
    locale: 'en',
    tracking: true,
    dimWatched: true,
    t,
  };
  let card: HoverCard | undefined;
  let statuses: Map<string, WatchStatus>;
  let setStatus: ReturnType<typeof vi.fn<(c: StatusChange) => Promise<void>>>;
  let contexts: WeakMap<HTMLElement, CardContext>;
  let previewMatch: ReturnType<typeof vi.fn<(t: string) => Promise<MatchedTitle | null>>>;
  let saveMatch: ReturnType<typeof vi.fn<(f: MatchFixRequest) => Promise<void>>>;
  let clearMatch: ReturnType<typeof vi.fn<(k: string) => Promise<void>>>;

  beforeEach(() => {
    vi.useFakeTimers();
    statuses = new Map();
    contexts = new WeakMap();
    setStatus = vi.fn(async (c: StatusChange) => {
      if (c.status) statuses.set(c.tconst, c.status);
      else statuses.delete(c.tconst);
    });
    previewMatch = vi.fn(async (tconst: string) =>
      tconst === 'tt11083552' ? { ...match, tconst, title: 'Wrath of Man', year: 2021 } : null,
    );
    saveMatch = vi.fn(async () => {});
    clearMatch = vi.fn(async () => {});
    card = startHoverCard({
      doc: document,
      contextOf: (h) => contexts.get(h),
      options: () => options,
      statusOf: (tc) => statuses.get(tc),
      setStatus,
      listedOf: () => false,
      setListed: vi.fn(async () => {}),
      previewMatch,
      saveMatch,
      clearMatch,
    });
  });

  afterEach(() => {
    card?.stop();
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  const badge = (result: TileLookup = rated) => {
    const anchor = document.createElement('div');
    document.body.append(anchor);
    const host = renderBadge(anchor, badgeView(result, badgeOptions))!;
    contexts.set(host, {
      result,
      siteTitle: 'Interstellar',
      rawTitle: 'Interstellar (4K UHD)',
      type: 'movie',
      service: 'prime',
      serviceId: 'p1',
    });
    return host;
  };
  // The card lives inside a badge's shadow root (or on the body as a fallback).
  const cardHost = () =>
    document.querySelector<HTMLElement>('.wtw-card-host') ??
    [...document.querySelectorAll('.wtw-badge-host')]
      .map((b) => b.shadowRoot!.querySelector<HTMLElement>('.wtw-card-host'))
      .find(Boolean) ??
    null;
  const isOpen = () => cardHost()?.style.getPropertyValue('display') === 'block';
  const hover = (el: HTMLElement) =>
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
  const leave = (el: HTMLElement) =>
    el.dispatchEvent(
      new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
    );
  const button = (status: WatchStatus) =>
    cardHost()!.shadowRoot!.querySelector<HTMLElement>(`button[data-status="${status}"]`)!;

  it('opens after the hover delay and closes after leaving', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(200);
    expect(isOpen()).toBe(false);
    vi.advanceTimersByTime(150);
    expect(isOpen()).toBe(true);

    leave(host);
    vi.advanceTimersByTime(250);
    expect(isOpen()).toBe(false);
  });

  it('does not open when the pointer only passes over the badge', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(100);
    leave(host);
    vi.advanceTimersByTime(500);
    expect(isOpen()).toBe(false);
  });

  it('stays open anywhere on the tile, and closes once the pointer leaves the tile', () => {
    // A tile (like Prime's enlarged preview) with the badge on its artwork and a title below.
    const tile = document.createElement('article');
    const artwork = document.createElement('div');
    const below = document.createElement('p');
    tile.append(artwork, below);
    document.body.append(tile);
    const host = renderBadge(artwork, badgeView(rated, badgeOptions))!;
    contexts.set(host, {
      result: rated,
      siteTitle: 'Interstellar',
      rawTitle: 'Interstellar',
      service: 'prime',
      tile,
    });

    hover(host);
    vi.advanceTimersByTime(300);
    expect(isOpen()).toBe(true);

    // Off the badge, onto the rest of the tile: stays open.
    host.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: below }));
    below.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(isOpen()).toBe(true);

    // Off the tile: closes.
    below.dispatchEvent(
      new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
    );
    vi.advanceTimersByTime(250);
    expect(isOpen()).toBe(false);
  });

  it('stays open while the pointer is on the card', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    leave(host);
    cardHost()!.dispatchEvent(new PointerEvent('pointerenter'));
    vi.advanceTimersByTime(500);
    expect(isOpen()).toBe(true);
  });

  it('sets a status, and clears it on a second click', async () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);

    button('watched').click();
    expect(setStatus).toHaveBeenLastCalledWith({
      tconst: 'tt0816692',
      status: 'watched',
      service: 'prime',
      serviceId: 'p1',
    });
    await vi.runOnlyPendingTimersAsync();
    card!.refresh();
    expect(button('watched').getAttribute('aria-pressed')).toBe('true');

    button('watched').click();
    expect(setStatus).toHaveBeenLastCalledWith(expect.objectContaining({ status: null }));
  });

  it('keeps clicks from reaching the site', () => {
    const siteClick = vi.fn();
    document.addEventListener('click', siteClick);
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    button('watching').click();
    expect(siteClick).not.toHaveBeenCalled();
    document.removeEventListener('click', siteClick);
  });

  it('shows no status buttons for an uncertain match', () => {
    const host = badge(uncertain);
    hover(host);
    vi.advanceTimersByTime(300);
    expect(isOpen()).toBe(true);
    expect(cardHost()!.shadowRoot!.querySelector('[data-action="status"]')).toBeNull();
  });

  it("opens inside the site's own preview element when the adapter names one", () => {
    // Like Prime: article > section[card-section] (the enlarged preview) > artwork > badge.
    const tile = document.createElement('article');
    const preview = document.createElement('section');
    const artwork = document.createElement('div');
    preview.append(artwork);
    tile.append(preview);
    document.body.append(tile);
    const host = renderBadge(artwork, badgeView(rated, badgeOptions))!;
    contexts.set(host, {
      result: rated,
      siteTitle: 'Interstellar',
      rawTitle: 'Interstellar',
      service: 'prime',
      tile,
      mount: preview,
    });
    hover(host);
    vi.advanceTimersByTime(300);
    const card = preview.querySelector<HTMLElement>(':scope > .wtw-card-host');
    expect(card).not.toBeNull();
    expect(card!.style.getPropertyValue('display')).toBe('block');

    // Moving from the badge onto our card stays inside the preview: open.
    host.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: card }));
    card!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(card!.style.getPropertyValue('display')).toBe('block');
  });

  it('opens inside the badge, so the site still sees the pointer on its tile', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    expect(cardHost()!.getRootNode()).toBe(host.shadowRoot);
  });

  it('does not open IMDb when a status button inside the badge is clicked', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    button('watched').click();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('closes when its badge disappears (the site closed its preview)', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    expect(isOpen()).toBe(true);
    host.remove();
    vi.advanceTimersByTime(50);
    expect(isOpen()).toBe(false);
  });

  const shadow = () => cardHost()!.shadowRoot!;
  const action = (name: string) => shadow().querySelector<HTMLElement>(`[data-action="${name}"]`);
  const open = (result: TileLookup = rated) => {
    const host = badge(result);
    hover(host);
    vi.advanceTimersByTime(300);
    return host;
  };
  const type = async (text: string) => {
    const input = shadow().querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await vi.advanceTimersByTimeAsync(300);
  };

  it("confirms a guess as the user's fix in one click", () => {
    open(uncertain);
    action('confirm')!.click();
    expect(saveMatch).toHaveBeenCalledWith({
      service: 'prime',
      type: 'movie',
      title: 'Interstellar',
      rawTitle: 'Interstellar (4K UHD)',
      serviceId: 'p1',
      tconst: 'tt0816692',
    });
  });

  it('marks a title "not on IMDb"', () => {
    open(uncertain);
    action('not-on-imdb')!.click();
    expect(saveMatch).toHaveBeenCalledWith(expect.objectContaining({ tconst: null }));
  });

  it("undoes the user's own fix", () => {
    open({ ...rated, fixed: true } as TileLookup);
    action('undo')!.click();
    expect(clearMatch).toHaveBeenCalledWith('prime:movie:interstellar');
  });

  it('fixes a wrong match by pasting an IMDb link, with a preview first', async () => {
    open();
    action('fix')!.click();
    expect(shadow().querySelector('input')).not.toBeNull();
    expect((action('save') as HTMLButtonElement).disabled).toBe(true);

    await type('not a link');
    expect(shadow().querySelector('.result')!.textContent).toBe('cardFixInvalid()');

    await type('https://www.imdb.com/title/tt0000001/');
    expect(shadow().querySelector('.result')!.textContent).toBe('cardFixNotInData()');

    await type('https://www.imdb.com/title/tt11083552/?ref_=x');
    expect(shadow().querySelector('.result')!.textContent).toBe(
      'cardFixFound(Wrath of Man (2021))',
    );
    action('save')!.click();
    expect(saveMatch).toHaveBeenCalledWith(expect.objectContaining({ tconst: 'tt11083552' }));
  });

  it('stays open while the fix form is open, even when the pointer leaves', async () => {
    const host = open();
    action('fix')!.click();
    leave(host);
    vi.advanceTimersByTime(1000);
    expect(isOpen()).toBe(true);
  });

  it("keeps typing away from the site's keyboard shortcuts; Escape closes the form", () => {
    const siteKeys = vi.fn();
    document.addEventListener('keydown', siteKeys);
    open();
    action('fix')!.click();
    const input = shadow().querySelector('input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true, composed: true }));
    expect(siteKeys).not.toHaveBeenCalled();
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    expect(shadow().querySelector('input')).toBeNull();
    expect(isOpen()).toBe(true); // the form closed, not the card
    document.removeEventListener('keydown', siteKeys);
  });

  it('closes on Escape', () => {
    const host = badge();
    hover(host);
    vi.advanceTimersByTime(300);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(isOpen()).toBe(false);
  });
});
