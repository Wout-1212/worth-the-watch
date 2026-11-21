# Worth The Watch — Project Brief

> **Name:** Worth The Watch · **Repo:** `worth-the-watch`
> **Status:** Research done, setup phase
> **Last updated:** 2026-11-21 (v0.2 — incorporates external review feedback)

A free, privacy-first browser extension that shows **IMDb ratings (with vote counts)** and **whether you've already watched a title** directly on the browse tiles of **Netflix, Prime Video and Disney+**.

The product stays focused on three questions:

1. **Is this worth watching?**
2. **Have I already watched it?**
3. **What should I watch next?** *(later versions)*

If Worth The Watch answers the first two quickly and reliably, it already delivers value.

---

## 1. The problem

When choosing what to watch, I constantly switch between a streaming service and IMDb to check whether something is worth watching. On top of that, it's hard to remember what I've already watched — especially across multiple services.

What I want, while browsing a catalog:

- See the IMDb rating + number of votes on every tile.
- See at a glance which titles I've already watched (dimmed / ✓ badge).
- Works on Netflix, Prime Video and Disney+, in Opera GX (Chromium).

---

## 2. Market research summary

Research done in November 2026 (own searches + Perplexity).

### Ratings-only extensions (many)

| Extension | Services | Notes |
|---|---|---|
| Trim | Netflix, Prime, Disney+ | Biggest (~50k installs), rating 3.3. Reviews raise privacy concerns (analytics, broad permissions). No watched tracking. |
| Film ratings for Netflix [QVI] | Netflix, Prime, Disney+, more | ~7k users. Declares collection of PII, auth info, user activity. |
| ReelScore | Netflix, Prime, Disney+ | Local IMDb dataset, vote counts, Wikidata matching, "IMDb ?" for uncertain matches. ~4 users. No tracking. |
| Show IMDb Ratings (Lwolf12) | 8 services incl. all three | Open source (MIT), local IMDb DB in IndexedDB. ~18 users. No tracking. |
| FlixMonkey | Netflix, Disney+, HBO Max | Open source (GPL-3). No Prime. No tracking. |
| Sift | Netflix, Prime, HBO Max, more | OMDb-based. Disney+ unclear. No tracking. |
| ShowScore Buddy | Netflix, Disney+, Prime, Streamz | Tiny, "work in progress", last update Dec 2025. |

### Watched-tracking extensions (single service or no ratings)

| Extension | Services | Notes |
|---|---|---|
| Enhancer for Netflix (Simkl) | Netflix only | Ratings + greys out watched titles. Closest to the idea, but Netflix only. |
| Netflix Filter (Trakt/SIMKL) | Netflix only | Fades watched titles from Trakt/Simkl history. No ratings. |
| Netflix / Disney Plus Watched Marker | One service each | Manual marking, dims marked titles. |
| Seenr | Netflix, Prime, Disney+, HBO Max | Auto-tracks at 92% playback. Requires a Seenr account (data leaves the browser). No ratings on tiles. ~63 users. |
| Universal Trakt Scrobbler | Netflix, Prime, Disney+ (partial) | Scrobbles to Trakt. No overlay. |

### Conclusion

- **No single free extension combines ratings + watched status across Netflix, Prime and Disney+.**
- Both halves are proven to work on all three services (ReelScore for ratings, Seenr for tracking) — the problem is technically solved, just never combined.
- Market is crowded for ratings-only and user counts are tiny → **this is primarily a personal tool + portfolio project**, not a business. Growth would be a bonus.

### Differentiators

1. Ratings **and** watched status on the same tile, on all three services.
2. **Local-first**: no account, watched data stays in the browser. Optional Trakt sync later.
3. Honest matching: show `IMDb ?` instead of a wrong rating; user can fix matches.
4. Vote counts + minimum-votes threshold (a 9.1 from 40 votes is meaningless).
5. Netflix viewing-history CSV import → useful history from day one.
6. Clean permissions (only the three streaming domains + IMDb dataset host).

