import { parseImdbId } from '@/dataset/imdb-files';
import type {
  MatchedTitle,
  MatchFixRequest,
  StatusChange,
  TileLookup,
  WatchlistChange,
  WatchStatus,
} from '@/shared/lookup-types';
import { WATCH_STATUSES } from '@/shared/lookup-types';
import { matchFixKey } from '@/shared/match-fix-key';
import type { ServiceId } from './adapters/types';
import {
  canHaveStatus,
  STATUS_ICON,
  STATUS_MESSAGE,
  WEAK_GUESS,
  type StatusMessage,
} from './badge';
import { BADGE_HOST_CLASS, CARD_HOST_CLASS } from './own-nodes';

/**
 * The card that opens when you hover a badge: what we matched (title, year,
 * type, runtime, genres, votes), a link to IMDb, the status buttons, and the
 * match fix (confirm a guess, paste the right IMDb link, or "not on IMDb").
 *
 * There is ONE card per page (hundreds of hidden cards would be wasted DOM),
 * moved into the hovered badge so the site keeps its own hover preview open
 * (see `mount`). Hovering is detected by event delegation on the document,
 * so badges need no listeners of their own.
 */

export type CardMessage =
  | 'cardMovie'
  | 'cardSeries'
  | 'cardRuntime'
  | 'cardRating'
  | 'cardBestGuess'
  | 'cardNoReliableMatch'
  | 'cardOpenImdb'
  | 'cardSearchImdb'
  | 'cardStatusClear'
  | 'cardWatchlistAdd'
  | 'cardWatchlistOn'
  | 'cardWatchlistRemove'
  | 'cardConfirmGuess'
  | 'cardFixMatch'
  | 'cardNotOnImdb'
  | 'cardWrongTitle'
  | 'cardFixedByYou'
  | 'cardUndoFix'
  | 'cardFixPrompt'
  | 'cardFixInvalid'
  | 'cardFixNotInData'
  | 'cardFixFound'
  | 'cardFixSave'
  | 'cardFixCancel'
  | StatusMessage;

export interface CardOptions {
  locale: string;
  /** "Ratings + tracking" mode: show the status buttons. */
  tracking: boolean;
  t: (key: CardMessage, substitutions?: string[]) => string;
}

export interface CardStatusButton {
  status: WatchStatus;
  icon: string;
  label: string;
  active: boolean;
}

export interface CardView {
  /** "Interstellar (2014)", or "Best guess: …" when uncertain. */
  heading: string;
  /** ["Movie", "169 min", "Adventure · Drama · Sci-Fi"]. */
  details: string[];
  /** "IMDb 8.7/10 · 2,637,300 votes"; empty when there's no usable guess. */
  rating: string;
  link: { href: string; label: string };
  /** `null`: no status buttons (uncertain match, or ratings-only mode). */
  statuses: CardStatusButton[] | null;
  /** The watchlist button; `null` under the same conditions as the statuses. */
  watchlist: { active: boolean; label: string } | null;
  /**
   * Match-fix actions: `confirm` (a guess: "yes, that's it", fix, not on IMDb),
   * `fixOnly` (no usable guess: fix, not on IMDb), `wrong` (a confident match:
   * "wrong title? fix"), `fixed` (the user's own fix: undo).
   */
  fix: 'confirm' | 'fixOnly' | 'wrong' | 'fixed';
}

const IMDB = 'https://www.imdb.com';

/**
 * What the card shows for a tile. Pure (no DOM), so every state is easy to test.
 * Statuses are only offered for a confident match: setting one on a guess
 * could mark the wrong title as watched.
 */
