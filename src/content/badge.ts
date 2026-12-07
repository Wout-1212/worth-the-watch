import type { MatchedTitle, TileLookup, WatchStatus } from '@/shared/lookup-types';
import { offWatchlist } from '@/shared/watchlist-rule';
import type { BadgePosition } from './adapters/types';
import { BADGE_HOST_CLASS, DIM_CLASS, OWN_CLASSES } from './own-nodes';

/**
 * The rating badge on a tile. Plain DOM (a tile row can hold hundreds of
 * tiles; a Vue app per tile would be too heavy) inside a shadow root, so the
 * streaming site's CSS can't restyle it and ours can't leak into the site.
 */

export type BadgeVariant = 'rated' | 'lowVotes' | 'uncertain' | 'hidden';

export interface BadgeView {
  variant: BadgeVariant;
  /** "8.7" or "IMDb ?". */
  label: string;
  /** "2.3M" (empty for uncertain). */
  votes: string;
  tooltip: string;
  /** Opened on click: the IMDb page, or an IMDb search when uncertain. */
  href: string | null;
  /** The viewer's status, shown as an icon (only on confident matches, in tracking mode). */
  status: WatchStatus | null;
  /** On the watchlist and still to watch: shown as a bookmark. */
  listed: boolean;
  /** Dim the artwork (Watched / Not interested, when the setting is on). */
  dim: boolean;
}

export type StatusMessage = 'statusWatching' | 'statusWatched' | 'statusNotInterested';

export const STATUS_MESSAGE: Record<WatchStatus, StatusMessage> = {
  watching: 'statusWatching',
  watched: 'statusWatched',
  not_interested: 'statusNotInterested',
};

export const STATUS_ICON: Record<WatchStatus, string> = {
  watching: '▶',
  watched: '✓',
  not_interested: '✕',
};

export type BadgeMessage =
  | 'badgeUncertain'
  | 'badgeTooltipRated'
  | 'badgeTooltipLowVotes'
  | 'badgeTooltipUncertain'
  | 'badgeTooltipNoReliableMatch'
  | 'badgeOnWatchlist'
  | StatusMessage;

/**
 * Below this, the best guess is noise ("Mission: Impossible - Dead Reckoning"
 * -> "Mission (2001)", 52 votes, seen live) and isn't shown in the tooltip.
 */
export const WEAK_GUESS = 0.3;

export interface BadgeOptions {
  /** Ratings with fewer votes are shown greyed out (setting). */
  minVotes: number;
  /** For number formatting (UI_LOCALE in src/shared/locale.ts). */
  locale: string;
  /** "Ratings + tracking" mode: show statuses. Off = ratings only. */
  tracking: boolean;
  /** Dim Watched / Not interested tiles (setting). */
  dimWatched: boolean;
  /** Translator, injected so the view logic is testable without browser.i18n. */
  t: (key: BadgeMessage, substitutions?: string[]) => string;
}

const IMDB = 'https://www.imdb.com';

const HIDDEN: BadgeView = {
  variant: 'hidden',
  label: '',
  votes: '',
  tooltip: '',
  href: null,
  status: null,
  listed: false,
  dim: false,
};

/** True when a status may be shown or set for this result: only a confident match has a title to attach it to. */
export function canHaveStatus(
  result: TileLookup,
): result is Extract<TileLookup, { match: MatchedTitle }> & { state: 'rated' } {
  return result.state === 'rated';
}

/**
 * @param siteTitle The title as the streaming site shows it: an uncertain
 *   badge searches IMDb for that, not for our (possibly wrong) guess.
 * @param status The viewer's status for the matched title, if any.
 * @param onList Whether the matched title is on the viewer's watchlist.
 */