---

## 3. Product direction

Worth The Watch is a **personal movie and series companion** with two parts:

| Part | Role | Does |
|---|---|---|
| **Browser extension** (content overlay + popup) | Discovery interface | Ratings and watched status on tiles; mark titles; later: add to watchlist |
| **Dashboard** (options page) | Management interface | Watched history, watchlist, import/export, settings; later: statistics |

The aim is **not** to build the biggest movie platform — it's a reliable, simple companion for streaming services.

### Audiences

- **Everyday streaming users:** ratings without opening IMDb, a clear watched indicator, cross-service support, respect for privacy.
- **Developers / tech enthusiasts:** open source, transparent permissions, local-first architecture, modular adapters, good docs.

As a portfolio project it demonstrates: browser-extension development, TypeScript, Vue, IndexedDB, data matching, testing and privacy-conscious architecture. A polished README with screenshots, an architecture diagram and a short demo video will help show that.

---

## 4. Privacy promise

Privacy is a **product feature**, not just an implementation detail. The promise (keep it true in every release):

- No account required.
- No analytics or tracking.
- Watched history and match corrections stay in local browser storage.
- Minimal, clearly explained site permissions.
- User-controlled export and backup.

`PRIVACY.md` must state precisely what *does* leave the browser:

- Download of IMDb datasets from `datasets.imdbws.com`.
- Clicking a badge opens IMDb (normal navigation).
- Any future optional integration (Trakt) — opt-in only, documented when added.

---

## 5. Scope

### V1 (first release)
- IMDb rating + vote count badge on browse tiles (Netflix first, then Prime, then Disney+).
- Manual watched/unwatched toggle; watched tiles dimmed and/or ✓.
- `IMDb ?` for uncertain matches + manual match correction.
- Netflix viewing activity CSV import.
- JSON export/import backup.
- Basic settings (see §8.4).
- All data stored locally. Works in Chrome and Opera GX.

### Later (clearly separated from V1)

| Feature | Value | Notes |
|---|---|---|
| Three-state tracking: **Unwatched / Watching / Watched** | High | Important for series (several seasons watched, show not finished) |
| Season/episode progress, last-watched date, resume info | Medium | After three-state tracking |
| **Personal watchlist** | High | Title, year, rating, votes, service where found, date added, status |
| Automatic watched tracking (`<video>` progress) | High | V2, only after manual tracking is proven |
| Trakt integration | Medium | Opt-in |
| **Statistics dashboard** | Medium | Movies watched, series completed, avg rating, genres, per year, recent. Only show viewing time when runtime + progress data is reliable (an imported row ≠ watched in full). Yearly recap ("Wrapped") as a fun extra |
| **Random title picker** ("Pick something for me") | Medium | Filters: movie/series, min rating, min votes, genre, service, max runtime |
| Extra rating providers (Rotten Tomatoes, Metacritic, TMDB) | Medium | Each has its own access, licensing, attribution and redistribution rules — investigate first |
| Recommendations (genres, ratings, directors, actors — no AI needed) | Later | Optional assistance, not the core |
| Streaming availability | Later | Needs an external source; costs, regional limits, extra dependency |
| Extra adapters: Streamz, HBO Max | Later | |

### What not to build (yet)

| Feature | Decision |
|---|---|
| User accounts | Avoid — contradicts local-first |
| Social features / public profiles | Not needed for the core problem |
| Backend API | Avoid unless a concrete requirement emerges |
| AI chatbot | Doesn't address the core use case |
| Subscription / paid tier | Keep it free |
| Mobile app | Only if there is clear demand |
| Multiple rating providers | After IMDb works reliably |
| Automatic tracking | V2, after manual tracking is proven |

---

## 6. Inspiration: public repos

Use these to **learn from**, not to copy blindly. Check licenses before reusing code.

