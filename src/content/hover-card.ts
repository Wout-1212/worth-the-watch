import type { StatusChange, TileLookup, WatchStatus } from '@/shared/lookup-types';
import { WATCH_STATUSES } from '@/shared/lookup-types';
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
 * type, runtime, genres, votes), a link to IMDb and the status buttons.
 *
 * There is ONE card per page, on `document.body` with `position: fixed`:
 * tile rows clip their overflow (a card inside the tile would be cut off),
 * and hundreds of hidden cards would be wasted DOM. Hovering is detected by
 * event delegation on the document, so badges need no listeners of their own.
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
  };
}

/** What the card needs to know about the tile under a badge. */
export interface CardContext {
  result: TileLookup;
  siteTitle: string;
  service: ServiceId;
  serviceId?: string;
}

export interface HoverCardOptions {
  doc: Document;
  /** The tile behind a badge host (set by the renderer). */
  contextOf: (badgeHost: HTMLElement) => CardContext | undefined;
  options: () => CardOptions;
  statusOf: (tconst: string) => WatchStatus | undefined;
  setStatus: (change: StatusChange) => Promise<void>;
  openDelay?: number;
  closeDelay?: number;
}

export interface HoverCard {
  /** Redraw the open card (after a status or settings change). */
  refresh(): void;
  stop(): void;
}

const CARD_WIDTH = 280;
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
.statuses { display: flex; gap: 4px; margin: 0 0 8px; }
button {
  flex: 1 1 auto; min-width: 0; padding: 5px 6px; border: 1px solid #3f3f46; border-radius: 6px;
  background: #27272a; color: #e4e4e7; font: 500 12px/1.2 inherit; font-family: inherit;
  cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
button:hover { background: #3f3f46; }
button[aria-pressed="true"] { border-color: #f5c518; background: #3f3a1a; color: #fff; }
.link { color: #f5c518; text-decoration: none; cursor: pointer; }
.link:hover { text-decoration: underline; }
`;

/** Keep clicks in the card from reaching the site (Prime navigates on pointer events). */
const SWALLOWED = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick'];

export function startHoverCard({
  doc,
  contextOf,
  options,
  statusOf,
  setStatus,
  openDelay = 300,
  closeDelay = 200,
}: HoverCardOptions): HoverCard {
  const win = doc.defaultView ?? window;
  let host: HTMLElement | null = null;
  let current: HTMLElement | null = null; // badge host the card belongs to
  let opening: HTMLElement | null = null; // badge host waiting for the open delay
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  let follow: number | undefined; // animation frame while the card is open
  let lastRect = '';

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
    return host;
  };

  function onCardEvent(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (event.type !== 'click' || !current) return;
    const ctx = contextOf(current);
    if (!ctx) return;
    const target = event
      .composedPath()
      .find((n) => n instanceof HTMLElement && n.dataset.action) as HTMLElement | undefined;
    if (!target) return;
    if (target.dataset.action === 'link' && target.dataset.href) {
      win.open(target.dataset.href, '_blank', 'noopener,noreferrer');
    } else if (target.dataset.action === 'status' && canHaveStatus(ctx.result)) {
      const status = target.dataset.status as WatchStatus;
      const tconst = ctx.result.match.tconst;
      setStatus({
        tconst,
        // Clicking the active status again clears it.
        status: statusOf(tconst) === status ? null : status,
        service: ctx.service,
        ...(ctx.serviceId && { serviceId: ctx.serviceId }),
      }).catch((err: unknown) => console.warn('[Worth The Watch] saving the status failed', err));
    }
  }

  const hide = () => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    stopFollowing();
    current = null;
    opening = null;
    if (host) host.style.setProperty('display', 'none', 'important');
  };

  function scheduleClose(): void {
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
      );
    if (!view || !badgeHost.isConnected) return false;
    const h = ensureHost();
    const shadow = h.shadowRoot!;
    shadow.querySelector('.card')?.remove();
    shadow.append(renderCard(doc, view, options().t));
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
    const inTile = badgeHost.shadowRoot;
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

  const show = (badgeHost: HTMLElement) => {
    opening = null;
    current = badgeHost;
    if (draw(badgeHost)) startFollowing();
    else hide();
  };

  const badgeOf = (target: EventTarget | null) =>
    (target as Element | null)?.closest?.(`.${BADGE_HOST_CLASS}`) as HTMLElement | null;

  // Events from inside a badge's shadow root reach the document retargeted to the badge host.
  const onOver = (event: Event) => {
    const badge = badgeOf(event.target);
    if (!badge) return;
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
    const badge = badgeOf(event.target);
    if (!badge || badge.contains(event.relatedTarget as Node | null)) return;
    scheduleClose();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') hide();
  };

  // `capture`: scroll events don't bubble, and Prime's rows scroll sideways inside the page.
  doc.addEventListener('pointerover', onOver);
  doc.addEventListener('pointerout', onOut);
  doc.addEventListener('keydown', onKey);
  doc.addEventListener('scroll', hide, { capture: true, passive: true });

  return {
    refresh() {
      if (current && !draw(current)) hide();
    },
    stop() {
      hide();
      doc.removeEventListener('pointerover', onOver);
      doc.removeEventListener('pointerout', onOut);
      doc.removeEventListener('keydown', onKey);
      doc.removeEventListener('scroll', hide, { capture: true });
      host?.remove();
      host = null;
    },
  };
}

/** The card's DOM. textContent only, never innerHTML: titles come from external data. */
function renderCard(doc: Document, view: CardView, t: CardOptions['t']): HTMLElement {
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
  const link = el('a', 'link', `${view.link.label} ↗`);
  link.dataset.action = 'link';
  link.dataset.href = view.link.href;
  link.setAttribute('role', 'link');
  card.append(link);
  return card;
}
