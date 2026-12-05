import type { ServiceId } from './adapters/types';

/**
 * DEV BUILDS ONLY (`pnpm dev`): records the page for a test fixture. Press
 * Alt+Shift+S on a streaming site: the page as it is now (after scrolling,
 * hovering, opening a title) is saved as a download named
 * `wtw-<service>-<page>.html`. Then run `pnpm fixture:take`: it moves the
 * downloads into tests/fixtures/<service>/raw/ and cleans them
 * (scripts/take-recording.mjs).
 *
 * The raw file holds what the page shows you: your profile name and what
 * you watched. It stays in the git-ignored raw/ folder; only the cleaned
 * copy is committed. Nothing leaves the browser except as that download.
 */

/** "/browse" -> "browse", "/title/80057281" -> "title", "/nl-nl/browse/genre/12" -> "browse-genre". */
export function pageName(pathname: string): string {
  const parts = pathname
    .split('/')
    .filter((p) => p && !/^[a-z]{2}(-[a-z]{2})?$/i.test(p)) // language prefix (nl-nl)
    .filter((p) => !/^(entity-)?[0-9a-f-]{8,}$/i.test(p) && !/^\d+$/.test(p)) // ids
    .slice(0, 2);
  return (parts.join('-') || 'home').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

/** A short message on the page, so you can see the key press worked. */
function showToast(text: string): void {
  const toast = document.createElement('div');
  toast.textContent = text;
  toast.className = 'wtw-record-toast';
  toast.style.cssText =
    'position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:10px 14px;border-radius:8px;' +
    'background:#111;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 2px 12px #0008;';
  document.body.append(toast);
  setTimeout(() => toast.remove(), 4000);
}

export function startDevRecord(service: ServiceId): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (!(event.altKey && event.shiftKey && event.code === 'KeyS')) return;
    // Our own badges aren't part of the site's page: leave them out of the fixture.
    const copy = document.documentElement.cloneNode(true) as HTMLElement;
    for (const el of copy.querySelectorAll('.wtw-badge-host, .wtw-card-host')) el.remove();
    const name = `wtw-${service}-${pageName(location.pathname)}.html`;
    const url = URL.createObjectURL(
      new Blob([`<!doctype html>\n${copy.outerHTML}`], { type: 'text/html' }),
    );
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    link.click();
    // Not at once: freeing the link too early can cancel the download.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    console.info(`[Worth The Watch] recorded ${name}; next: pnpm fixture:take`);
    showToast(`Recorded ${name}. Next: pnpm fixture:take`);
  };
  window.addEventListener('keydown', onKey, { capture: true });
  console.info('[Worth The Watch] dev: Alt+Shift+S saves this page as a fixture recording');
  return () => window.removeEventListener('keydown', onKey, { capture: true });
}