export function badgeView(
  result: TileLookup,
  { minVotes, locale, tracking, dimWatched, t }: BadgeOptions,
  siteTitle?: string,
  status?: WatchStatus,
  onList = false,
): BadgeView {
  if (result.state !== 'rated' && result.state !== 'uncertain') return HIDDEN;
  const m = result.match;
  const rating = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(m.rating);
  const votesShort = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(m.votes);
  const votesFull = new Intl.NumberFormat(locale).format(m.votes);
  const year = m.year ? String(m.year) : '?';

  if (result.state === 'uncertain') {
    const search = siteTitle || m.title;
    return {
      variant: 'uncertain',
      label: t('badgeUncertain'),
      votes: '',
      tooltip:
        result.confidence < WEAK_GUESS
          ? t('badgeTooltipNoReliableMatch')
          : t('badgeTooltipUncertain', [m.title, year, rating]),
      href: `${IMDB}/find/?q=${encodeURIComponent(search)}&s=tt`,
      status: null,
      listed: false,
      dim: false,
    };
  }
  const low = m.votes < minVotes;
  const shown = tracking && status ? status : null;
  const listed = tracking && onList && !offWatchlist(shown, m.kind, m.endYear);
  const tooltip = t(low ? 'badgeTooltipLowVotes' : 'badgeTooltipRated', [
    m.title,
    year,
    rating,
    votesFull,
  ]);
  return {
    variant: low ? 'lowVotes' : 'rated',
    label: rating,
    votes: votesShort,
    tooltip: [
      ...(shown ? [t(STATUS_MESSAGE[shown])] : []),
      ...(listed ? [t('badgeOnWatchlist')] : []),
      tooltip,
    ].join(' · '),
    href: `${IMDB}/title/${m.tconst}/`,
    status: shown,
    listed,
    // A watched series that is still running isn't finished with: not dimmed.
    dim: dimWatched && offWatchlist(shown, m.kind, m.endYear),
  };
}

const CSS = `
:host { all: initial; }
.badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 3px 6px; border-radius: 4px;
  font: 600 12px/1.1 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #fff; background: rgba(0, 0, 0, 0.78);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  cursor: pointer; white-space: nowrap; user-select: none;
  transition: transform 150ms ease-out, box-shadow 150ms ease-out, background-color 150ms ease-out;
}
/* Hover says "this is a link": lift, IMDb-yellow ring, and an arrow slides in. */
.badge:hover {
  background: rgba(0, 0, 0, 0.92);
  transform: translateY(-1px) scale(1.06);
  box-shadow: 0 0 0 1.5px #f5c518, 0 3px 8px rgba(0, 0, 0, 0.6);
}
.open {
  display: inline-block; overflow: hidden;
  max-width: 0; margin-left: -4px; opacity: 0;
  color: #f5c518;
  transition: max-width 150ms ease-out, margin-left 150ms ease-out, opacity 150ms ease-out;
}
.badge:hover .open { max-width: 1em; margin-left: 0; opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .badge, .open { transition: none; }
  .badge:hover { transform: none; }
}
.status { font-weight: 700; }
.status:empty { display: none; }
.status.watched { color: #4ade80; }
.status.watching { color: #60a5fa; }
.status.not_interested { color: #a1a1aa; }
.listed { width: 7px; height: 10px; background: #f5c518; clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 70%, 0 100%); }
.listed[hidden] { display: none; }
.star { color: #f5c518; }
.votes { color: #d4d4d8; font-weight: 500; }
.lowVotes { color: #a1a1aa; }
.lowVotes .star { color: #a1a1aa; }
.uncertain { color: #e4e4e7; background: rgba(63, 63, 70, 0.88); }
.uncertain .star, .uncertain .votes { display: none; }
`;

/** Where the host sits on the artwork; inline + !important so site CSS can't move it. */
const HOST_STYLE: Record<string, string> = {
  position: 'absolute',
  'z-index': '10',
  'pointer-events': 'auto',
};

const INSET = '6px';

/** Put the host in one corner of the artwork (and clear the other sides). */
function applyPosition(host: HTMLElement, position: BadgePosition): void {
  const [vertical, horizontal] = position.split('-') as ['top' | 'bottom', 'left' | 'right'];
  for (const side of ['top', 'bottom', 'left', 'right'] as const) {
    if (side === vertical || side === horizontal) host.style.setProperty(side, INSET, 'important');
    else host.style.removeProperty(side);
  }
}

/** Clicks on the badge must not also open the tile (Prime navigates on pointer events). */
const SWALLOWED = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick'];

