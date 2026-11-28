/**
 * DEV BUILDS ONLY (`pnpm dev`): a diagnostic shortcut. Press Alt+Shift+D
 * while hovering something on the streaming site: the chain of elements under
 * the mouse (innermost first) with size, position and clipping is logged as
 * plain text and copied to the clipboard (all presses since the page loaded,
 * so several presses can be pasted at once). DevTools can stay closed while you hover,
 * so the site behaves normally (Prime doesn't enlarge tiles with DevTools
 * docked, the window is too narrow then).
 *
 * Logs no text from the page (no titles, no profile names): only element
 * types, Prime's data-testid labels and layout values.
 */

interface Row {
  tag: string;
  testid: string;
  ours: string;
  x: number;
  y: number;
  w: number;
  h: number;
  position: string;
  overflow: string;
  transform: string;
  z: string;
}

function rowOf(el: Element): Row {
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return {
    tag: el.tagName.toLowerCase(),
    testid: el.getAttribute('data-testid') ?? '',
    ours: [...el.classList].filter((c) => c.startsWith('wtw-')).join(' '),
    x: Math.round(r.left),
    y: Math.round(r.top),
    w: Math.round(r.width),
    h: Math.round(r.height),
    position: s.position,
    overflow: s.overflow,
    transform: s.transform === 'none' ? '' : 'yes',
    z: s.zIndex,
  };
}

/** From an element up to <body>, crossing shadow roots. */
function chainOf(start: Element | null): Row[] {
  const rows: Row[] = [];
  let el: Element | null = start;
  while (el && el.tagName !== 'BODY' && el.tagName !== 'HTML') {
    rows.push(rowOf(el));
    const root = el.getRootNode();
    el = el.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return rows;
}

/** One readable line per element, for pasting into a chat or an issue. */
function textOf(rows: Row[]): string {
  return rows
    .map(
      (r, i) =>
        `${i}. ${r.tag}${r.testid ? `[${r.testid}]` : ''}${r.ours ? ` (${r.ours})` : ''}` +
        ` @${r.x},${r.y} ${r.w}×${r.h} pos:${r.position} overflow:${r.overflow}` +
        `${r.transform ? ' transform' : ''}${r.z !== 'auto' ? ` z:${r.z}` : ''}`,
    )
    .join('\n');
}

/** Every press adds to this report; it's copied to the clipboard each time. */
let report: string[] = [];

export function startDevInspect(): () => void {
  let last: Element | null = null;
  const onOver = (event: Event) => {
    const target = event.composedPath()[0];
    if (target instanceof Element) last = target;
  };
  const onKey = (event: KeyboardEvent) => {
    if (!(event.altKey && event.shiftKey && event.code === 'KeyD')) return;
    const under = chainOf(last);
    const parts = [
      `Press ${report.length / 2 + 1} — under the mouse (innermost first):\n${textOf(under)}`,
    ];
    const cardOnPage = document.querySelector('body > .wtw-card-host');
    const cardInTile = [...document.querySelectorAll('.wtw-badge-host')]
      .map((b) => b.shadowRoot?.querySelector('.wtw-card-host'))
      .find(Boolean);
    const card = cardOnPage ?? cardInTile;
    parts.push(
      card
        ? `Our card is ${cardOnPage ? 'ON THE PAGE' : 'INSIDE A TILE'}:\n${textOf(chainOf(card))}`
        : 'Our card is not open.',
    );
    report.push(...parts);
    const text = report.join('\n\n');
    console.info(`[Worth The Watch] inspect (copied to the clipboard):\n${text}`);
    // The key press counts as a user action, so the page may write to the clipboard.
    navigator.clipboard?.writeText(text).catch(() => {
      console.info('[Worth The Watch] inspect: copying failed; copy the text above by hand');
    });
  };
  // Capture on window: runs before any of the site's own handlers can stop the event.
  window.addEventListener('pointerover', onOver, { capture: true, passive: true });
  window.addEventListener('mouseover', onOver, { capture: true, passive: true });
  window.addEventListener('keydown', onKey, { capture: true });
  report = [];
  console.info('[Worth The Watch] dev: Alt+Shift+D logs the elements under the mouse');
  return () => {
    window.removeEventListener('pointerover', onOver, { capture: true });
    window.removeEventListener('mouseover', onOver, { capture: true });
    window.removeEventListener('keydown', onKey, { capture: true });
  };
}
