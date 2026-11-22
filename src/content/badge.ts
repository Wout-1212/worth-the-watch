import type { TileLookup } from '@/shared/lookup-types';
import type { BadgePosition } from './adapters/types';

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
}

export type BadgeMessage =
  | 'badgeUncertain'
  | 'badgeTooltipRated'
  | 'badgeTooltipLowVotes'
  | 'badgeTooltipUncertain'
  | 'badgeTooltipNoReliableMatch';

/**
 * Below this, the best guess is noise ("Mission: Impossible - Dead Reckoning"
 * -> "Mission (2001)", 52 votes, seen live) and isn't shown in the tooltip.
 */
const WEAK_GUESS = 0.3;

export interface BadgeOptions {
  /** Ratings with fewer votes are shown greyed out (setting). */
  minVotes: number;
  /** For number formatting ("8,7" / "2,3 mln." in Dutch). */
  locale: string;
  /** Translator, injected so the view logic is testable without browser.i18n. */
  t: (key: BadgeMessage, substitutions?: string[]) => string;
}

const IMDB = 'https://www.imdb.com';

/**
 * @param siteTitle The title as the streaming site shows it: an uncertain
 *   badge searches IMDb for that, not for our (possibly wrong) guess.
 */
export function badgeView(
  result: TileLookup,
  { minVotes, locale, t }: BadgeOptions,
  siteTitle?: string,
): BadgeView {
  if (result.state !== 'rated' && result.state !== 'uncertain') {
    return { variant: 'hidden', label: '', votes: '', tooltip: '', href: null };
  }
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
    };
  }
  const low = m.votes < minVotes;
  return {
    variant: low ? 'lowVotes' : 'rated',
    label: rating,
    votes: votesShort,
    tooltip: t(low ? 'badgeTooltipLowVotes' : 'badgeTooltipRated', [
      m.title,
      year,
      rating,
      votesFull,
    ]),
    href: `${IMDB}/title/${m.tconst}/`,
  };
}

const HOST_CLASS = 'wtw-badge-host';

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
  host.className = HOST_CLASS;
  for (const [prop, value] of Object.entries(HOST_STYLE)) {
    host.style.setProperty(prop, value, 'important');
  }

  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = CSS;
  const badge = doc.createElement('span');
  badge.setAttribute('role', 'link');
  badge.tabIndex = -1;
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
  badge.append(star, label, votes, open);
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

/** Create, update or remove the badge on `anchor`. One badge per anchor. */
export function renderBadge(
  anchor: HTMLElement,
  view: BadgeView,
  position: BadgePosition = 'top-right',
): void {
  let host = [...anchor.children].find((c) => c.classList.contains(HOST_CLASS)) as
    HTMLElement | undefined;
  if (view.variant === 'hidden') {
    host?.remove();
    return;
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
  badge.querySelector('.label')!.textContent = view.label;
  badge.querySelector('.votes')!.textContent = view.votes ? `· ${view.votes}` : '';
  badge.setAttribute('aria-label', view.tooltip);
  host.title = view.tooltip;
  if (view.href) host.dataset.href = view.href;
  else delete host.dataset.href;
}

/** Remove every badge (e.g. when the extension reloads and this script is invalidated). */
export function removeAllBadges(doc: Document): void {
  for (const host of doc.querySelectorAll(`.${HOST_CLASS}`)) host.remove();
}