export function hoverCardView(
  result: TileLookup,
  status: WatchStatus | undefined,
  { locale, tracking, t }: CardOptions,
  siteTitle?: string,
  listed = false,
): CardView | null {
  if (result.state !== 'rated' && result.state !== 'uncertain') return null;
  const m = result.match;
  const search = {
    href: `${IMDB}/find/?q=${encodeURIComponent(siteTitle || m.title)}&s=tt`,
    label: t('cardSearchImdb'),
  };
  if (result.state === 'uncertain' && result.confidence < WEAK_GUESS) {
    return {
      heading: t('cardNoReliableMatch'),
      details: [],
      rating: '',
      link: search,
      statuses: null,
      watchlist: null,
      fix: 'fixOnly',
    };
  }

  const titleYear = m.year ? `${m.title} (${m.year})` : m.title;
  const details = [
    t(m.kind === 'series' ? 'cardSeries' : 'cardMovie'),
    ...(m.runtime ? [t('cardRuntime', [String(m.runtime)])] : []),
    ...(m.genres.length ? [m.genres.join(' · ')] : []),
  ];
  const rating = t('cardRating', [
    new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      m.rating,
    ),
    new Intl.NumberFormat(locale).format(m.votes),
  ]);

  if (!canHaveStatus(result)) {
    return {
      heading: t('cardBestGuess', [titleYear]),
      details,
      rating,
      link: search,
      statuses: null,
      watchlist: null,
      fix: 'confirm',
    };
  }
  return {
    heading: titleYear,
    details,
    rating,
    link: { href: `${IMDB}/title/${m.tconst}/`, label: t('cardOpenImdb') },
    statuses: tracking
      ? WATCH_STATUSES.map((s) => ({
          status: s,
          icon: STATUS_ICON[s],
          label: t(STATUS_MESSAGE[s]),
          active: s === status,
        }))
      : null,
    watchlist: tracking
      ? { active: listed, label: t(listed ? 'cardWatchlistOn' : 'cardWatchlistAdd') }
      : null,
    fix: result.fixed ? 'fixed' : 'wrong',
  };
}

/** What the card needs to know about the tile under a badge. */
export interface CardContext {
  result: TileLookup;
  /**
   * The whole tile the badge sits on. Once the card is open it stays open
   * while the pointer is anywhere on this tile (also the site's enlarged
   * hover preview of it), not only on the badge.
   */
  tile?: HTMLElement;
  /** Where to place the card: the element the site's hover preview lives in (SiteAdapter.cardMount). */
  mount?: HTMLElement;
  /** The cleaned title the matcher searched for: a fix applies to this title. */
  siteTitle: string;
  /** As the site shows it, for the dashboard's list of fixes. */
  rawTitle: string;
  type?: 'movie' | 'series';
  service: ServiceId;
  serviceId?: string;
  /** The title's page on the service, for the watchlist. */
  url?: string;
}

/** The "paste the right IMDb link" form, while it's open. */
interface EditState {
  value: string;
  preview: MatchedTitle | null;
  error: string;
}

export interface HoverCardOptions {
  doc: Document;
  /** The tile behind a badge host (set by the renderer). */
  contextOf: (badgeHost: HTMLElement) => CardContext | undefined;
  options: () => CardOptions;
  statusOf: (tconst: string) => WatchStatus | undefined;
  setStatus: (change: StatusChange) => Promise<void>;
  listedOf: (tconst: string) => boolean;
  setListed: (change: WatchlistChange) => Promise<void>;
  /** What an IMDb id points to (local data); null = not in it. */
  previewMatch: (tconst: string) => Promise<MatchedTitle | null>;
  saveMatch: (fix: MatchFixRequest) => Promise<void>;
  clearMatch: (key: string) => Promise<void>;
  openDelay?: number;
  closeDelay?: number;
  /** Wait after typing before looking the pasted id up. */
  previewDelay?: number;
}

export interface HoverCard {
  /** Redraw the open card (after a status or settings change). */
  refresh(): void;
  stop(): void;
}

const CARD_WIDTH = 320;
const GAP = 6;
const MARGIN = 8;

