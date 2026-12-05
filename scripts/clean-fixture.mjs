// Turn a raw page snapshot into a fixture that is safe to commit: no scripts,
// no account data, no personalised rows.
//
//   pnpm fixture:clean tests/fixtures/prime/raw/home.html
//   → tests/fixtures/prime/home.html
//   pnpm fixture:clean "tests/fixtures/disney/raw/disney-nl-nl-browse (1).html" search-page
//   → tests/fixtures/disney/search-page.html   (optional second argument: output name)
//
// The service comes from the folder (prime/ or disney/). Raw snapshots live in
// a git-ignored raw/ folder (they contain the profile name and what you've
// watched). The script refuses to write its output if any of that is still
// present.

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { Window } from 'happy-dom';

const [input, outName] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!input || !/[\\/]raw[\\/]/.test(input)) {
  console.error('Usage: pnpm fixture:clean <path inside a raw/ folder> [output name]');
  process.exit(1);
}
const service = /[\\/]disney[\\/]/.test(input)
  ? 'disney'
  : /[\\/]netflix[\\/]/.test(input)
    ? 'netflix'
    : 'prime';
const output = join(
  dirname(dirname(input)),
  outName ? `${outName.replace(/\.html$/, '')}.html` : basename(input),
);

const window = new Window();
const doc = new window.DOMParser().parseFromString(readFileSync(input, 'utf8'), 'text/html');

const result = { disney: cleanDisney, netflix: cleanNetflix, prime: cleanPrime }[service](doc);
const { content, personal, extra = '', note, summary } = result;

