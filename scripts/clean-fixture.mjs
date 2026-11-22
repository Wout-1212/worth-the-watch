// Turn a raw page snapshot (DevTools → Copy outerHTML) into a fixture that is
// safe to commit: no scripts, no account data, no personalised rows.
//
//   pnpm fixture:clean tests/fixtures/prime/raw/home.html
//   → tests/fixtures/prime/home-page.html
//
// Raw snapshots live in a git-ignored raw/ folder (they contain the profile
// name, Amazon profile ids and what you've watched). The script refuses to
// write its output if any of those are still present.

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { Window } from 'happy-dom';

const [input] = process.argv.slice(2);
if (!input || !/[\\/]raw[\\/]/.test(input)) {
  console.error('Usage: pnpm fixture:clean <path inside a raw/ folder>');
  process.exit(1);
}
const output = join(dirname(dirname(input)), basename(input));

const window = new Window();
const doc = new window.DOMParser().parseFromString(readFileSync(input, 'utf8'), 'text/html');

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

// 4. Remove code, styles and media; strip tracking parameters and tokens.
for (const el of content.querySelectorAll(
  'script, noscript, style, link, iframe, template, video',
)) {
  el.remove();
}
for (const el of [content, ...content.querySelectorAll('*')]) {
  for (const { name, value } of [...el.attributes]) {
    if (name === 'srcset' || name === 'sizes' || name === 'src' || name === 'poster') {
      el.removeAttribute(name);
    } else if (name === 'href') {
      el.setAttribute('href', value.split(/[?#]/)[0]);
    } else if (
      /amzn1\.(actor|account|customer)\.|token|session/i.test(value) ||
      /^data-(?!card-|testid|automation-id)/.test(name)
    ) {
      el.removeAttribute(name);
    }
  }
}

// 5. Prime's page data, reduced to what the adapter reads: /detail/ link + release
//    year, only for tiles still in the cleaned page (so nothing from removed rows).
const keptIds = new Set(
  [...content.querySelectorAll('a[href*="/detail/"]')]
    .map((a) => /\/detail\/([A-Z0-9]{10,})/i.exec(a.getAttribute('href'))?.[1])
    .filter(Boolean),
);
let pageData = '';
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
  pageData = `\n<script id="dv-web-page-hydration-data" type="application/json">${json}</script>`;
  console.log(`page data: ${items.size} release years kept`);
}

// 6. Write, but only if nothing personal is left.
const html = `<!doctype html>
<!-- Cleaned fixture from ${basename(input)} (${new Date().toISOString().slice(0, 10)}) by scripts/clean-fixture.mjs.
     Scripts, navigation, personalised rows and tokens removed; page data reduced to id + year. -->
<html lang="en"><head><meta charset="utf-8"><title>fixture</title></head>
<body>${content.outerHTML}${pageData}</body></html>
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
      const i = html.search(new RegExp(pattern, 'i'));
      console.error(
        `- "${leak}": …${html.slice(Math.max(0, i - 80), i + 80).replace(/\s+/g, ' ')}…`,
      );
    }
  } else {
    console.error('Run again with --explain to see where (prints locally only).');
  }
  process.exit(2);
}

writeFileSync(output, html);
const cards = content.querySelectorAll('[data-testid="card"]').length;
console.log(
  `${output}: ${(html.length / 1024).toFixed(0)} KB, ${cards} tiles, ${personalRows} personal rows handled, ${personal.size} personal strings checked`,
);

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