const CSS = `
:host { all: initial; }
.card {
  box-sizing: border-box; width: ${CARD_WIDTH}px; padding: 10px 12px;
  border-radius: 8px; background: rgba(24, 24, 27, 0.97); color: #f4f4f5;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 8px 24px rgba(0, 0, 0, 0.6);
  font: 400 13px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
  animation: in 120ms ease-out;
}
@keyframes in { from { opacity: 0; transform: translateY(-2px); } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
.heading { margin: 0 0 4px; font-weight: 650; font-size: 14px; }
.details { margin: 0 0 6px; color: #a1a1aa; }
.rating { margin: 0 0 8px; }
.rating::before { content: "★ "; color: #f5c518; }
.statuses { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 8px; }
.statuses button { min-width: max-content; }
button {
  flex: 1 1 auto; min-width: 0; padding: 5px 6px; border: 1px solid #3f3f46; border-radius: 6px;
  background: #27272a; color: #e4e4e7; font: 500 12px/1.2 inherit; font-family: inherit;
  cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
button:hover { background: #3f3f46; }
button[aria-pressed="true"] { border-color: #f5c518; background: #3f3a1a; color: #fff; }
.link { color: #f5c518; text-decoration: none; cursor: pointer; }
.link:hover { text-decoration: underline; }
.actions { display: flex; gap: 4px; flex-wrap: wrap; margin: 0 0 8px; }
.footer { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.quiet {
  flex: none; padding: 0; border: 0; background: none; color: #a1a1aa;
  font: 400 12px/1.3 inherit; font-family: inherit; text-decoration: underline;
}
.quiet:hover { background: none; color: #e4e4e7; }
.fixed { color: #a1a1aa; font-size: 12px; }
.edit { margin: 0 0 8px; }
.edit label { display: block; margin: 0 0 4px; color: #d4d4d8; }
input {
  box-sizing: border-box; width: 100%; padding: 5px 7px; margin: 0 0 4px;
  border: 1px solid #52525b; border-radius: 6px; background: #18181b; color: #f4f4f5;
  font: 400 13px/1.3 inherit; font-family: inherit;
}
input:focus { outline: 2px solid #f5c518; outline-offset: -1px; }
.result { min-height: 1.3em; margin: 0 0 6px; font-size: 12px; color: #a1a1aa; }
.result.error { color: #fca5a5; }
.result.found { color: #86efac; }
button.primary { border-color: #f5c518; background: #f5c518; color: #18181b; }
button.primary:hover { background: #ffd84d; }
button:disabled { opacity: 0.5; cursor: default; }
`;

/** Keep clicks in the card from reaching the site (Prime navigates on pointer events). */
const SWALLOWED = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick'];

/** Typing in the fix field must not trigger the site's keyboard shortcuts. */
const KEY_EVENTS = ['keydown', 'keyup', 'keypress', 'input', 'paste', 'copy', 'cut'];