// Shared: remove code, styles and media; strip tracking parameters and tokens.
for (const el of content.querySelectorAll(
  'script, noscript, style, link, iframe, template, video',
)) {
  el.remove();
}
const KEEP_DATA = {
  disney: /^data-(testid|item-id)$/,
  netflix: /^data-(uia|testid)$/,
  prime: /^data-(card-|testid|automation-id)/,
}[service];
for (const el of [content, ...content.querySelectorAll('*')]) {
  for (const { name, value } of [...el.attributes]) {
    if (name === 'srcset' || name === 'sizes' || name === 'src' || name === 'poster') {
      el.removeAttribute(name);
    } else if (name === 'href') {
      // Netflix tiles can carry the title id only as ?jbv=<id>: keep that one parameter.
      const jbv = service === 'netflix' ? /[?&]jbv=(\d+)/.exec(value)?.[1] : undefined;
      el.setAttribute('href', value.split(/[?#]/)[0] + (jbv ? `?jbv=${jbv}` : ''));
    } else if (
      /amzn1\.(actor|account|customer)\.|token|session/i.test(value) ||
      (name.startsWith('data-') && !KEEP_DATA.test(name))
    ) {
      el.removeAttribute(name);
    }
  }
}

// Write, but only if nothing personal is left.
const html = `<!doctype html>
<!-- Cleaned fixture from ${basename(input)} (${new Date().toISOString().slice(0, 10)}) by scripts/clean-fixture.mjs.
     ${note} -->
<html lang="en"><head><meta charset="utf-8"><title>fixture</title></head>
<body>${content.outerHTML}${extra}</body></html>
`;

const leaks = [...personal].filter((p) => new RegExp(`\\b${escapeRegExp(p)}\\b`, 'i').test(html));
// Account/profile ids (amzn1.actor.person…). Catalogue ids (amzn1.dv.icid…) are fine.
if (/amzn1\.(actor|account|customer)\./.test(html)) leaks.push('amzn1 account id');
if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(html)) leaks.push('e-mail address');
if (leaks.length) {
  console.error(`Not written: personal data still present (${leaks.length} item(s)).`);
  if (process.argv.includes('--explain')) {
    // Local only: shows where each match is, to tell a real leak from a false positive.
    for (const leak of leaks) {
      const pattern =
        leak === 'amzn1 account id' ? 'amzn1\\.(actor|account|customer)\\.' : escapeRegExp(leak);
      const found = new RegExp(pattern, 'i').exec(html);
      const i = found?.index ?? 0;
      // The match itself is masked (--show-names prints it): the markup around it says
      // where it is, and a name doesn't need to end up in a chat or a log.
      const shown = process.argv.includes('--show-names') ? leak : `${leak.length} chars`;
      const before = html.slice(Math.max(0, i - 120), i);
      const after = html.slice(i + (found?.[0].length ?? 0), i + 120);
      console.error(`- …${before}«${shown}»${after}…`.replace(/\s+/g, ' '));
    }
  } else {
    console.error('Run again with --explain to see where (prints locally only).');
  }
  process.exit(2);
}

writeFileSync(output, html);
console.log(
  `${output}: ${(html.length / 1024).toFixed(0)} KB, ${summary()}, ${personal.size} personal strings checked`,
);

// ---------------------------------------------------------------- Prime Video

function cleanPrime(doc) {
  // 1. Remember personal strings before removing them: they become the check list.
  const personal = new Set();
  for (const el of doc.querySelectorAll('[data-testid^="active-profile-"]')) {
    personal.add(el.getAttribute('data-testid').slice('active-profile-'.length));
  }
  for (const el of doc.querySelectorAll('[data-testid*="profile"]')) {
    const name = el.textContent.trim();
    if (name && name.length <= 40) personal.add(name);
  }
  for (const generic of ['Manage profiles', 'Create profile', 'Kids', 'Add new'])
    personal.delete(generic);

  // 2. Keep only the main content (drops navigation, account menu, footer).
  const content =
    doc.querySelector('[data-testid="landingpage"]') ?? doc.querySelector('main') ?? doc.body;

  // 3. Personalised rows: remove, except one anonymised "Continue watching" tile
  //    (its progress bar is needed for the automatic "Watching" status).
  const PERSONAL_ROW =
    /because you watched|start watching|we think you.ll like|my watchlist|recommended for you|omdat je|aanbevolen/i;
  const CONTINUE_ROW = /continue watching|verder kijken/i;
  let personalRows = 0;
  for (const title of content.querySelectorAll('[data-testid="carousel-title"]')) {
    let row = title;
    while (row && row !== content && !row.querySelector('[data-testid="card"]'))
      row = row.parentElement;
    if (!row || row === content) continue;
    const label = title.textContent.trim();
    if (CONTINUE_ROW.test(label)) {
      const cards = [...row.querySelectorAll('[data-testid="card"]')];
      cards.slice(1).forEach((card) => (card.closest('li') ?? card).remove());
      if (cards[0]) anonymiseCard(cards[0]);
      personalRows++;
    } else if (PERSONAL_ROW.test(label)) {
      row.remove();
      personalRows++;
    }
  }

  function anonymiseCard(card) {
    const placeholder = 'Example Show';
    card.setAttribute('data-card-title', `${placeholder} - Season 1`);
    for (const el of [card, ...card.querySelectorAll('*')]) {
      for (const attr of ['aria-label', 'alt', 'title']) {
        if (el.hasAttribute(attr) && el.getAttribute(attr)) el.setAttribute(attr, placeholder);
      }
      if (el.hasAttribute('href')) el.setAttribute('href', '/detail/0EXAMPLE0000000000000000001/');
      for (const node of el.childNodes) {
        if (node.nodeType === 3 && node.textContent.trim()) node.textContent = placeholder;
      }
    }
  }

  // 3b. Viewing progress on detail pages (which episodes / how much of a film
  //     you watched): personal. Tests add synthetic progress themselves. The one
  //     anonymised Continue-watching card above keeps its bar.
  let progressRemoved = 0;
  for (const el of content.querySelectorAll(
    '[data-testid="progress-bar"], [data-testid="dv-progress-resume-text"], [data-automation-id="dv-progress-resume-text"]',
  )) {
    if (el.closest('[data-testid="card"]')) continue;
    el.remove();
    progressRemoved++;
  }
  if (progressRemoved) console.log(`detail page: ${progressRemoved} progress elements removed`);

  // 4. Prime's page data, reduced to what the adapter reads: /detail/ link + release
  //    year, only for tiles still in the cleaned page (so nothing from removed rows).
  const keptIds = new Set(
    [...content.querySelectorAll('a[href*="/detail/"]')]
      .map((a) => /\/detail\/([A-Z0-9]{10,})/i.exec(a.getAttribute('href'))?.[1])
      .filter(Boolean),
  );
  let extra = '';
  const hydration = doc.querySelector('#dv-web-page-hydration-data');
  if (hydration) {
    const items = new Map();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const id = /\/detail\/([A-Z0-9]{10,})/i.exec(node.link?.url ?? '')?.[1];
      if (id && node.releaseYear && keptIds.has(id)) {
        items.set(id, { link: { url: `/detail/${id}` }, releaseYear: String(node.releaseYear) });
      }
      Object.values(node).forEach(walk);
    };
    try {
      walk(JSON.parse(hydration.textContent));
    } catch {
      console.warn('Page data not parseable; fixture written without it.');
    }
    const json = JSON.stringify({ items: [...items.values()] });
    extra = `\n<script id="dv-web-page-hydration-data" type="application/json">${json}</script>`;
    console.log(`page data: ${items.size} release years kept`);
  }

  return {
    content,
    personal,
    extra,
    note: 'Scripts, navigation, personalised rows and tokens removed; page data reduced to id + year.',
    summary: () =>
      `${content.querySelectorAll('[data-testid="card"]').length} tiles, ${personalRows} personal rows handled`,
  };
}

// ---------------------------------------------------------------- Disney+

function cleanDisney(doc) {
  // 1. Personal strings: the active profile's name (header button), its label,
  //    and the names in the profile list.
  const personal = new Set();
  const active = doc.querySelector('[data-testid="dropdown-active-profile"]');
  const activeName = active?.querySelector('p')?.textContent.trim();
  if (activeName) personal.add(activeName);
  for (const el of doc.querySelectorAll(
    '[data-testid="account-dropdown"] p, [data-testid="account-dropdown-list"] p',
  )) {
    const name = el.textContent.trim();
    if (name && name.length <= 30) personal.add(name);
  }

  // 2. Keep only <main> (drops the header with the account menu).
  const content = doc.querySelector('main') ?? doc.body;
  for (const el of content.querySelectorAll(
    '[data-testid^="account-dropdown"], [data-testid="dropdown-active-profile"]',
  )) {
    el.remove();
  }

  // 3. Personalised rows (their title is an <h4> next to the row): continue
  //    watching, recommendations, "because you watched", watchlist.
  const PERSONAL_ROW =
    /verder kijken|continue watching|voor jou|for you|omdat je|because you|mijn lijst|my list|watchlist/i;
  let personalRows = 0;
  for (const section of [...content.querySelectorAll('[data-testid="set-section"]')]) {
    const row = section.parentElement;
    const heading =
      row &&
      [...row.children].find((c) => c.matches?.('h1,h2,h3,h4') || c.querySelector?.(':scope > h4'));
    const title = heading?.textContent.trim() ?? '';
    const continueWatching = !!section.querySelector('[data-testid="cw-set-item-wrapper"]');
    if (continueWatching || PERSONAL_ROW.test(title)) {
      (heading ? row : section).remove();
      personalRows++;
    }
  }
  // Any Continue-watching card left elsewhere.
  for (const el of content.querySelectorAll('[data-testid="cw-set-item-wrapper"]')) {
    (el.closest('[data-testid="set-shelf-item"]') ?? el).remove();
  }

  // 4. Viewing progress (series page: which episodes were watched).
  for (const el of content.querySelectorAll('progress')) el.remove();
  for (const el of content.querySelectorAll('[aria-label]')) {
    el.setAttribute(
      'aria-label',
      el
        .getAttribute('aria-label')
        .replace(/\s*\d+\s*(procent|percent|%)\s*(voltooid|complete|watched)\.?/gi, '')
        .replace(/\s*(Nog|Remaining:?)\s[^.]*$/i, ''),
    );
  }
  for (const el of content.querySelectorAll('*')) {
    for (const node of el.childNodes) {
      if (
        node.nodeType === 3 &&
        /\d+\s*(procent|percent)\s*(voltooid|complete)/i.test(node.textContent)
      ) {
        node.textContent = '';
      }
    }
  }

  return {
    content,
    personal,
    note: 'Scripts, header/account menu, personalised rows (continue watching, recommendations), viewing progress and tokens removed.',
    summary: () =>
      `${content.querySelectorAll('a[data-testid="set-item"]').length} title cards, ${personalRows} personal rows removed`,
  };
}

// ---------------------------------------------------------------- Netflix
// Written before a real Netflix page was saved: the selectors are guesses
// (docs/ADAPTERS.md, "Netflix"). The leak check below is what keeps it safe:
// if a guess misses a profile name, nothing is written. Check the first real
// result by eye (and with --explain), then correct the guesses.

function cleanNetflix(doc) {
  // 1. Personal strings: profile names (account menu, avatar alt texts, profile picker).
  const personal = new Set();
  const addName = (text) => {
    const name = text?.trim();
    if (name && name.length <= 30) personal.add(name);
  };
  for (const el of doc.querySelectorAll('[data-uia*="switch-profile"], [class*="profile-name"]')) {
    addName(el.textContent);
  }
  for (const img of doc.querySelectorAll(
    '[data-uia*="profile-menu"] img[alt], [class*="profile"] img[alt]',
  )) {
    addName(img.getAttribute('alt'));
  }

  // 2. Keep the main view; drop the header with the account menu and the nav.
  //    Netflix's hover preview and title lightbox are dialogs outside the main
  //    view: they are kept too. With --dialogs-only they are ALL that is kept
  //    (a small fixture for them, without a second copy of the rows).
  const DIALOG = '[role="dialog"][data-uia^="modal-motion-container-"]';
  const dialogsOnly = process.argv.includes('--dialogs-only');
  const content = dialogsOnly
    ? doc.createElement('div')
    : (doc.querySelector('.mainView, [data-uia="main-view"], main') ?? doc.body);
  for (const dialog of doc.querySelectorAll(DIALOG)) {
    if (!content.contains(dialog)) content.append(dialog.cloneNode(true));
  }
  for (const el of content.querySelectorAll(
    'header, nav, [role="navigation"], .pinning-header, [data-uia*="header"], [class*="account-menu"], [class*="profile"], [data-uia*="profile"]',
  )) {
    el.remove();
  }

  // 3. Personalised rows. Netflix puts your profile name in some row titles
  //    ("Continue Watching for …") and fills others from your history.
  const PERSONAL_ROW =
    /continue watching|keep watching|top picks|because you|my list|recently watched|watch it again|episodes you haven|we think you|we denken dat je|opnieuw bekijken|mijn lijst|verder kijken|doorkijken|afleveringen die je|omdat je|picks voor|speciaal voor|voor jou|for you|opnieuw kijken|recent bekeken|je hebt gekeken/i;
  let personalRows = 0;
  for (const title of [
    ...content.querySelectorAll(
      '[class*="rowTitle"], [data-uia*="row-title"], [data-uia*="rowTitle"], h2',
    ),
  ]) {
    if (!PERSONAL_ROW.test(title.textContent)) continue;
    const row = title.closest('.lolomoRow, [data-list-context], section, [class*="lolomoRow"]');
    if (row) {
      row.remove();
      personalRows++;
    }
  }
  for (const el of content.querySelectorAll('[class*="continue"], [data-uia*="continue"]')) {
    el.remove();
  }

  // 4. Viewing progress (tiles, and the dialogs': how far you are in a film or episode).
  for (const el of content.querySelectorAll(
    '[class*="progress"], [data-uia*="progress"], progress',
  )) {
    el.remove();
  }

  return {
    content,
    personal,
    note: 'Scripts, header/account menu, personalised rows (continue watching, top picks, my list), viewing progress and tokens removed.',
    summary: () =>
      `${content.querySelectorAll('a[href*="/watch/"], a[href*="jbv="]').length} title links, ${personalRows} personal rows removed`,
  };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