| Repo | License | What to learn from it |
|---|---|---|
| [Lwolf12/show-imdb-ratings](https://github.com/Lwolf12/show-imdb-ratings) | **MIT** (reuse OK with attribution) | **Best reference for our architecture.** One adapter per site in `sites/<name>.js`, generic `content.js` page watcher, `background.js` lookups, IMDb dumps (~280 MB) downloaded *in the user's browser* and stored in IndexedDB, built in a web worker hosted by an offscreen document, filtered to titles with ≥25 votes, weekly refresh. Lookup order: cache → local DB → optional OMDb. |
| [trakt-tools/universal-trakt-scrobbler](https://github.com/trakt-tools/universal-trakt-scrobbler) | **MIT** | Playback detection + history sync per service (Netflix, Prime, Disney+). TypeScript + Webpack. Reference for V2 auto-tracking and Trakt sync. Has a CLI to scaffold a new service. |
| [fran2889/flix-monkey](https://github.com/fran2889/flix-monkey) | **GPL-3.0** (ideas only, unless our project is GPL too) | TypeScript + Rollup + Vitest. Smart caching by release age (old titles forever, recent 30 days, unmatched 1 day). Manual IMDb-ID correction via pencil button on the badge, overrides survive cache clears. |
| [ackinc/webext-movie-ratings](https://github.com/ackinc/webext-movie-ratings) (Sift) | **No license found** → do not copy code | pnpm monorepo (`packages/extension`, `shared/`), TypeScript, builds for Chrome/Firefox/Edge. |
| [Disney plus plus plus (Greasy Fork)](https://greasyfork.org/scripts/477777-disney-plus-plus-plus/code) | **MIT** | Reads Disney+'s own API responses (e.g. `/svc/search/disney/`) to get title + release year instead of scraping shadow DOM. Key trick for the Disney+ adapter. |

**License rule of thumb:** MIT → may reuse code, keep the copyright notice. GPL-3 → reusing code makes our project GPL-3. No license → all rights reserved, read only.

---

## 7. Architecture

Local-first, modelled on the Lwolf12 structure, extended with watched tracking.

```
┌──────────────────────── Streaming page (netflix / primevideo / disneyplus) ────────────────────────┐
│  content script                                                                                     │
│   ├─ adapter (per site): find tiles → { serviceId, title, year?, type? }                            │
│   ├─ page watcher: MutationObserver, de-dupe, batch requests                                        │
│   └─ renderer: badge in shadow root (rating · votes · ✓ watched), dim watched tiles                 │
│                                                                                                     │
│  (Disney+ / Netflix optional) injected main-world script: hook fetch → read site's own API data    │
└───────────────────────────────────────────┬─────────────────────────────────────────────────────────┘
                                            │ chrome.runtime messages
┌───────────────────────────────────────────▼─────────────────────────────────────────────────────────┐
│  background service worker                                                                          │
│   ├─ match: serviceId → imdbId   (cache → title.akas + year match → "?" if unsure)                  │
│   ├─ ratings: imdbId → { rating, votes }   (IndexedDB from IMDb datasets)                           │
│   └─ watched store: imdbId/serviceId → { status, watchedAt, source }                                │
│                                                                                                     │
│  offscreen document + web worker: download & build IMDb DB (weekly)                                 │
│  popup (Vue): counts, dataset status, quick links                                                   │
│  options/dashboard (Vue): settings, watched history, CSV import, backup, per-site toggles           │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

**Optional later:** a Laravel API (shared match cache, Trakt OAuth proxy). Not needed for V1 — only if a concrete requirement emerges.

### 7.1 Data model (IndexedDB)

```ts
// IMDb data (rebuilt from datasets.imdbws.com — may be wiped and rebuilt at any time)
titles:   { tconst, type, primaryTitle, originalTitle, startYear, endYear }
akas:     { tconst, title, region }          // keep only BE, NL, FR, US, GB + original
ratings:  { tconst, averageRating, numVotes }

// User data (NEVER touched by a dataset rebuild)
matches: {
  key: `${service}:${serviceId}`,
  tconst: string | null,
  confidence: number,
  source: 'auto' | 'user',
  manuallyVerified: boolean,
  matchMethod: 'serviceIdCache' | 'exactTitle' | 'aka' | 'fuzzy' | 'user',
  titleMatched: string,          // which title/aka string produced the match
  yearMatched: number | null,
  updatedAt: number,
}
watched: {
  tconst,
  status: 'watched',             // V1; later: 'unwatched' | 'watching' | 'watched'
  service?, serviceId?,
  watchedAt, source: 'manual' | 'csv' | 'auto' | 'trakt',
}
watchlist: { ... }               // later
settings:  { ... }               // see §8.4
```

The diagnostic match fields (`matchMethod`, `titleMatched`, `yearMatched`) explain *why* a candidate was picked, which makes wrong matches easy to debug. They describe the matching process only — no personal data.

### 7.2 Keep IMDb data and user data separate

- IMDb stores and user stores live in **separate object stores** (or separate databases), so a dataset refresh can never overwrite watched history or manual corrections.
- **Schema versioning + migrations** from day one (`onupgradeneeded` with explicit version steps).
- Migrations must preserve existing watched data; test them.
- **JSON export/import** with a version field; validate imports, handle duplicates/conflicts (e.g. keep newest, never downgrade `source: 'user'`).
- **Recovery path:** automatic backup snapshot before a migration or import; restore option in the dashboard.

### 7.3 Title matching strategy

**Technical priority #1: matching must be reliable.** A polished UI showing the wrong rating destroys trust.

1. **Service ID cache first** (`netflix:80057281 → tt0903747`). Once matched, never search again.
2. **Normalise** title: lowercase, strip accents/punctuation, remove `: Season 1`, `(Dutch)`, etc.
3. **Candidate search** in `primaryTitle`, `originalTitle` and `akas` (regions BE/NL/FR first).
4. **Score candidates**: exact title > aka match; year ±1; type (movie vs tvSeries); more votes as tie-breaker.
5. **Confidence threshold**: below threshold → show `IMDb ?` (never a wrong score).
6. **User override**: pencil/edit on badge → paste IMDb URL/ID → stored with `source: 'user'`, `manuallyVerified: true`.

### 7.4 IMDb dataset: size, filtering, terms

The full dumps are ~280 MB → first-run friction. Plan:

1. List the exact fields the matcher and badge need; drop everything else.
2. Filter irrelevant records (episodes, video games, very obscure titles) — but **don't filter too aggressively**: a high minimum-vote cut-off excludes new and niche titles. Start low (e.g. ≥5–25 votes) and measure.
3. Keep title, aliases (selected regions), year, type and rating.
4. Build indexes for the matching queries (normalised title → tconst).
5. Download, parse and build in a worker (offscreen document), streaming the `.tsv.gz` rather than loading it all in memory.
6. Show download/build progress; handle failures and interrupted downloads (retry, resume where possible).
7. **Verify IMDb's current dataset terms** before deciding how data is downloaded, stored or distributed. Downloading in each user's browser doesn't automatically settle every licensing question.

### 7.5 Watched tracking strategy

| Phase | Method | Notes |
|---|---|---|
| V1 | Manual toggle on tile/badge | Works on all services, zero risk |
| V1 | Netflix viewing activity CSV import | Netflix → Account → Profile → Viewing activity → Download all. Parse `Title, Date`; series rows look like `Show: Season X: Episode`. Verify current format. An imported row means "started", not necessarily "finished" |
| Later | Three states: Unwatched / Watching / Watched | Series with some seasons watched = Watching |
| V2 | Auto: watch page + `<video>` progress ≥ 90% | All three use HTML5 `<video>`; read `currentTime / duration`. Seenr proves this works (92%) |
| V2 | Trakt sync (import + optional push) | OAuth device flow; respect Trakt free-tier limits |
| Later | Simkl / IMDb list import | Nice to have |

---

## 8. UX and interface

Sketch these screens **before** building every feature.

### 8.1 Tile badge

Small, readable, visually secondary to the streaming service's own UI. Must not cover the site's controls or artwork focal points.

```text
┌─────────────────────────────┐
│                             │
│       TITLE ARTWORK         │
│                             │
│  ★ 8.7 · 2.3M               │   ← rating · votes (colour scale optional)
│  ✓ Watched                  │   ← or dimmed tile, or both
└─────────────────────────────┘
```

States: rating found · `IMDb ?` (uncertain) · no rating · watched. Hover → title/year matched, edit match, toggle watched.

### 8.2 Popup (keep it focused)

- Watched-title count (later: watchlist count)
- Dataset status (last update, building…, error)
- Link to dashboard + settings shortcut
- Per-site on/off for the current site

### 8.3 Options / dashboard navigation

1. General
2. Ratings
3. Watched tracking
4. Watchlist *(later)*
5. Streaming services
6. Data management (dataset, import, export, backup/restore)
7. Privacy

Detailed configuration lives here, not in the popup.

### 8.4 Settings (simple defaults — most users shouldn't need to touch anything)

| Group | Settings |
|---|---|
| Ratings | Show/hide vote counts · minimum vote threshold · fade/mark low-rated titles · colour scale on/off |
| Watched | Dim watched tiles · show ✓ · hide watched titles *(only if the site layout allows it reliably)* |
| Display | Badge position & size · compact mode |
| Services | Enable/disable each streaming service |

---

## 9. Tech stack

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript | Type safety for adapters + data model |
| Build | **Evaluate WXT** ([wxt.dev](https://wxt.dev/)) vs plain Vite | WXT is built for extensions and reduces MV3 setup work; works with TS + Vue. Pick what I understand and can maintain |
| Extension | Manifest V3 | Required for Chrome Web Store; works in Opera GX |
| Popup / dashboard UI | Vue 3 | Known stack |
| Storage | IndexedDB (via `idb`) + `chrome.storage.local` for settings | Large dataset + small settings |
| Tests | Vitest + saved HTML fixtures per site | Catch selector breakage |
| Lint/format | ESLint + Prettier | |
| Package manager | pnpm | |

---

## 10. Proposed folder structure

```
worth-the-watch/
├─ src/
│  ├─ manifest.ts               # MV3 manifest (generated)
│  ├─ background/
│  │  ├─ index.ts               # message router
│  │  ├─ matcher.ts             # serviceId/title → tconst (+ diagnostics)
│  │  ├─ ratings.ts             # tconst → rating, votes
│  │  └─ watched.ts             # watched store
│  ├─ db/
│  │  ├─ schema.ts              # IndexedDB stores + version
│  │  ├─ migrations.ts          # versioned upgrade steps (user data safe)
│  │  ├─ backup.ts              # JSON export/import + validation
│  │  ├─ builder.worker.ts      # download + parse IMDb TSV.gz
│  │  └─ offscreen.html/.ts     # hosts the worker
│  ├─ content/
│  │  ├─ index.ts               # loads adapter for current host
│  │  ├─ watcher.ts             # MutationObserver, batching, de-dupe
│  │  ├─ badge.ts               # shadow-root badge renderer
│  │  └─ adapters/
│  │     ├─ types.ts            # SiteAdapter interface
│  │     ├─ netflix.ts
│  │     ├─ prime.ts
│  │     └─ disney.ts
│  ├─ injected/                 # main-world scripts (fetch hooks), if needed
│  ├─ popup/                    # Vue: counts, dataset status, quick links
│  ├─ options/                  # Vue dashboard: settings, history, import, backup
│  └─ shared/
│     ├─ normalize.ts           # title normalisation
│     └─ messages.ts            # typed message contracts
├─ tests/
│  ├─ fixtures/                 # saved HTML snapshots per site
│  └─ *.test.ts                 # tile discovery, title extraction, badge placement, de-dupe, migrations
├─ docs/
│  ├─ PROJECT.md                # this file
│  └─ sketches/                 # badge, popup, dashboard wireframes
├─ PRIVACY.md
├─ LICENSE
└─ README.md
```

### Adapter interface (the only per-site code)

```ts
export interface TileInfo {
  element: HTMLElement;      // where to attach the badge
  serviceId?: string;        // e.g. Netflix video id, Prime ASIN
  title: string;
  year?: number;
  type?: 'movie' | 'series';
}

export interface SiteAdapter {
  service: 'netflix' | 'prime' | 'disney';
  matches(url: URL): boolean;
  findTiles(root: ParentNode): TileInfo[];
  badgeAnchor?(tile: TileInfo): HTMLElement;          // optional custom placement
  getPlayback?(): { serviceId: string; video: HTMLVideoElement } | null; // V2
}
```

Adapters stay isolated and tested with saved fixtures. Streaming sites change often, so **adapter maintenance is an ongoing cost**, not a one-time task.

---

## 11. Roadmap

### Development principle: dogfood early

Don't wait for all three services. Get the Netflix version working as early as possible and **use it daily for a week**. Watch for:

- Are badges readable?
- Do they cover important streaming UI?
- Is matching trustworthy?
- Does the watched toggle feel natural?
- Does the page get slower?
- Which settings do I actually need?

### Versions

| Version | Scope | Priority |
|---|---|---|
| **V0 — Setup** | Repo, license, tooling decision (WXT vs Vite), sketches, verify IMDb terms | Essential |
| **V1.0** | IMDb ratings + vote counts, `IMDb ?`, manual watched toggle — **Netflix** | Essential |
| **V1.1** | Netflix CSV import, manual match correction, JSON backup/export | High |
| **V1.2** | Prime Video adapter | High |
| **V1.3** | Disney+ adapter | High |
| **V1.4** | Watchlist + configurable interface (full settings) | High |
| **V1.5** | Statistics dashboard | Medium |
| **V2.0** | Automatic watched tracking + three states + episode progress | High |
| **V2.1** | Trakt integration (opt-in) | Medium |
| **V2.2** | Random title picker | Medium |
| **V2.3** | Evaluate additional rating providers | Medium |
| **V3.0** | Recommendations, streaming availability | Later |

### Checklists

**V0 — Setup (½–1 day)**
- [ ] Create GitHub repo, choose license (MIT recommended)
- [ ] Try WXT and plain Vite briefly, decide
- [ ] Scaffold TS + MV3 + Vue popup/options
- [ ] Load unpacked in Opera GX: `opera://extensions` → Developer mode → Load unpacked
- [ ] ESLint, Prettier, Vitest, basic CI
- [ ] Verify IMDb dataset terms
- [ ] Sketch badge, popup and dashboard

**V1.0 — Netflix ratings + watched (week 1–2)**
- [ ] IMDb dataset download + IndexedDB build in offscreen worker, with progress + retry
- [ ] Schema v1 with separate IMDb / user stores
- [ ] Netflix adapter: detect tiles, extract id + title
- [ ] Matcher with confidence, diagnostics, `IMDb ?` fallback
- [ ] Badge: rating + votes, click → IMDb page
- [ ] Manual watched toggle, dim / ✓ watched tiles
- [ ] Minimal settings: min votes, dim watched on/off
- [ ] **Use it for a week**, note issues

**V1.1 — Data (week 3)**
- [ ] Netflix CSV import
- [ ] Manual match correction (edit IMDb ID)
- [ ] JSON export/import with validation + pre-import backup

**V1.2 / V1.3 — Prime Video, Disney+ (weeks 4–5)**
- [ ] Prime adapter (ASIN from links where possible) + fixtures/tests
- [ ] Disney+ adapter (shadow DOM traversal or main-world fetch hook) + fixtures/tests

**Publishing (when V1.3 is stable)**
- [ ] README with screenshots, architecture diagram, demo video
- [ ] PRIVACY.md final
- [ ] Chrome Web Store listing (one-time developer fee)

---

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Wrong matches (remakes, same titles, local titles) | Wrong rating → lost trust | Service-ID cache, aka+year scoring, `IMDb ?` fallback, user override, match diagnostics |
| Sites change markup | Badges disappear | Isolated adapters, HTML fixtures in tests, prefer IDs/API data over CSS classes |
| Disney+ shadow DOM | Harder adapter | Read site API responses via main-world hook |
| Dataset size (~280 MB download) | Slow/failed first run | Worker + streaming parse, field/record filtering, progress UI, retry |
| Over-filtering the dataset | New/niche titles missing | Low vote cut-off, measure match rate |
| IMDb dataset terms | Non-commercial only; distribution questions | Verify terms, free extension, no data shipped in repo, user-initiated download |
| Schema changes lose user data | Lost history | Separate stores, versioned migrations, backups before migration/import |
| Streaming ToS | Extension seen as unwanted | Read-only overlay, no DRM/playback interference |
| Privacy | Trust | No backend, no analytics, minimal permissions, precise PRIVACY.md |
| Scope creep | Never ships | Strict V1 scope, "what not to build" list, dogfood before expanding |
| Maintenance burden | Project dies | Small scope, adapters easy to fix, tests |

---

## 13. Immediate next steps

1. ~~Update the project brief with later-feature ideas, separated from V1~~ ✔ (this version)
2. Decide on build tooling (evaluate WXT vs plain Vite).
3. Verify IMDb dataset terms and the data-handling approach.
4. Sketch the tile badge, popup and options/dashboard screens.
5. Build the smallest working Netflix prototype.
6. Use it daily before expanding to Prime Video and Disney+.

**Guiding principle:** build a small, reliable first release. Protect the local-first promise, be honest about uncertain matches, and let real usage decide which bigger features deserve to be built next.

---

## 14. Open decisions

- [x] Name: **Worth The Watch** (repo `worth-the-watch`)
- [ ] Check GitHub + Chrome Web Store for name conflicts before publishing
- [ ] WXT vs plain Vite
- [ ] License: MIT (allows reusing Lwolf12 + Trakt scrobbler code) vs GPL-3 (allows reusing FlixMonkey code)
- [ ] Badge design: compact pill vs corner ribbon; watched = dim vs ✓ vs both (setting?)
- [ ] Dataset vote cut-off (start low, measure)
- [ ] Later: optional Laravel backend for a shared match cache — only with a concrete need

---

## 15. Sources

- IMDb non-commercial datasets: https://developer.imdb.com/non-commercial-datasets/
- WXT: https://wxt.dev/
- Chrome extensions — content scripts: https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- Chrome Web Store registration: https://developer.chrome.com/docs/webstore/register
- ReelScore: https://chromewebstore.google.com/detail/reelscore-%E2%80%93-imdb-ratings/dikcbbfjafnnglpadcafjheboabagnhk
- Seenr: https://chromewebstore.google.com/detail/seenr-tv-movie-tracker/fdbdjgodkkmgbbohdeljlkbfkllhlchk
- Trim (Extpose stats): https://extpose.com/ext/107556
- Enhancer for Netflix (Simkl): https://chromewebstore.google.com/detail/dbpjfmehfpcgmlpfnfilcnhbckmecmca
- Repos: see §6
- External review: `WatchScore_Review_and_Recommendations.md` (2026-11-21)