function createHost(doc: Document): HTMLElement {
  const host = doc.createElement('div');
  host.className = BADGE_HOST_CLASS;
  for (const [prop, value] of Object.entries(HOST_STYLE)) {
    host.style.setProperty(prop, value, 'important');
  }

  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = CSS;
  const badge = doc.createElement('span');
  badge.setAttribute('role', 'link');
  badge.tabIndex = -1;
  const status = doc.createElement('span');
  status.className = 'status';
  status.setAttribute('aria-hidden', 'true'); // the aria-label names the status
  const listed = doc.createElement('span');
  listed.className = 'listed';
  listed.setAttribute('aria-hidden', 'true');
  const star = doc.createElement('span');
  star.className = 'star';
  star.textContent = '★';
  const label = doc.createElement('span');
  label.className = 'label';
  const votes = doc.createElement('span');
  votes.className = 'votes';
  // Hidden until hover (CSS); decorative, the aria-label already describes the link.
  const open = doc.createElement('span');
  open.className = 'open';
  open.setAttribute('aria-hidden', 'true');
  open.textContent = '↗';
  badge.append(status, listed, star, label, votes, open);
  shadow.append(style, badge);

  for (const type of SWALLOWED) {
    host.addEventListener(type, (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (type === 'click' && host.dataset.href) {
        window.open(host.dataset.href, '_blank', 'noopener,noreferrer');
      }
    });
  }
  return host;
}

/**
 * Darkens the artwork of a Watched / Not interested tile. Our own element
 * (not a style on the site's), so it doesn't depend on the site's CSS and
 * disappears cleanly. `pointer-events: none`: the tile stays clickable.
 */
const DIM_STYLE: Record<string, string> = {
  position: 'absolute',
  inset: '0',
  'z-index': '9', // under the badge host
  background: 'rgba(0, 0, 0, 0.55)',
  'pointer-events': 'none',
  'border-radius': 'inherit',
};

const childWith = (anchor: HTMLElement, cls: string) =>
  [...anchor.children].find((c) => c.classList.contains(cls)) as HTMLElement | undefined;

function renderDim(anchor: HTMLElement, dim: boolean): void {
  const existing = childWith(anchor, DIM_CLASS);
  if (!dim) {
    existing?.remove();
    return;
  }
  if (existing) return;
  const el = anchor.ownerDocument.createElement('div');
  el.className = DIM_CLASS;
  el.setAttribute('aria-hidden', 'true');
  for (const [prop, value] of Object.entries(DIM_STYLE)) {
    el.style.setProperty(prop, value, 'important');
  }
  anchor.append(el);
}

/**
 * Create, update or remove the badge on `anchor`. One badge per anchor.
 * Returns the badge host (the hover card finds its tile through it), or null when hidden.
 */
export function renderBadge(
  anchor: HTMLElement,
  view: BadgeView,
  position: BadgePosition = 'top-right',
): HTMLElement | null {
  let host = childWith(anchor, BADGE_HOST_CLASS);
  renderDim(anchor, view.dim);
  if (view.variant === 'hidden') {
    host?.remove();
    return null;
  }
  if (!host) {
    host = createHost(anchor.ownerDocument);
    // The host is positioned relative to the artwork; most sites already
    // position it, otherwise make it the containing block.
    const win = anchor.ownerDocument.defaultView;
    const current = win?.getComputedStyle(anchor).position;
    if (win && (!current || current === 'static')) {
      anchor.style.position = 'relative';
    }
    anchor.append(host);
  }
  applyPosition(host, position);

  const badge = host.shadowRoot!.querySelector<HTMLElement>('[role="link"]')!;
  badge.className = `badge ${view.variant}`;
  const status = badge.querySelector('.status')!;
  status.className = `status ${view.status ?? ''}`.trim();
  status.textContent = view.status ? STATUS_ICON[view.status] : '';
  badge.querySelector<HTMLElement>('.listed')!.hidden = !view.listed;
  badge.querySelector('.label')!.textContent = view.label;
  badge.querySelector('.votes')!.textContent = view.votes ? `· ${view.votes}` : '';
  // No `title`: the browser's tooltip would cover the hover card, which shows the same.
  badge.setAttribute('aria-label', view.tooltip);
  if (view.href) host.dataset.href = view.href;
  else delete host.dataset.href;
  return host;
}

/** Remove every badge and dim overlay (e.g. when the extension reloads and this script is invalidated). */
export function removeAllBadges(doc: Document): void {
  for (const el of doc.querySelectorAll(OWN_CLASSES.map((c) => `.${c}`).join(','))) el.remove();
}