export function startHoverCard({
  doc,
  contextOf,
  options,
  statusOf,
  setStatus,
  listedOf,
  setListed,
  previewMatch,
  saveMatch,
  clearMatch,
  openDelay = 300,
  closeDelay = 200,
  previewDelay = 250,
}: HoverCardOptions): HoverCard {
  const win = doc.defaultView ?? window;
  let host: HTMLElement | null = null;
  let current: HTMLElement | null = null; // badge host the card belongs to
  let opening: HTMLElement | null = null; // badge host waiting for the open delay
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  let follow: number | undefined; // animation frame while the card is open
  let lastRect = '';
  /** While the fix form is open the card is pinned: it ignores pointer-leave and scrolling. */
  let editing: EditState | null = null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  const ensureHost = (): HTMLElement => {
    if (host) return host;
    host = doc.createElement('div');
    host.className = CARD_HOST_CLASS;
    for (const [prop, value] of Object.entries({
      position: 'fixed',
      'z-index': '2147483647',
      top: '0',
      left: '0',
      display: 'none',
    })) {
      host.style.setProperty(prop, value, 'important');
    }
    const shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = CSS;
    shadow.append(style);
    host.addEventListener('pointerenter', () => clearTimeout(closeTimer));
    host.addEventListener('pointerleave', scheduleClose);
    for (const type of SWALLOWED) host.addEventListener(type, onCardEvent);
    for (const type of KEY_EVENTS) host.addEventListener(type, onKeyEvent);
    host.addEventListener('input', (e) => onInputEvent(e));
    return host;
  };

  const fail = (what: string) => (err: unknown) =>
    console.warn(`[Worth The Watch] ${what} failed`, err);

  /** The fix request for the tile under the card, pointing to `tconst`. */
  const fixRequest = (ctx: CardContext, tconst: string | null): MatchFixRequest => ({
    service: ctx.service,
    ...(ctx.type && { type: ctx.type }),
    title: ctx.siteTitle,
    rawTitle: ctx.rawTitle,
    ...(ctx.serviceId && { serviceId: ctx.serviceId }),
    tconst,
  });

  const startEditing = () => {
    editing = { value: '', preview: null, error: '' };
    if (current) draw(current);
    host?.shadowRoot?.querySelector('input')?.focus();
  };

  const stopEditing = () => {
    clearTimeout(previewTimer);
    editing = null;
    if (current) draw(current);
  };

  /** Look up what was pasted; updates only the result line, so typing keeps focus. */
  const onFixInput = (value: string) => {
    if (!editing) return;
    editing.value = value;
    editing.preview = null;
    editing.error = '';
    updateEditResult();
    clearTimeout(previewTimer);
    if (!value.trim()) return;
    const tconst = parseImdbId(value);
    const t = options().t;
    if (!tconst) {
      editing.error = t('cardFixInvalid');
      updateEditResult();
      return;
    }
    previewTimer = setTimeout(() => {
      previewMatch(tconst)
        .then((found) => {
          if (!editing || editing.value !== value) return; // typed on meanwhile
          editing.preview = found;
          editing.error = found ? '' : t('cardFixNotInData');
          updateEditResult();
        })
        .catch(fail('looking up the IMDb id'));
    }, previewDelay);
  };

  const updateEditResult = () => {
    const root = host?.shadowRoot;
    if (!root || !editing) return;
    const line = root.querySelector<HTMLElement>('.result');
    const save = root.querySelector<HTMLButtonElement>('button[data-action="save"]');
    const p = editing.preview;
    if (line) {
      line.className = `result${editing.error ? ' error' : p ? ' found' : ''}`;
      line.textContent =
        editing.error ||
        (p ? options().t('cardFixFound', [p.year ? `${p.title} (${p.year})` : p.title]) : '');
    }
    if (save) save.disabled = !p;
  };

  const saveEdit = () => {
    const ctx = current && contextOf(current);
    if (!ctx || !editing?.preview) return;
    const request = fixRequest(ctx, editing.preview.tconst);
    stopEditing();
    saveMatch(request).catch(fail('saving the match'));
  };

  function onKeyEvent(event: Event): void {
    event.stopPropagation(); // not preventDefault: typing has to work
    if (event.type !== 'keydown') return;
    const key = (event as KeyboardEvent).key;
    if (key === 'Escape') {
      if (editing) stopEditing();
      else hide();
    } else if (key === 'Enter' && editing) {
      saveEdit();
    }
  }

  function onCardEvent(event: Event): void {
    // The field needs its default behaviour (focus, caret, selection).
    const onField = (event.composedPath()[0] as Element | undefined)?.tagName === 'INPUT';
    if (!onField) event.preventDefault();
    event.stopPropagation();
    if (event.type !== 'click' || !current) return;
    const ctx = contextOf(current);
    if (!ctx) return;
    const target = event
      .composedPath()
      .find((n) => n instanceof HTMLElement && n.dataset.action) as HTMLElement | undefined;
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'link' && target.dataset.href) {
      win.open(target.dataset.href, '_blank', 'noopener,noreferrer');
    } else if (action === 'fix') {
      startEditing();
    } else if (action === 'cancel') {
      stopEditing();
    } else if (action === 'save') {
      saveEdit();
    } else if (action === 'confirm' && ctx.result.state === 'uncertain') {
      // "Yes, that's it": the best guess becomes the user's fix.
      saveMatch(fixRequest(ctx, ctx.result.match.tconst)).catch(fail('saving the match'));
    } else if (action === 'not-on-imdb') {
      hide(); // the badge disappears with it
      saveMatch(fixRequest(ctx, null)).catch(fail('saving the match'));
    } else if (action === 'undo') {
      clearMatch(matchFixKey(ctx.service, ctx.type, ctx.siteTitle)).catch(
        fail('undoing the match'),
      );
    } else if (action === 'watchlist' && canHaveStatus(ctx.result)) {
      const { tconst, title, year, kind } = ctx.result.match;
      setListed({
        tconst,
        on: !listedOf(tconst),
        title,
        year,
        kind,
        service: ctx.service,
        ...(ctx.serviceId && { serviceId: ctx.serviceId }),
        ...(ctx.url && { url: ctx.url }),
      }).catch(fail('saving the watchlist'));
    } else if (action === 'status' && canHaveStatus(ctx.result)) {
      const status = target.dataset.status as WatchStatus;
      const tconst = ctx.result.match.tconst;
      setStatus({
        tconst,
        // Clicking the active status again clears it.
        status: statusOf(tconst) === status ? null : status,
        service: ctx.service,
        ...(ctx.serviceId && { serviceId: ctx.serviceId }),
        ...(ctx.url && { url: ctx.url }),
      }).catch((err: unknown) => console.warn('[Worth The Watch] saving the status failed', err));
    }
  }

  const hide = () => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    clearTimeout(previewTimer);
    editing = null;
    stopFollowing();
    current = null;
    zone = null;
    opening = null;
    if (host) host.style.setProperty('display', 'none', 'important');
  };

  function scheduleClose(): void {
    if (editing) return; // pinned while the fix form is open
    clearTimeout(openTimer);
    opening = null;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(hide, closeDelay);
  }

  const draw = (badgeHost: HTMLElement): boolean => {
    const ctx = contextOf(badgeHost);
    const view =
      ctx &&
      hoverCardView(
        ctx.result,
        canHaveStatus(ctx.result) ? statusOf(ctx.result.match.tconst) : undefined,
        options(),
        ctx.siteTitle,
        canHaveStatus(ctx.result) && listedOf(ctx.result.match.tconst),
      );
    if (!view || !badgeHost.isConnected) return false;
    const h = ensureHost();
    const shadow = h.shadowRoot!;
    shadow.querySelector('.card')?.remove();
    shadow.append(renderCard(doc, view, options().t, editing));
    h.style.setProperty('display', 'block', 'important');
    mount(h, badgeHost);
    return true;
  };

  /**
   * Where the card lives in the DOM. Preferably INSIDE the badge (so inside
   * the tile): the site then still counts the pointer as "on the tile" and
   * keeps its own hover preview open while you use the card. If the tile
   * clips the card or another tile covers it, it moves to `document.body`.
   */
  const mount = (h: HTMLElement, badgeHost: HTMLElement) => {
    // Preferably inside the element the site's own hover preview lives in
    // (Prime: section[card-section]): on top of the site's layers there, and
    // the site keeps its enlarged tile open while the pointer is on the card.
    // Otherwise inside the badge.
    const preview = contextOf(badgeHost)?.mount;
    const inTile = preview?.isConnected ? preview : badgeHost.shadowRoot;
    if (inTile && h.parentNode !== inTile) inTile.append(h);
    position(h, badgeHost);
    if (h.parentNode !== doc.body && !fullyVisible(h, badgeHost)) {
      doc.body.append(h);
      position(h, badgeHost);
    }
  };

  /** Every corner of the card is on top at its spot (not clipped, not covered). */
  const fullyVisible = (h: HTMLElement, badgeHost: HTMLElement): boolean => {
    const r = h.getBoundingClientRect();
    if (!r.width) return true; // no layout (tests)
    const inset = 6;
    const corners: [number, number][] = [
      [r.left + inset, r.top + inset],
      [r.right - inset, r.top + inset],
      [r.left + inset, r.bottom - inset],
      [r.right - inset, r.bottom - inset],
    ];
    return corners.every(([x, y]) => {
      // Inside a shadow root, the hit element is reported as its outermost host.
      const hit = doc.elementFromPoint(x, y);
      return !hit || hit === h || hit === badgeHost;
    });
  };

  const position = (h: HTMLElement, badgeHost: HTMLElement) => {
    const anchor = badgeHost.getBoundingClientRect();
    lastRect = `${anchor.left},${anchor.top},${anchor.width},${anchor.height}`;
    const height = h.getBoundingClientRect().height;
    const maxLeft = win.innerWidth - CARD_WIDTH - MARGIN;
    const left = Math.max(MARGIN, Math.min(anchor.left, maxLeft));
    let top = anchor.bottom + GAP;
    // Not enough room below: open above the badge.
    if (top + height > win.innerHeight - MARGIN) top = anchor.top - GAP - height;
    top = Math.max(MARGIN, top);
    h.style.setProperty('left', `${Math.round(left)}px`, 'important');
    h.style.setProperty('top', `${Math.round(top)}px`, 'important');
    // A transformed ancestor (e.g. a tile that grows on hover) makes `fixed`
    // relative to that ancestor instead of the window: correct by the offset.
    const placed = h.getBoundingClientRect();
    if (!placed.width) return;
    const dx = left - placed.left;
    const dy = top - placed.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      h.style.setProperty('left', `${Math.round(left + dx)}px`, 'important');
      h.style.setProperty('top', `${Math.round(top + dy)}px`, 'important');
    }
  };

  /**
   * While open: follow the badge (the site's hover preview grows and moves
   * the tile) and close when the badge is gone (preview closed, row re-rendered).
   */
  const raf = (cb: () => void): number =>
    win.requestAnimationFrame
      ? win.requestAnimationFrame(cb)
      : (setTimeout(cb, 16) as unknown as number);
  const caf = (id: number) =>
    win.cancelAnimationFrame ? win.cancelAnimationFrame(id) : clearTimeout(id);

  function stopFollowing(): void {
    if (follow !== undefined) caf(follow);
    follow = undefined;
  }

  const startFollowing = () => {
    stopFollowing();
    const tick = () => {
      follow = undefined;
      if (!current || !host) return;
      const r = current.getBoundingClientRect();
      // Gone, or shrunk to nothing (it had a size when the card opened).
      if (!current.isConnected || (!r.width && !r.height && lastRect !== '0,0,0,0')) return hide();
      const key = `${r.left},${r.top},${r.width},${r.height}`;
      if (key !== lastRect) position(host, current);
      follow = raf(tick);
    };
    follow = raf(tick);
  };

  /** Where the pointer may be while the card stays open: the badge's tile. */
  let zone: HTMLElement | null = null;

  const show = (badgeHost: HTMLElement) => {
    opening = null;
    current = badgeHost;
    zone = contextOf(badgeHost)?.tile ?? badgeHost;
    if (draw(badgeHost)) startFollowing();
    else hide();
  };

  const badgeOf = (target: EventTarget | null) =>
    (target as Element | null)?.closest?.(`.${BADGE_HOST_CLASS}`) as HTMLElement | null;

  // Events from inside a badge's shadow root reach the document retargeted to the badge host.
  const onOver = (event: Event) => {
    // Back on the open card's tile (anywhere on it): stay open.
    if (current && zone?.contains(event.target as Node)) clearTimeout(closeTimer);
    const badge = badgeOf(event.target);
    if (!badge || editing) return;
    clearTimeout(closeTimer);
    // Moving between the parts of one badge fires again; don't restart the delay.
    if (badge === current || badge === opening) return;
    clearTimeout(openTimer);
    // Moving from one badge to the next while the card is open: switch at once.
    if (current) show(badge);
    else {
      opening = badge;
      openTimer = setTimeout(() => show(badge), openDelay);
    }
  };
  const onOut = (event: PointerEvent) => {
    const to = event.relatedTarget as Node | null;
    // Not open yet: leaving the badge cancels the open delay.
    if (!current) {
      const badge = badgeOf(event.target);
      if (badge && !badge.contains(to)) scheduleClose();
      return;
    }
    // Open: close only when the pointer leaves the tile (and doesn't go onto the card,
    // which may sit outside the tile when the tile clipped it).
    if (!zone?.contains(event.target as Node)) return;
    if (zone.contains(to) || (host && to && host.contains(to))) return;
    scheduleClose();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') hide();
  };
  const onScroll = () => {
    if (!editing) hide();
  };
  // While editing, a click anywhere else closes the card (and drops the form).
  const onPointerDown = (event: Event) => {
    if (editing && host && !event.composedPath().includes(host)) hide();
  };

  // `capture`: scroll events don't bubble, and Prime's rows scroll sideways inside the page.
  doc.addEventListener('pointerover', onOver);
  doc.addEventListener('pointerout', onOut);
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  doc.addEventListener('pointerdown', onPointerDown, { capture: true });

  // Typing into the fix field: `input` events stop at the card (KEY_EVENTS), so listen there.
  const onInputEvent = (event: Event) => {
    const field = event.composedPath()[0] as HTMLInputElement | undefined;
    if (field?.tagName === 'INPUT') onFixInput(field.value);
  };

  return {
    refresh() {
      if (editing) return; // don't wipe what is being typed
      if (current && !draw(current)) hide();
    },
    stop() {
      hide();
      doc.removeEventListener('pointerover', onOver);
      doc.removeEventListener('pointerout', onOut);
      doc.removeEventListener('keydown', onKey);
      doc.removeEventListener('scroll', onScroll, { capture: true });
      doc.removeEventListener('pointerdown', onPointerDown, { capture: true });
      host?.remove();
      host = null;
    },
  };
}

/** The card's DOM. textContent only, never innerHTML: titles come from external data. */
function renderCard(
  doc: Document,
  view: CardView,
  t: CardOptions['t'],
  editing: EditState | null,
): HTMLElement {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
    const node = doc.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const card = el('div', 'card');
  card.append(el('p', 'heading', view.heading));
  if (view.details.length) card.append(el('p', 'details', view.details.join(' · ')));
  if (view.rating) card.append(el('p', 'rating', view.rating));
  if (view.statuses) {
    const row = el('div', 'statuses');
    for (const s of view.statuses) {
      const button = el('button', '', `${s.icon} ${s.label}`);
      button.type = 'button';
      button.dataset.action = 'status';
      button.dataset.status = s.status;
      button.setAttribute('aria-pressed', String(s.active));
      button.title = s.active ? t('cardStatusClear') : s.label;
      row.append(button);
    }
    card.append(row);
  }
  if (view.watchlist) {
    const row = el('div', 'actions');
    const toggle = el('button', '', `${view.watchlist.active ? '✓' : '+'} ${view.watchlist.label}`);
    toggle.type = 'button';
    toggle.dataset.action = 'watchlist';
    toggle.setAttribute('aria-pressed', String(view.watchlist.active));
    if (view.watchlist.active) toggle.title = t('cardWatchlistRemove');
    row.append(toggle);
    card.append(row);
  }
  const button = (label: string, action: string, cls = '') => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.dataset.action = action;
    return b;
  };

  if (editing) {
    const form = el('div', 'edit');
    const label = el('label', '', t('cardFixPrompt'));
    const input = el('input', '');
    input.type = 'text';
    input.value = editing.value;
    input.placeholder = 'imdb.com/title/tt…';
    input.setAttribute('aria-label', t('cardFixPrompt'));
    input.spellcheck = false;
    input.autocomplete = 'off';
    const result = el('p', 'result');
    const actions = el('div', 'actions');
    const save = button(t('cardFixSave'), 'save', 'primary');
    save.disabled = !editing.preview;
    actions.append(save, button(t('cardFixCancel'), 'cancel'));
    form.append(label, input, result, actions);
    card.append(form);
    if (editing.error || editing.preview) {
      result.className = `result ${editing.error ? 'error' : 'found'}`;
      const p = editing.preview;
      result.textContent =
        editing.error ||
        (p ? t('cardFixFound', [p.year ? `${p.title} (${p.year})` : p.title]) : '');
    }
  } else if (view.fix === 'confirm' || view.fix === 'fixOnly') {
    const actions = el('div', 'actions');
    if (view.fix === 'confirm') actions.append(button(t('cardConfirmGuess'), 'confirm', 'primary'));
    actions.append(button(t('cardFixMatch'), 'fix'), button(t('cardNotOnImdb'), 'not-on-imdb'));
    card.append(actions);
  }

  const footer = el('div', 'footer');
  const link = el('a', 'link', `${view.link.label} ↗`);
  link.dataset.action = 'link';
  link.dataset.href = view.link.href;
  link.setAttribute('role', 'link');
  footer.append(link);
  if (!editing && view.fix === 'wrong') footer.append(button(t('cardWrongTitle'), 'fix', 'quiet'));
  if (!editing && view.fix === 'fixed') {
    const fixed = el('span', 'fixed', `${t('cardFixedByYou')} · `);
    fixed.append(button(t('cardUndoFix'), 'undo', 'quiet'));
    footer.append(fixed);
  }
  card.append(footer);
  return card;
}
