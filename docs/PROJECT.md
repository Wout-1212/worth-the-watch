# Worth The Watch — Project Brief

> **Name:** Worth The Watch · **Repo:** `worth-the-watch`
> **Status:** Research done, setup phase
> **Last updated:** 2026-11-22 (v0.5 — V1 scope (§5), stack + build tool decided (§9), data sources and API limits (§15))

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
- Works on Netflix, Prime Video and Disney+, in Chromium browsers (including Opera GX).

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
| Rating Watch | Netflix only | IMDb + Rotten Tomatoes via OMDb with one shared key for all users. Proprietary. No tracking. See §6.2. |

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

### Distribution path

Built **for myself first**; if it proves good, shared with friends, possibly published.

| Stage | How it's installed | What it needs |
|---|---|---|
| Me | Load unpacked in Opera GX | — |
| Friends | ZIP (`pnpm zip`), load unpacked (**since 0.2.0**, 2026-11-28; `INSTALL.md`) | First-run onboarding ✔, install guide ✔, stable id ✔. No automatic updates: a new ZIP per version |
| Public | Chrome Web Store (one-time fee; Opera GX installs from it too) | `PRIVACY.md`, store listing, screenshots, name check, stays free (data terms, §15.3) |

Build every V1 feature as if friends will use it: settings instead of hard-coded values, clear empty/error states.

As a portfolio project it demonstrates: browser-extension development, TypeScript, Vue, IndexedDB, data matching, testing and privacy-conscious architecture. A polished README with screenshots, an architecture diagram and a short demo video will help show that.

---

## 4. Privacy promise

Privacy is a **product feature**, not just an implementation detail. The promise (keep it true in every release):

- No account required. **No login anywhere in V1**; a login only ever appears for an *optional* sync (V2) that users must switch on themselves.
- No analytics or tracking.
- Watched history and match corrections stay in local browser storage. So does the **name of your own streaming profile** (to keep someone else's viewing out of your list); it is never sent anywhere.
- Minimal, clearly explained site permissions.
- User-controlled export and backup.

`PRIVACY.md` must state precisely what *does* leave the browser:

- Download of IMDb datasets from `datasets.imdbws.com`: the first time when the user clicks it, after that automatically once a week (2026-11-28; can be set to monthly or off).
- Release dates from `api.tvmaze.com`, only when the user turns them on (2026-12-07): the whole upcoming schedule, never a request per show.
- Clicking a badge opens IMDb (normal navigation).
- Any future optional integration (Trakt) — opt-in only, documented when added.

---

## 5. Scope

**Scope decided 2026-11-22.** Worth The Watch does two things: **(1) ratings on tiles** and **(2) watched status**. Everything in V1 supports one of those two.

### V1 (first release)

**Ratings**
- IMDb rating + vote count badge on browse tiles (**Prime Video first, then Disney+, then Netflix**, 2026-11-22). **IMDb only**, from the local dataset; no API keys, nothing leaves the browser.
- `IMDb ?` for uncertain matches + manual match correction.
- **Wikidata ID mapping:** one bulk download of service ID → IMDb ID (Prime Video, Disney+, Netflix where Wikidata has them) to make matches exact where possible (§15.2).
- **Hover card:** matched title, year, type, **genres, runtime**, votes (all from the IMDb dataset), link to IMDb, edit match, set status.
- Minimum-votes threshold, optional colour scale.

**Watched status**
- Statuses: *none* · **Watching** · **Watched** · **Not interested**. Set manually from the tile/hover card.
- **Automatic *Watching*** from the progress bar on "Continue watching" tiles (read-only, no requests; verify per service, Prime first).
- Watched / Not interested tiles dimmed and/or ✓ (setting).
- **History import:** Prime Video's watch-history page, read while the user has it open (Prime has no export). Netflix viewing activity CSV import when the Netflix adapter is built (preview, idempotent; §7.5).
- JSON export/import backup.

**Viewer profiles → "your streaming profile" guard** (decision 2026-11-28, replaces the planned "Who's watching?" switcher)
- One browser is almost always one person; people who share a computer use separate **browser** profiles, and each gets its own extension data. Similar projects (Universal Trakt Scrobbler, netflix-statistics, WatchTrail) don't build a switcher either.
- The real risk is someone else's **streaming** profile in your browser: automatic tracking would record their viewing. So the extension remembers which streaming profile is yours (by name: Prime shows no id for the active profile; first one seen in tracking mode, changeable) and **automatic tracking (progress bars, history import) only runs on it**. Badges, ratings, the hover card, manual statuses and match fixes work on every profile.
- The history panel always shows which profile's history it reads; automatic statuses store the streaming profile they came from (`streamingProfile`), so wrong-profile data could be found and removed later.
- Statuses stay keyed per viewer profile under the hood (one automatic `default` profile), so a switcher can still be added without a migration if people ask for it.

**Two modes, one extension** (chosen on first run, changeable in settings)
- **Ratings only:** badges + hover card; no watched UI; smaller download (skips the episodes file).
- **Ratings + tracking:** everything above.
- One codebase and one store listing; a mode is a setting, not a separate build.

**General**
- **First-run onboarding:** choose the mode, build the dataset with a progress bar, short explanation of what is stored where.
- Interface in **English only for now** (changed 2026-11-28; was English + Dutch). Strings stay in `src/locales/en.yml` (no hard-coded UI strings), so other languages can be added later; numbers and dates use `UI_LOCALE` (`src/shared/locale.ts`).
- Basic settings (see §8.4). Credits page with the required IMDb attribution.
- All data stored locally. Works in Chrome and Opera GX. Free, no monetisation (required by data terms, §15.3).

**Deliberately not in V1:** Rotten Tomatoes / Metacritic / TMDB scores, other imports (IMDb, Letterboxd), "seen in catalog" list, keyboard shortcut, any sync. See the table below.

### Later (clearly separated from V1)

| Feature | Value | Notes |
|---|---|---|
| Season/episode progress, last-watched date, resume info | Medium | Builds on the V1 statuses |
| **Personal watchlist** | High | Title, year, rating, votes, service where found, date added, status. **Built 2026-12-07** (own page, IMDb CSV import, no sync to IMDb; watched films and ended series are hidden, not deleted; a watched series that is still running stays; a title that becomes Watching is added by itself). "Caught up" / "New season" and optional TVmaze release dates (`/schedule/full`, matched locally, off by default) built the same day |
| Automatic watched tracking (`<video>` progress + `navigator.mediaSession`) | High | V2, only after manual tracking is proven |
| **Opt-in Rotten Tomatoes + Metacritic** | Medium | Only route is OMDb with the user's own key (1,000/day, CC BY-NC). Looked up by `tconst`, hover card only, cached ~30 days (§15.1) |
| TMDB score / MDBList | Low | Evaluate after OMDb option; TMDB needs attribution, MDBList terms unverified |
| IMDb ratings CSV import | Medium | Exact match via `Const` = `tconst`; rated → watched |
| Letterboxd export import | Low | Films only, title + year match |
| **"Seen in catalog" list** | Medium | Dashboard list of every title scrolled past, sortable by rating, filter unwatched |
| **New-season alerts** (idea 2026-11-28) | Medium | "New season" label on a tile when its season number is higher than the seasons in your history (read while browsing: the season is really on your service, no extra requests) + a list in the popup. IMDb season counts (episodes file) as an earlier but weaker signal: IMDb lists announced seasons, and has no air dates. Browser notifications later (needs the `notifications` permission + the automatic dataset refresh). Never flips Watched back to Watching by itself |
| **"What to watch" page** (idea 2026-11-28) | Medium–High | Personal and local: unwatched titles you've seen on your own services (builds on "seen in catalog"), ranked by your genres and ratings (later directors/actors from IMDb data, no AI), each linking to the service's own page (service ids are already stored). Posters from the tiles seen. A "streaming hub" for one person, not a service |
| Cross-browser / cross-device data (question 2026-11-28) | Low (rare; backup planned in §7.2) | Data lives in one browser's IndexedDB: switching browser or PC starts empty. 1) JSON export/import (V1.1) covers it by hand; 2) `chrome.storage.sync` could sync statuses automatically through the browser account (~100 KB ≈ a few thousand titles; check whether Opera GX syncs extension storage, and Chrome ↔ Opera won't sync with each other); 3) Simkl/Trakt sync (V2.1) across browsers and devices |
| Keyboard shortcut (toggle status on hovered tile) | Low | `chrome.commands` |
| Sync (Simkl or Trakt, opt-in) | Medium | **Decide at V2.** Simkl supports PKCE (no secret in the extension); Trakt's free tier has a 250-item watchlist cap (§15.1) |
| **Statistics dashboard** | Medium | Movies watched, series completed, avg rating, genres, per year, recent. Only show viewing time when runtime + progress data is reliable (an imported row ≠ watched in full). Yearly recap ("Wrapped") as a fun extra |
| **Random title picker** ("Pick something for me") | Medium | Filters: movie/series, min rating, min votes, genre, service, max runtime |
| Recommendations (genres, ratings, directors, actors — no AI needed) | Later | Optional assistance, not the core |
| Streaming availability ("where to stream in your country") | Later | TMDB watch providers (JustWatch data, attribution required) |
| Extra adapters: Streamz, HBO Max | Later | |
| Viewer-profile switcher ("Who's watching?") | Only if asked for | Dropped from V1 (2026-11-28, see §5): one browser = one person. The active streaming profile is already detected (`SiteAdapter.activeProfile`), so linking streaming profiles to viewer profiles would be the way to do it |
| **Shared match fixes** (decided 2026-11-28) | Medium, in steps | Every user now fixes the same few wrong matches themselves. Steps, each only when the previous one isn't enough: **1)** the maintainer's own fixes ship with the extension (dashboard "Export fixes" → a JSON file in the repo → bundled; user fixes still win; no server, no permission, no privacy change; ~half a day) — **before the first public release**; **2)** "Suggest this fix" opens a pre-filled GitHub issue, reviewed by hand (~1–2 h); **3)** download the list weekly from GitHub instead of per release (+1 day, one extra host permission); **4)** full community system: Laravel API + admin panel (Filament), anonymous opt-in submissions, auto-approve only when several users agree, per country (Prime titles differ per country) — 1–3 weeks + hosting, **only if there are real users**. Order of trust: own fix > approved shared fix > Wikidata id > matcher |
| Localised titles (IMDb `title.akas`) | **Medium** (raised 2026-11-22) | Prime Video shows local release titles even with an English UI ("Cash Truck" = *Wrath of Man*, "Altijd Kerst", French/Dutch originals): AKAs for BE/NL/FR/DE would add the right candidate. Large extra download, ~50 MB stored (§6.2 Lwolf12) |
| Phone/TV companion app | Later, separate project | Only if there's real demand; different platform and store |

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
| Automatic tracking (beyond the Netflix progress-bar signal) | V2, after manual tracking is proven |
| Scraping Rotten Tomatoes / Metacritic / Letterboxd | Not allowed and fragile; only official or user-provided data (§15) |
| Re-sorting or filtering the streaming site's own rows | Fights the site's layout; the "seen in catalog" list covers this later |
| Community match-fix backend (step 4 above) | Not before there are users (2026-11-28): the bundled maintainer list (step 1) covers the need at no cost |
| Public "streaming hub" with shared recommendations ("people who watched X also liked Y") | A separate product (idea 2026-11-28): needs a backend, accounts, a privacy policy and catalog data per country (JustWatch via TMDB, or paid APIs). Conflicts with local-first. The personal "What to watch" page covers the useful part |
| Ratings on Chromecast / Google TV screen | Not possible: native TV apps, no extensions, Android TV doesn't let apps draw over others. Casting a Chrome tab still shows badges while browsing; what's watched on TV arrives via the Netflix CSV import (history covers all devices) |

---

## 6. Inspiration: public repos

Use these to **learn from**, not to copy blindly. Check licenses before reusing code. The goal is to understand *what* each project does, *how* it does it, and *where we can do better*.

**License rule of thumb:** MIT → may reuse code, keep the copyright notice. GPL-3 → reusing code makes our project GPL-3. Proprietary or no license → all rights reserved, read for ideas only.

### 6.1 Overview

Repos analysed in November 2026 by reading the source (shallow clones), not just the READMEs. "Last commit" is the date of the newest commit at the time of analysis.

| Repo | Kind | License | Stack | Last commit | Relevance |
|---|---|---|---|---|---|
| [Lwolf12/show-imdb-ratings](https://github.com/Lwolf12/show-imdb-ratings) | Ratings overlay, 8 services | **MIT** | Plain JS, no build, `node:test` | 2026-11-18 | ★★★ architecture, dataset pipeline |
| [gazivoda/netflix-imdb](https://github.com/gazivoda/netflix-imdb) (Rating Watch) | Ratings overlay, Netflix | **Proprietary** | Plain JS extension + Next.js site | 2026-11-09 | ★★ badge technique, what to avoid |
| [ameyaagrawal99/streaming-imdb-ratings](https://github.com/ameyaagrawal99/streaming-imdb-ratings) | Ratings overlay, 4 services | **None** | Plain JS, OMDb | 2026-04-01 | ★ title extraction fallbacks |
| [aravinth-kanesh/netflix-imdb-ratings](https://github.com/aravinth-kanesh/netflix-imdb-ratings) | Ratings overlay, Netflix | **None** | Plain JS, OMDb | 2026-03-17 | ★ minimal example |
| [chye0001/ScrollRate](https://github.com/chye0001/ScrollRate) | Ratings overlay (IMDb + RT) | **MIT** | Plain JS, OMDb | 2025-10-26 | ★ mostly what to avoid |
| [hamburgstaller/afterwatch](https://github.com/hamburgstaller/afterwatch) | Popup: title → Reddit/Letterboxd/IMDb | **MIT** | Plain JS, `node:test` | 2026-10-08 | ★★ title detection, V2 playback, docs |
| [jensb89/Netflix-to-Trakt-Import](https://github.com/jensb89/Netflix-to-Trakt-Import) | Netflix CSV → Trakt | **None** | Python + TMDB API | 2025-07-24 | ★★★ Netflix CSV parsing (V1.1) |
| [RileyXX/IMDb-Trakt-Syncer](https://github.com/RileyXX/IMDb-Trakt-Syncer) | IMDb ⇄ Trakt sync | **MIT** | Python + Selenium | 2026-07-19 | ★ IMDb import, Trakt OAuth |
| [Moodyzoo/IMDB-Trakt-Syncer-docker](https://github.com/Moodyzoo/IMDB-Trakt-Syncer-docker) | Docker fork of the above | **MIT** | Python + Docker | 2024-09-09 | – stale fork, nothing extra |
| [RileyXX/TMDB-Trakt-Syncer](https://github.com/RileyXX/TMDB-Trakt-Syncer) | TMDB ⇄ Trakt sync | **MIT** | Python + TMDB API | 2026-01-10 | ★ later (TMDB provider) |
| [scottia/IMDb-Trakt-TMDb-Sync](https://github.com/scottia/IMDb-Trakt-TMDb-Sync) | IMDb → Trakt/TMDb sync | **MIT** | Go, GitHub Actions runner | 2026-11-05 | ★★ sync modes, Trakt access warning |
| [MichelleFindlay/box-office-of-one](https://github.com/MichelleFindlay/box-office-of-one) | Personal Trakt dashboard | **GPL-3.0** | Plain PHP, flat-file cache | 2026-11-15 | ★★ stats dashboard ideas (V1.5) |
| [rushilbh27/netflix-imdb](https://github.com/rushilbh27/netflix-imdb) (NoFluff) | Ratings overlay, Netflix (+ intro skipper) | **MIT** | Plain JS, OMDb (own key) | 2026-12-05 | ★★ Netflix selectors, dev mock page, DOM-break workflow |
| [anubhav16/netflix-imdb-ratings](https://github.com/anubhav16/netflix-imdb-ratings) | Ratings overlay + rating filter, Netflix | **None** (README says MIT, no LICENSE file) | Plain JS, OMDb, Vercel analytics backend | 2026-04-17 | ★ Netflix tile variants |
| [Pankajtanwarbanna/IMDBuddy](https://github.com/Pankajtanwarbanna/IMDBuddy) | Ratings overlay, 4 services | **MIT** | Plain JS, IMDb suggestion API + Cinemeta | 2026-08-12 | – nothing new (title-only matching) |
| [giaaaacomo/SYNCIO-companion](https://github.com/giaaaacomo/SYNCIO-companion) | Fork of Universal Trakt Scrobbler + Stremio | **MIT** (trakt-tools) | TypeScript + Webpack, 30+ services | 2026-07-10 | ★★★ V2 playback + history per service |
| [JustAuramo/Official-Trakt-Scrobbler](https://github.com/JustAuramo/Official-Trakt-Scrobbler) | Stale fork of UTS (minified build only) | **None** | Built JS bundles | 2022-09-11 | – skip; only its regional service list |
| [valentin-gosselin/trakt-scrobbler-ha-integration](https://github.com/valentin-gosselin/trakt-scrobbler-ha-integration) | Home Assistant add-on (Plex/Jellyfin/Emby/Kodi) | **MIT** | Python | 2026-09-03 | – not relevant |

Earlier references (not re-analysed in this pass):

| Repo | License | What to learn from it |
|---|---|---|
| [trakt-tools/universal-trakt-scrobbler](https://github.com/trakt-tools/universal-trakt-scrobbler) | **MIT** | Playback detection + history sync per service (Netflix, Prime, Disney+). TypeScript + Webpack. Reference for V2 auto-tracking and Trakt sync. Has a CLI to scaffold a new service. Re-analysed 2026-12-05, see §6.2. |
| [fran2889/flix-monkey](https://github.com/fran2889/flix-monkey) | **GPL-3.0** (ideas only) | TypeScript + Rollup + Vitest. Caching by release age (old titles forever, recent 30 days, unmatched 1 day). Manual IMDb-ID correction via pencil button on the badge; overrides survive cache clears. |
| [ackinc/webext-movie-ratings](https://github.com/ackinc/webext-movie-ratings) (Sift) | **None** → do not copy | pnpm monorepo (`packages/extension`, `shared/`), TypeScript, builds for Chrome/Firefox/Edge. |
| [Disney plus plus plus (Greasy Fork)](https://greasyfork.org/scripts/477777-disney-plus-plus-plus/code) | **MIT** | Reads Disney+'s own API responses (e.g. `/svc/search/disney/`) for title + year instead of scraping shadow DOM. Key trick for the Disney+ adapter. |

### 6.2 Per-repo analysis

#### Lwolf12/show-imdb-ratings — the closest reference (MIT)

**What:** IMDb rating badge on cards, hover previews, banners and episode lists for 8 services (+ optional Letterboxd). ~7,400 lines of plain JS, v1.4.0, actively maintained, on the Chrome Web Store.

**How:**
- Each `sites/<name>.js` defines a global `window.IMDBEXT_SITE` object (selectors, title reading, badge placement). The manifest loads the adapter first, then the generic `content.js`.
- `content.js` uses a debounced `MutationObserver` for new cards and an **`IntersectionObserver`** so cards are only looked up when they come near the viewport.
- **Dataset pipeline:** IMDb dumps downloaded in the browser, parsed in a web worker inside an offscreen document, stored in IndexedDB. Smart details:
  - **A/B stores:** a rebuild writes into the store that is *not* live (`titles_a`/`titles_b`), then flips one `meta.store` pointer. Lookups never see a half-written database, and a cancelled build changes nothing.
  - **Two-stage build:** titles go live first, episodes stream in afterwards, so badges appear sooner on first run.
  - **Ratings-only refresh:** a separate `ids` store (`tconst → [rating, votes]`) is refreshed weekly from the small `title.ratings` file (~9 MB). The full ~280 MB rebuild only runs monthly.
  - Filter: films/series with ≥25 votes (~420k titles); optional AKA titles per language (~50 MB kept as a gzipped blob so adding a language later needs no new download).
- **Netflix adapter:** uses stable `data-uia` attributes and `aria-label` (Netflix's class names are hashed). For episode cards and for film-vs-series type, it reads Netflix's **public `/title/<id>` page** (JSON-LD `@type: Movie | TVSeries`) once per id and caches the answer forever.
- Lookup chain: `chrome.storage.local` cache → local DB → optional OMDb. Cache key is `r:<kind>:<year>:<normalised title>`.
- Tests: `node:test`, a harness that runs the background scripts in a Node `vm` with a fake `chrome.storage`, and a test that checks the manifest matches the site list.

**Weaknesses (relative to our goals):**
- **Matching is title-based, not service-ID-based.** Same-named titles are resolved by "most votes wins". The README itself admits a not-yet-released title "can show that film's rating" until the preview gives a year. There is no confidence score, no `IMDb ?` state and no user correction.
- No watched tracking.
- No types, very large files (`options.js` ~900 lines, `sites/netflix.js` ~650), dense comments. Hard to onboard into.
- Badge CSS is injected globally (no shadow root), so site CSS and extension CSS can interfere.

**What we take (ideas; code reusable under MIT with attribution):** A/B store flip, two-stage build, ratings-only refresh with a separate `ids` store, `IntersectionObserver` lazy lookup, `data-uia`/`aria-label` selectors on Netflix, JSON-LD from the public title page as a type hint, a "manifest matches adapter list" test.

**Where we improve:** key matches by `service:serviceId` (not title); confidence + `IMDb ?` instead of "most votes wins"; user match override; watched status; TypeScript with small modules; badge in a shadow root.

#### gazivoda/netflix-imdb — "Rating Watch" (proprietary)

**What:** IMDb + Rotten Tomatoes badge on Netflix cards. The repo is mostly a Next.js marketing/SEO website with Paddle billing and a paid "AR camera" mode; the extension itself is ~500 lines in `extension/`.

**How:**
- Finds `a[aria-label]` card links that contain an `<img>` and whose `data-uia` ends in `-card`; cleans the label ("Season 2", ": More Info", "(U.S.)").
- **Badge without inserting DOM:** sets `data-imdb-rating="⭐ 7.9"` on the card link and renders it with CSS `a[data-imdb-rating]::after { content: attr(data-imdb-rating) }`. Nothing is added to Netflix's React tree, so it is less likely to break or be removed on re-render.
- Content script ↔ background via a long-lived `chrome.runtime.connect` port.
- Every lookup goes to OMDb with **one shared API key embedded in the extension** (1,000 requests/day for *all* users). When it runs out, the toolbar icon gets a red `!` badge and the user is asked for their own key.
- Ambiguous titles: OMDb search, then "newest exact-title match wins".
- Empty `permissions` array: only the two host permissions.

**Weaknesses:** every title you browse is sent to a third party (OMDb also sees your IP); shared quota means ratings stop on busy days; "newest wins" is a guess just like "most votes wins"; proprietary.

**What we take (ideas only):** the `::after { content: attr(...) }` trick is worth testing as a *fallback/minimal* badge (it can't be clickable, so it doesn't replace our interactive badge); toolbar badge (`chrome.action.setBadgeText`) as a status signal (e.g. dataset not built yet); keep `permissions` as close to empty as possible.

#### ameyaagrawal99/streaming-imdb-ratings (no license)

**What:** OMDb-based badge on Netflix, Prime Video, Disney+ and Hotstar. Single 370-line content script.

**How:** title extraction via an **ordered fallback chain**: `img[alt]` → card itself is an `img` → `.fallback-text` → descendant `a[aria-label]` → own `aria-label` → heading. A skip-list for generic alt texts. In-memory `Map` cache plus a second `Map` of **in-flight promises** so two cards with the same title cause one request. Builds badge nodes with `createElement`, never `innerHTML` (XSS-safe).

**Weaknesses:** user must get an OMDb key; cache is lost on every reload; `?t=` returns OMDb's single best guess without year/type check; unnecessary `tabs` permission.

**What we take (ideas):** in-flight request de-duplication; an explicit ordered list of title sources per adapter; never use `innerHTML` with external data.

#### aravinth-kanesh/netflix-imdb-ratings (no license)

**What:** ~200-line Netflix-only OMDb overlay. **How:** if the exact title fails, retries OMDb with progressively stripped variants (remove "Netflix", parentheses, "Season N"). API key in `chrome.storage.sync`.

**Lesson:** progressive stripping *increases* recall but also wrong matches, because each stripped variant is accepted without checking year or type. In our matcher, a variant match should **lower confidence**, not count as a full match. Also: `storage.sync` uploads data to the user's Google account. We keep user data in `storage.local`/IndexedDB.

#### chye0001/ScrollRate (MIT)

**What:** OMDb overlay (IMDb + Rotten Tomatoes) for Netflix, Prime, Letterboxd and more, with badge-size setting.

**How:** background service worker caches in `chrome.storage.local` with an expiry timestamp and a `chrome.alarms` job that cleans expired entries hourly.

**What to avoid (learning from mistakes):** an **API key hard-coded in the source**; host permissions for `http://` and wide wildcards (`*.amazon.com`, `*.imdb.com`); match patterns that don't fit the sites (`*.amazon.com/Prime*`, `*.disney.com`); `innerHTML` with API data.

**What we take:** cache expiry + periodic cleanup with `chrome.alarms` is a sound pattern; badge size as a setting (already in §8.4).

#### hamburgstaller/afterwatch (MIT)

**What:** a different product — a popup that detects the movie/series/episode on the current page and opens discussions/reviews on Reddit, Letterboxd, IMDb or Ekşi Sözlük. Relevant for *how it detects titles* and for its engineering discipline.

**How:**
- Runs **on demand only** (`activeTab` + `scripting`); no host permissions, no background tracking. Very strict extension-page CSP (`connect-src 'none'`).
- Title detection from **page metadata** rather than CSS selectors: JSON-LD (`Movie`, `TVSeries`, `TVEpisode`, `@id` references, `mainEntity`), Open Graph as fallback, and during playback **`navigator.mediaSession.metadata.title`**, a browser API the streaming players fill in themselves.
- "Never invent": an unknown type stays unknown and the user must choose; conflicting signals are shown as conflicts, not silently resolved.
- 168 Node tests with JSON fixtures; `STREAMING.md` documents per platform what was verified live vs only with synthetic fixtures.

**What we take (ideas; MIT):**
- **V2 auto-tracking:** `navigator.mediaSession.metadata` gives the playing title on all three services without site-specific selectors. Combine with `<video>` progress.
- JSON-LD as a stable, selector-free signal (also used by Lwolf12 on Netflix's public pages).
- A `docs/ADAPTERS.md` evidence table per service: which selectors/signals are used, last verified date, verified live vs fixture.
- The "never invent" stance is the same as our honest-matching rule. Good confirmation.

#### jensb89/Netflix-to-Trakt-Import (no license) — key input for V1.1

**What:** Python script that reads `NetflixViewingHistory.csv`, resolves entries via the TMDB API, and posts them to Trakt.

**How it parses the CSV** (cascade of regexes on the `Title` column, first match wins):

| Pattern | Example | Interpreted as |
|---|---|---|
| `(.+): .+ (\d{1,2}): (.*)` | `Breaking Bad: Season 1: Pilot` | show, season 1, episode title |
| `(.+): .+ (\d{1,2}) – .+: (.*)` | `…: Staffel 2 – Teil B: Spanien` | show, season 2 (part) |
| `(.+): \w+: (.+)` | `Show: Miniseries: Episode` | show, season 1 |
| `(.+): (.+): (.+)` | `American Horror Story: Murder House: …` | show, named season |
| `(.+): (.+)` | `Wednesday: Woe What a Week` | **ambiguous**: added as *both* show and movie (`King Arthur: Legend of the Sword` is a film) |
| anything else | `Inception` | movie |

Date format is configurable (default `dd.mm.yy`; varies by account locale), and there is a separate script to "fix" mixed date formats. Episode numbers are found by matching episode titles against TMDB season data; unmatched entries are only written to a log file. Re-running the import posts duplicates.

**Lessons for our CSV import (V1.1):**
- The season word is **localised** (`Season`, `Seizoen`, `Saison`, `Staffel`). Match "word + number" generically, as the regex above does.
- Detect the **date format automatically** from all rows (e.g. a first field > 12 means day-first) and show it in the import preview so the user can correct it.
- Resolve the `X: Y` ambiguity **against the IMDb data** (does `X` exist as a series? does `X: Y` exist as a movie?) instead of guessing, and mark it `IMDb ?` when still unclear.
- For V1 we only need *show-level* watched status, so we don't need episode-number matching (and no TMDB dependency).
- Make import **idempotent** (dedupe on normalised title + date) and show an **import preview**: matched / uncertain / unmatched, before anything is written.

#### RileyXX/IMDb-Trakt-Syncer (MIT) + Moodyzoo Docker fork (MIT)

**What:** two-way sync of ratings, watchlist, reviews and history between IMDb and Trakt. The Docker fork only adds a container and env-var credentials; it is a year behind upstream.

**How:** IMDb has **no public user API**, so it drives a real Chrome with **Selenium**, logs in with the user's IMDb password (stored in plaintext `credentials.txt`) and clicks IMDb's own CSV export buttons. Trakt via OAuth (out-of-band redirect + refresh token). HTTP helper retries on 429/5xx and respects `Retry-After`. "Existing items are not overwritten."

**Lessons:**
- For a later "IMDb ratings/watchlist import", **don't scrape and never ask for an IMDb password**. Let the user export their own CSV from IMDb and drop the file in the dashboard. The `Const` column is the `tconst`, so the match is exact.
- Merge rule "never overwrite existing user data" matches §7.2.
- When Trakt sync arrives: respect `Retry-After`, refresh tokens automatically.

#### RileyXX/TMDB-Trakt-Syncer (MIT)

Same structure as the IMDb syncer, but TMDB has a real API (`/3/account`, `/watchlist`, `/rating`) so no browser automation is needed. Only relevant if TMDB becomes a provider (V2.3).

#### scottia/IMDb-Trakt-TMDb-Sync (MIT)

**What:** Go tool (fork of cecobask/imdb-trakt-sync) that syncs IMDb → Trakt and TMDb one way, run on a schedule from a **private** GitHub Actions repo.

**How:** explicit **sync modes**: `dry-run` (report only), `add-only` (default; never removes), `full` (reconcile, may remove). A persistent state file is the baseline and each run computes a diff (`Add` / `Remove`). IMDb auth via a copied browser cookie. Secrets via env vars, never in the config file.

**Lessons:**
- The README states that **creating a Trakt API app requires Trakt VIP**. *Checked 2026-11-22:* this was true temporarily (about July–October 2026); Trakt's API policy (updated 2026-10-20) now says VIP is not required (§15.1). It shows how quickly a third-party API's terms can change.
- `dry-run` → `add-only` → `full` is a good model for our own imports: a preview first, merge by default, destructive replace only on explicit request.

#### MichelleFindlay/box-office-of-one (GPL-3.0)

**What:** a single-page personal Trakt dashboard in plain PHP with flat-file caching: now watching, top shows/movies per period, genre breakdown, lifetime stats, insight widgets.

**How / ideas for our V1.5 statistics dashboard:**
- Full history cached locally; stats are computed from the local snapshot, not live API calls. Same idea as our local-first approach.
- **Genres weighted by minutes watched**, so one film doesn't count the same as a 60-episode binge.
- Fun widgets: *Watch Clock* (24-hour radial chart of when you press play), *Weekly Rhythm*, *Time Watched* converted into relatable units.
- Real calendar periods (this week = since Monday, etc.).
- Data sources worth knowing: TMDB `/watch/providers` (data from JustWatch, needs attribution) for "where to stream"; **Wikidata** (free, no key) for awards.

GPL-3 → ideas only, no code.

#### rushilbh27/netflix-imdb — "NoFluff" (MIT, added 2026-12-05)

**What:** Netflix-only overlay (IMDb + RT + Metacritic via the user's own OMDb key) plus an unrelated intro/ad skipper. Updated the day it was read, so its Netflix selectors are current.

**How:**

- **All Netflix-specific strings in one `SELECTORS` object.** Cards are found through routing links (`a[href*="/watch/"], a[href*="jbv="]`) and `data-uia` hooks (`previewModal--container`, `videoMetadata--container`), then climbed to the card container. Title chain: `img[alt]` → link `aria-label` → `.fallback-text` → `[data-uia*="title"]`.
- `isPlausibleTitle()` rejects page controls and numbers that look like titles ("Play", "98% Match", "7.8/10", "37,944 votes") but allows numeric titles (1883, 24, 9-1-1).
- **Never reads its own output**: everything it injects matches an `OWN` selector, and the observer ignores mutations inside it. A past bug re-queried its own score chip as a show name and looped.
- Matching: strip "Season N", query with year, retry without; Dice bigram similarity **< 0.6 → `?`** linking to an IMDb search. Same stance as our `IMDb ?`, but by title string, not id.
- **Break-handling workflow:** logs "Found 0 title cards on a browse page" when a browse page yields nothing; debug flag via `localStorage`; GitHub issue templates `dom-break` (asks for the card's `outerHTML`) and `wrong-rating`.
- `dev/mock-netflix.html` + `dev/stub-chrome.js`: a fake Netflix page with **fictional titles** and a stubbed `chrome.*`, so the UI can be developed without an account.

**What we take (MIT, ideas):**

- Netflix adapter starting hypothesis: link hrefs + `data-uia`, one selector table, a logged "0 cards" health warning. These are **unverified** until we have a Netflix fixture (see `docs/ADAPTERS.md`).
- A mock Netflix page with fictional titles would unblock Netflix work and UI tests while there is no login.
- The `isPlausibleTitle` idea, and an explicit "own nodes" guard in every adapter (our shadow-root badges help, but check the observer doesn't react to them).
- A dev-only debug flag and a `dom-break` issue template asking for card HTML.

**What we skip:** the skipper (out of scope), the `debugger` permission it needs, the user-supplied OMDb key.

#### anubhav16/netflix-imdb-ratings (no license file) and IMDBuddy (MIT)

**anubhav16:** OMDb badges plus a top-bar rating filter (5+ … 8.5+) that hides tiles and collapses rows, and a Vercel/Postgres analytics backend (the opposite of our privacy promise). Row filtering is already rejected in §5. **Only useful detail:** Netflix tile selectors that **exclude Top 10 "ranking" tiles** (`.slider-item:not(.ranking-item)`, `[data-uia="ptrack-content"]:not([data-uia*="ranking"])`) and a search-results variant (`data-uia="search-gallery-video-card"`, `data-testid="hit-title"`). Top 10 tiles carry a big rank number and need their own handling in the Netflix adapter. Ideas only.

**IMDBuddy:** title-string matching through IMDb's undocumented suggestion endpoint plus Stremio's Cinemeta, one network call per title. Nothing to take; it confirms the "every title leaves the browser" pattern we avoid. Its privacy policy is a decent template for ours.

#### trakt-tools/universal-trakt-scrobbler, read through SYNCIO-companion (MIT)

Re-analysed 2026-12-05 via the maintained fork (SYNCIO adds a Stremio service; JustAuramo's fork is a 2022 minified build with nothing to read). One folder per service (`Api`, `Parser`, `Service` files) with `hasScrobbler` / `hasSync` flags, close to our adapter split. Relevant for **V2 auto-tracking and history sync**:

| Service        | Playback ("now watching")                                                                                                                                                                 | History                                                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Netflix**    | Injected **page-world** script reads `netflix.appContext.state.playerApp.getState().videoPlayer.playbackStateBySessionId` → `{videoId, currentTime, duration, paused}`                    | Logged-in call to Netflix's internal `viewingActivity` (falcor `pathEvaluator`); items have `movieID`, `bookmark`, `duration`. They had to add a fallback when Netflix removed the bulk endpoint: it breaks often |
| **Prime Video** | DOM/URL based                                                                                                                                                                             | `getWatchHistorySettingsPage` → widget `watch-history`, ids are `gti`; territory from `GetAppStartupConfig`                                                                                                   |
| **Disney+**    | URL `/play/<uuid>`; `progress-bar` custom element → shadow root `.progress-bar__thumb` `aria-valuenow / aria-valuemax`; `toggle-play-pause` shadow button class tells paused              | None (scrobble only)                                                                                                                                                                                          |

**What we take:**

- **Netflix `videoId` is the same number as `/watch/<id>` and Wikidata P1874**, so V2 playback can feed straight into our `service:serviceId` key without any title matching. It needs a `world: 'MAIN'` script (content scripts can't see `window.netflix`).
- The internal history endpoints (Netflix, Prime) work but are the fragile route and need the user's session. This supports keeping **CSV import (V1.1) as the stable path** and treating live history as optional later.
- Disney+ progress via the `progress-bar` element is a candidate for V2 _Watching_ (we use detail-page progress now, which is enough for V1). Their title/episode parsing from `.title-field` / `.subtitle-field` text is locale-dependent ("S1: afl. 6"), so we keep using Disney's own data instead.
- UTS also lists **regional services** (Streamz, VTM GO, VRT MAX, GoPlay) as scrobble-only. Not V1 scope; worth knowing if services are added later.

**Home Assistant integration (MIT):** it only says Netflix/Prime/Disney+ "do not expose metadata" to Home Assistant media players. That is about HA, not browser extensions, so it is not relevant.

### 6.3 Cross-cutting lessons → how Worth The Watch improves

| Theme | What the others do | What we do |
|---|---|---|
| **Data source** | 5 of 6 overlays send every title to OMDb (shared or personal key, 1,000/day). Only Lwolf12 is local | Local IMDb dataset only. No title ever leaves the browser. No API key needed |
| **Match key** | Title string (+ sometimes kind/year) | `service:serviceId` → `tconst`. A Netflix id is never re-matched, and the same title in another row reuses it |
| **Ambiguity** | Guess: "most votes wins" (Lwolf12) or "newest wins" (Rating Watch) or OMDb's first hit | Confidence score; below threshold → `IMDb ?`; user can fix. Title variants (stripped suffixes) lower confidence |
| **User corrections** | None in the analysed repos (only FlixMonkey has it) | Edit match on badge, stored as user data, survives dataset rebuilds |
| **Watched status** | None of the overlays have it | Core feature, local, with CSV import |
| **Dataset refresh** | Lwolf12: A/B flip + weekly 9 MB ratings pass + monthly full rebuild | A/B flip adopted; **weekly full rebuild instead** of the two speeds (2026-11-28, §7.4): without Lwolf12's OMDb fallback, new releases would stay unrated for weeks |
| **Lazy lookups** | Lwolf12: `IntersectionObserver`; others scan everything on every mutation | `IntersectionObserver` + in-flight de-dupe + batching |
| **Badge rendering** | Global CSS + inserted nodes; Rating Watch uses CSS `attr()` | Shadow-root badge (isolated styles); test `attr()` as a fallback |
| **Selectors** | CSS classes (break often) vs `data-uia`/`aria-label`/JSON-LD (stable) | Prefer ids, `data-*`, ARIA, JSON-LD, site API data; never hashed classes. Record per adapter in `docs/ADAPTERS.md` |
| **Permissions** | From empty (Rating Watch) to `http://` wildcards (ScrollRate) | Only the streaming hosts + `datasets.imdbws.com`; no `tabs`; strict CSP on extension pages |
| **Security** | Hard-coded API key (ScrollRate), `innerHTML` with external data | No secrets in the repo; DOM APIs / Vue templates only; lint rule against `innerHTML` |
| **Code quality** | Plain JS, big files, no types (all of them) | TypeScript, small modules, typed messages, Vitest + fixtures |
| **Imports** | Selenium + passwords (IMDb syncers), non-idempotent CSV import | User-provided export files only; preview → merge; idempotent; never overwrite user data |
| **Docs** | Lwolf12/AfterWatch: thorough but dense | Short README + architecture diagram; details in `docs/` |

**Net result:** the parts that work (local dataset pipeline, stable selectors, lazy lookups) are proven by Lwolf12. Our improvements are in **match correctness** (service-ID key, confidence, `IMDb ?`, user fix), **watched status**, and **code quality** (TypeScript, tests, small adapters).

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
// Stored as SORTED CHUNKS (~1,000 entries per record), not one record per title:
// per-record writes are the bottleneck (§7.4 benchmark). Logical shape per entry:
titles:   { tconst, type, primaryTitle, originalTitle, startYear, endYear, runtimeMinutes, genres }
ratings:  { tconst, averageRating, numVotes }
titleIndex: { normalisedTitle → tconst[] }   // chunked by normalised title
idMap:    { key: `${service}:${serviceId}`, tconst }   // Wikidata bulk mapping, also rebuildable
akas:     { tconst, title, region }          // later; keep only BE, NL, FR, US, GB + original

// User data (NEVER touched by a dataset rebuild)
// Built 2026-11-28 (wtw-user version 2) as the user's match FIXES only; automatic
// matches are not stored (they are recomputed and cached in memory).
matches: {
  key: `${service}:${type}:${normalizedTitle}`,   // same title = same fix (all rows, all seasons)
  service, type?, title, rawTitle,
  tconst: string | null,         // null = "not on IMDb": no badge
  source: 'user',
  serviceIds: string[],          // tiles it was set from (diagnostics)
  createdAt: number,
  updatedAt: number,
}
profiles: { id, name, createdAt }   // viewer profiles ("Who's watching?"); later: linked streaming profile ids
watched: {
  key: `${profileId}:${tconst}`,
  profileId, tconst,
  status: 'watching' | 'watched' | 'not_interested',   // no record = no status
  service?, serviceId?,
  watchedAt, updatedAt,
  source: 'manual' | 'csv' | 'progressBar' | 'auto' | 'sync',  // 'manual' always wins over automatic sources
}
watchlist: { key, profileId, tconst, title, year, kind, addedAt, source, service?, serviceId?, url? }
settings:  { ... }               // see §8.4
```

The diagnostic match fields (`matchMethod`, `titleMatched`, `yearMatched`) explain *why* a candidate was picked, which makes wrong matches easy to debug. They describe the matching process only — no personal data.

**Statuses across tabs (built 2026-11-28):** content scripts can't open the extension's IndexedDB, so they ask the background (`status:get` / `status:set`), which picks the active profile itself. After every write the background bumps `local:watchedRevision` in `chrome.storage`; every open tab watches that number and re-reads its statuses. Cross-tab updates without a `tabs` permission or a broadcast. The rule "`manual` always wins" is enforced in `setStatus` (`src/db/user.ts`), so later automatic sources can't downgrade a status.

### 7.2 Keep IMDb data and user data separate

- IMDb stores and user stores live in **separate object stores** (or separate databases), so a dataset refresh can never overwrite watched history or manual corrections.
- **Schema versioning + migrations** from day one (`onupgradeneeded` with explicit version steps).
- Migrations must preserve existing watched data; test them.
- **JSON export/import** with a version field; validate imports, handle duplicates/conflicts (e.g. keep newest, never downgrade `source: 'user'`).
- **Recovery path:** automatic backup snapshot before a migration or import; restore option in the dashboard.

#### Backup plan (export / import) — planned 2026-11-28, **deferred**

**Not now, but no longer blocked** (the watchlist was built 2026-12-07; a backup must include its table, as well as `watched` and `matches`). A backup format written before then would need migrating itself. Low priority: switching browser or PC is rare, and the Prime history import already rebuilds most statuses (only manual ones would be lost).

**What goes in the file** (user data only; everything else can be rebuilt):

| Data | Where now | In the backup |
|---|---|---|
| Viewer profiles | `wtw-user` → `profiles` | Yes |
| Statuses | `wtw-user` → `watched` (per profile, per IMDb id: status, source, dates, service + service id) | Yes, all fields: `source` keeps "manual always wins" working after a restore |
| Settings | `chrome.storage.local` → `settings` | Yes |
| Active profile | `chrome.storage.local` → `activeProfile` | Yes (so the same person is selected after a restore) |
| Match corrections | `wtw-user` → `matches` *(not built yet)* | Yes, when it exists |
| Watchlist | `wtw-user` DB, `watchlist` table (per viewer profile) | Built 2026-12-07 |
| "Seen in catalog", new-season state | *(not built yet)* | Decide when each is built |
| IMDb data | `wtw-imdb` | **No**: public, ~300 MB, rebuilt with one click |
| Caches, build status, `watchedRevision` | memory / `chrome.storage.local` | **No**: runtime state |

**File format:** one JSON file, `worth-the-watch-backup-<date>.json`, with a header: `{ app: "worth-the-watch", backupFormat: 1, exportedAt, extensionVersion, userDbVersion }`, then one array per store. A `backupFormat` of its own (separate from the Dexie version) so an old backup can be read by a newer extension: each format bump gets an upgrade step, tested like the database migrations.

**Import rules:**
1. Validate the whole file first (Zod schema per `backupFormat`); refuse anything malformed, with a clear message. Never trust the file: it may be edited or from someone else.
2. **Preview** before writing: "312 statuses (290 new, 18 differ, 4 same), 2 profiles, settings".
3. **Merge, don't replace** (default): per profile + IMDb id, the same rules as live writes (`setStatus`): a manual status beats an automatic one; between two of the same kind, the newest `updatedAt` wins. Profiles matched by id; a profile only in the file is added. Option "replace everything" for a clean restore (asks for confirmation).
4. **Snapshot first:** before importing, export the current data automatically (kept locally, "undo import" in the dashboard).
5. Idempotent: importing the same file twice changes nothing.

**Where:** dashboard → Data management: "Export backup" (download, no permission needed) and "Import backup" (file picker). Mention in the privacy text that the file contains your viewing history.

**Later, on top of the same format:** automatic sync (`chrome.storage.sync` or Simkl/Trakt, see the Later table) can reuse the merge rules; the backup file stays the manual fallback.

### 7.3 Title matching strategy

**Technical priority #1: matching must be reliable.** A polished UI showing the wrong rating destroys trust.

1. **Service ID cache first** (`netflix:80057281 → tt0903747`). Once matched, never search again.
   - Then the **Wikidata `idMap`** (exact, if the title is in it).
2. **Normalise** title: lowercase, strip accents/punctuation, remove `: Season 1`, `(Dutch)`, etc.
3. **Candidate search** in `primaryTitle`, `originalTitle` and `akas` (regions BE/NL/FR first).
4. **Score candidates**: exact title > aka match; year ±1; type (movie vs tvSeries); more votes as tie-breaker.
5. **Confidence threshold**: below threshold → show `IMDb ?` (never a wrong score).
6. **User override** (built 2026-11-28): in the hover card, confirm a guess ("Yes, that's it"), paste the right IMDb link, or mark "Not on IMDb". Stored per service + type + cleaned title, checked before the matcher (`src/background/match-fixes.ts`); undo from the card or the dashboard's "Your match fixes".

### 7.4 IMDb dataset: size, filtering, terms

The full dumps are ~280 MB → first-run friction. Plan:

1. List the exact fields the matcher and badge need; drop everything else.
2. Filter irrelevant records (episodes, video games, very obscure titles) — but **don't filter too aggressively**: a high minimum-vote cut-off excludes new and niche titles. Start low (e.g. ≥5–25 votes) and measure.
3. Keep title, aliases (selected regions), year, type and rating.
4. Build indexes for the matching queries (normalised title → tconst).
5. Download, parse and build in a worker (offscreen document), streaming the `.tsv.gz` rather than loading it all in memory.
   - **Storage layout: sorted chunks** (decided after the benchmark below). Sort entries by key (tconst number, or normalised title for the index), store ~1,000 per record as typed arrays / packed arrays, keyed by the chunk's first key. Lookup = "last chunk with first key ≤ wanted key" (one IndexedDB query, `Dexie: where(key).belowOrEqual(x).reverse().first()`) + binary search inside the chunk. Cache recently used chunks in memory.

   **Write benchmark** (Opera GX 139, `title.ratings.tsv.gz`, 1,735,239 rows; parse ≈ 1 s in every run):

   | Layout | Records | Write time | Lookup |
   |---|---|---|---|
   | 1 record/title, objects, default durability | 1,735,239 | 131 s | — |
   | 1 record/title, small arrays, relaxed durability | 1,735,239 | 154 s | 0.39 ms |
   | 1 record/title, only ≥25 votes | 903,628 | 84 s | — |
   | Grouped by id range (~45 titles/record) | 38,847 | 20 s | 0.69 ms |

   Conclusions: the cost is **per record** (~0.1 ms) plus per byte; relaxed durability doesn't help; lookups are fast in every layout. Fewer, bigger records + filtering is the way. Re-measure the real build (progress UI shows timings). GX Control (Opera GX's CPU/RAM limiter) may slow builds; mention in troubleshooting.

   **Real files, measured in Node** (2026-11-22, `WTW_REAL_DATA=1 pnpm test dataset-real`, `DATASET_MIN_VOTES = 10`):

   | | |
   |---|---|
   | Ratings rows / kept (≥10 votes) | 1,735,239 / 1,444,067 (most are episodes) |
   | Basics rows read | 12,991,057 |
   | **Titles kept** (films, series, specials, direct-to-video; no episodes/adult; shorts ≥100 votes) | **572,346** (125,728 series) |
   | Records to write | 573 title chunks + 584 index chunks (583,992 normalised keys) |
   | Time (download + parse) | ratings ~5 s, basics ~40 s, building chunks ~10 s |
   | Live memory | 206 MB (was 1.1 GB before copying kept strings out of the network chunks; see `detach()` in `src/dataset/collect.ts`) |

   **Real build in the extension** (Opera GX 139, 2026-11-22): **572,346 titles in 24 s** total (download + parse + chunk + write), vs. 131 s for one-record-per-row in the spike.

   **The worker is a WXT unlisted script** (`src/entrypoints/dataset-worker.ts` → `/dataset-worker.js`), started with `runtime.getURL`. A `new Worker(new URL(…, import.meta.url))` breaks in `pnpm dev`, where page scripts come from the dev server (`localhost:3000`) and a Worker must have the page's own origin.

   **The IMDb host permission is required, not optional:** `datasets.imdbws.com` sends no CORS headers, so only an extension context with `host_permissions` for it may download the files.
6. Show download/build progress; handle failures and interrupted downloads (retry, resume where possible).
   - **A/B stores** (from Lwolf12, §6.2): build into the inactive store, then flip a single pointer, so lookups never see a half-built DB and a cancelled build changes nothing.
   - **Refresh (decided 2026-11-28): a full rebuild once a week**, automatically (`src/background/dataset-refresh.ts`). Weighed against the brief's two speeds (weekly 9 MB ratings pass + monthly full rebuild, from Lwolf12): that saves bandwidth (~0.3 vs ~1.2 GB a month), but new releases on the streaming sites would stay unrated until the next full rebuild (Lwolf12 covers that gap with OMDb, we have no such source) and it needs a separate ratings store. An alarm checks every 6 hours what is due (`refreshPlan`, shared with the dashboard): never before the user's first manual download; at once when the data format changed or the episodes are missing in tracking mode; otherwise 7 days after the last build (setting: weekly / monthly / only manually). Failed or cancelled automatic attempts wait 1 h, 6 h, then 24 h. Skips connections that report data saving. The old data stays live during the build (A/B slots).
   - **Two-stage first build:** make titles/ratings live before optional extras (AKAs), so badges appear sooner.
7. **Verify IMDb's current dataset terms** before deciding how data is downloaded, stored or distributed. Downloading in each user's browser doesn't automatically settle every licensing question.

### 7.5 Watched tracking strategy

| Phase | Method | Notes |
|---|---|---|
| V1 | Manual toggle on tile/badge | Works on all services, zero risk |
| V1 | Prime Video watch-history page reader | User opens Prime's watch history; the content script reads the listed titles (with ASINs/links) and offers an import preview. *Verify the page's URL and layout* |
| V1 (with Netflix adapter) | Netflix viewing activity CSV import | Netflix → Account → Profile → Viewing activity → Download all. Parse `Title, Date`; series rows look like `Show: Season X: Episode`, with the season word localised (`Seizoen`, `Saison`, `Staffel`). Auto-detect the date format. Resolve `X: Y` (show or film?) against IMDb data. Idempotent, with a preview (matched / uncertain / unmatched) before writing. See jensb89 in §6.2. An imported row means "started", not necessarily "finished" |
| V1 | Statuses: Watching / Watched / Not interested | Series with some seasons watched = Watching. Not interested dims like Watched |
| V1 | Auto *Watching* from "Continue watching" progress bars (Prime first, then the others) | Read-only DOM signal; never downgrades a manual status |
| V2 | Auto: watch page + `<video>` progress ≥ 90% | All three use HTML5 `<video>`; read `currentTime / duration`. Seenr proves this works (92%). Get the playing title from `navigator.mediaSession.metadata` (selector-free, see AfterWatch in §6.2) |
| V2 | Sync (import + optional push): Simkl or Trakt, decided at V2 | Simkl: PKCE, no secret in the extension. Trakt: check auth without a client secret. Respect `Retry-After` and rate limits (§15.1) |
| Later | Simkl / IMDb list import | IMDb: user uploads their own ratings/watchlist CSV export (`Const` = `tconst`, exact match). Never scrape or ask for an IMDb password |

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

**Decided 2026-11-22** after a hands-on trial of both build options (§9.1).

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript 6.0 (strict) | Type safety for adapters, messages and data model. Not 7.0 yet: `vue-tsc` and `typescript-eslint` don't support it |
| Extension | Manifest V3 | Required for Chrome Web Store; works in Opera GX |
| Build | **WXT 0.21** (exact version pinned) + `@wxt-dev/module-vue`; `srcDir: 'src'`, **auto-imports off** (`imports: false`) | Built-ins we need (shadow-root UI, `injectScript`, storage migrations, i18n, test fakes, zip, Firefox later). Explicit imports keep the code readable |
| Popup / dashboard / onboarding | Vue 3 + `vue-router` (hash history) for the dashboard; composables, Pinia only if needed | Known stack |
| Tile badge | **Plain TypeScript** DOM in a shadow root | Hundreds of tiles; a Vue app per tile is too heavy |
| Hover card | **One** card in one shadow root on `document.body`, repositioned per badge; **plain TypeScript DOM** (changed 2026-11-28: was "one Vue app") | Single instance, not clipped by the tile rows. Plain DOM keeps Vue (~60 kB) out of the content script; the card is small enough to not need it |
| Styling | Plain CSS + custom properties; scoped CSS in SFCs | Shadow roots need their own CSS; no Tailwind in content scripts |
| IMDb data + user data | IndexedDB via **Dexie 4**, two separate databases (`wtw-imdb` rebuildable, `wtw-user` with migrations) | Declarative versions + upgrade functions, fast `bulkPut`, `liveQuery` for the dashboard |
| Settings | WXT storage items on `chrome.storage.local` (`defineItem` with `version` + `migrations`) | Small data, change events in every context |
| Messaging | `@webext-core/messaging` | Typed protocol between content script, background and pages |
| Dataset pipeline | `fetch` + `DecompressionStream('gzip')` + `TextDecoderStream` + own TSV line parser, in a Web Worker inside an offscreen document | Streams instead of loading ~280 MB in memory; no dependencies |
| Netflix CSV | Papa Parse 5 | Quotes, encodings, streaming |
| Validation | Zod 4 | JSON backups, CSV rows, message payloads at the edges |
| i18n | `@wxt-dev/i18n` (on top of `chrome.i18n`), **English only for now** (2026-11-28) | Strings in `en.yml`, numbers/dates in `UI_LOCALE`; another language = one more yml file. No in-app switch (would need vue-i18n) |
| Unit tests | Vitest + `WxtVitest` plugin + `fakeBrowser`; happy-dom for adapter fixtures; `fake-indexeddb` for DB + migration tests | Catch selector breakage and data loss |
| E2E (later) | Playwright loading the unpacked build in Chromium | When there's a flow worth automating |
| Lint / format | ESLint 9 flat config + `typescript-eslint` + `eslint-plugin-vue` + `eslint-plugin-no-unsanitized`; Prettier; `vue-tsc` type check | `no-unsanitized` blocks `innerHTML` with external data (§6.2 ScrollRate) |
| Package manager | pnpm 11 (pinned in `packageManager`; Node 24.8's corepack can't run pnpm 12 yet) | |
| Runtime | Node ≥ 22 (WXT 0.21 minimum) | Dev machine has Node 24 |
| CI | GitHub Actions: type check → lint → test → build; on tag: `wxt zip` → GitHub Release | Download link for friends |
| License | **MIT** | Allows reusing MIT reference code with attribution (§6) |

Runtime dependencies stay small: `vue`, `vue-router`, `dexie`, `@webext-core/messaging`, `papaparse`, `zod`, `@wxt-dev/i18n`.

**Verify early:** Opera GX support for the `offscreen` API (prototype spike before the dataset pipeline).

### 9.1 Build tool comparison (trial, 2026-11-22)

Same minimal extension (background, content script, Vue popup) built with both:

| | WXT 0.21.5 | Vite 8 + CRXJS 3.0 |
|---|---|---|
| Setup | 1 command (`wxt init -t vue`) | ~8 hand-written files |
| `node_modules` | 174 MB | 101 MB |
| Production build | ~1.2 s | ~0.4 s |
| Content script "hello world" | 3.4 kB (WXT runtime) | 0.04 kB |
| Manifest | Generated from entrypoints | Hand-written (`defineManifest`) |
| Shadow-root UI, main-world inject, storage migrations, i18n, browser fakes for tests, zip/submit, Firefox | Built in | DIY |
| Dev reload | HMR for pages; content scripts reload | HMR incl. content scripts |
| Risk | Pre-1.0: breaking changes in minor versions → pin and upgrade deliberately | Nearly archived in 2025; new maintainers since, v3.0 Sept 2026 |

**Chosen: WXT.** Plain Vite would teach more MV3 internals, but we'd hand-write about six things WXT provides. The generated `.output/chrome-mv3/manifest.json` stays readable for learning.

---

## 10. Proposed folder structure

WXT conventions: everything in `src/entrypoints/` becomes a part of the manifest (background, content scripts, pages); everything else is ordinary modules.

```
worth-the-watch/
├─ wxt.config.ts                # manifest fields, permissions, modules, srcDir, imports: false
├─ src/
│  ├─ entrypoints/
│  │  ├─ background.ts          # message router, alarms (dataset refresh)
│  │  ├─ prime.content.ts       # matches primevideo.com → runs shared content code with the Prime adapter
│  │  ├─ netflix.content.ts     # same for netflix.com
│  │  ├─ popup/                 # Vue: viewer profile, counts, dataset status, quick links
│  │  ├─ options/               # Vue dashboard (vue-router): settings, history, import, backup, credits
│  │  ├─ onboarding/            # Vue first-run page: mode choice (later; the dashboard has the build card)
│  │  ├─ offscreen/             # hidden page (chrome.offscreen) that starts the build worker
│  │  └─ dataset-worker.ts      # unlisted script → /dataset-worker.js, run as a Web Worker
│  ├─ background/
│  │  ├─ dataset-build.ts       # opens/closes offscreen doc, records build status
│  │  ├─ lookup.ts              # tiles → matcher + IMDb DB (+ result cache)
│  │  └─ watched.ts             # statuses per viewer profile
│  ├─ matching/
│  │  └─ match.ts               # tile → IMDb title: variants, filters, confidence, diagnostics (pure)
│  ├─ dataset/                  # the IMDb dataset build (runs in the worker)
│  │  ├─ imdb-files.ts          # file names + line parsers
│  │  ├─ model.ts               # kept title types, genres, DATASET_FORMAT / MIN_VOTES
│  │  ├─ lines.ts               # gunzip + streaming line batches
│  │  ├─ collect.ts             # ratings pass + titles pass (filter, join)
│  │  ├─ chunks.ts              # sorted-chunk format + binary search
│  │  ├─ build.ts               # the whole build, start to finish
│  │  └─ worker.ts              # worker message handling (start/cancel/progress)
│  ├─ db/
│  │  ├─ imdb.ts                # Dexie: IMDb data (A/B slots, chunk lookups) — rebuildable
│  │  ├─ user.ts                # Dexie: matches, watched, profiles — versioned migrations
│  │  └─ backup.ts              # JSON export/import + Zod validation
│  ├─ content/
│  │  ├─ run.ts                 # shared content entry: takes an adapter, starts watcher
│  │  ├─ watcher.ts             # MutationObserver + IntersectionObserver, batching, de-dupe
│  │  ├─ badge.ts               # plain-TS shadow-root badge
│  │  ├─ hover-card/            # one Vue app in a shadow root
│  │  └─ adapters/
│  │     ├─ types.ts            # SiteAdapter interface
│  │     ├─ netflix.ts
│  │     ├─ prime.ts
│  │     └─ disney.ts
│  ├─ injected/                 # main-world scripts (fetch hooks) via injectScript, if needed
│  ├─ shared/
│  │  ├─ normalize.ts           # title normalisation
│  │  ├─ messaging.ts           # @webext-core/messaging protocol (typed)
│  │  └─ settings.ts            # WXT storage items (version + migrations)
│  ├─ composables/              # Vue composables (useSettings, …)
│  ├─ assets/                   # shared CSS for extension pages
│  └─ locales/
│     ├─ en.yml
│     └─ nl.yml
├─ tests/
│  ├─ fixtures/                 # saved HTML snapshots per site, sample CSV/TSV
│  └─ *.test.ts                 # tile discovery, title extraction, matching, CSV import, migrations
├─ docs/
│  ├─ PROJECT.md                # this file
│  ├─ ADAPTERS.md               # per-service selectors/signals + last verified (§6.2 AfterWatch)
│  └─ sketches/                 # badge, popup, dashboard wireframes
├─ PRIVACY.md
├─ LICENSE                      # MIT
└─ README.md
```

Disney+ gets its own `disney.content.ts` entrypoint when its adapter is built.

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
| **V1.0** | IMDb ratings + vote counts, `IMDb ?`, hover card (genres, runtime), manual statuses — **Prime Video** | Essential |
| **V1.1** | Prime watch-history import, manual match correction, JSON backup/export, Wikidata ID mapping, auto *Watching* | High |
| **V1.2** | Disney+ adapter | High |
| **V1.3** | Netflix adapter + Netflix CSV import | High |
| **V1.4** | Watchlist (done 2026-12-07) + configurable interface (full settings, not built) | High |
| **V1.5** | Statistics dashboard | Medium |
| **V2.0** | Automatic watched tracking (playback) + episode progress | High |
| **V2.1** | Sync, opt-in (Simkl or Trakt — decide then) | Medium |
| **V2.2** | Random title picker | Medium |
| **V2.3** | Opt-in RT + Metacritic via OMDb; evaluate TMDB/MDBList | Medium |
| **V3.0** | Recommendations, streaming availability | Later |

### Checklists

**V0 — Setup (½–1 day)**
- [x] Create GitHub repo (`origin` = github.com/Wout-1212/worth-the-watch)
- [x] License: MIT (`LICENSE` added)
- [x] Try WXT and plain Vite briefly, decide → WXT (§9.1)
- [x] Spike: Opera GX supports `offscreen` + worker — **pass** (2026-11-22, Opera GX 139 / Chromium 155, `prototype/offscreen-spike`): offscreen doc, worker, streaming fetch + gunzip, IndexedDB all work. But 1.7M one-record-per-row writes took **131 s** (parse < 1 s). Write benchmark → **sorted-chunk layout** (§7.4)
- [x] Scaffold WXT + TS + Vue (popup, options), i18n (en; Dutch dropped 2026-11-28) — onboarding page comes with the dataset build
- [x] Load unpacked in Opera GX: `opera://extensions` → Developer mode → Load unpacked `.output/chrome-mv3-dev`
- [x] ESLint, Prettier, Vitest, basic CI (`.github/workflows/ci.yml`)
- [x] Verify IMDb dataset terms (2026-11-28, see §15.3 "IMDb terms as read"): personal, non-commercial use; local copies allowed; attribution required; IMDb may withdraw permission any time; don't suggest the product is IMDb's
- [x] ~~Sketch badge, popup and dashboard~~ → replaced by building and testing them directly on Prime

**V1.0 — Prime Video ratings + watched (week 1–2)**
- [x] Fixture cleaner (`pnpm fixture:clean`) + cleaned Prime home page; *still to save: category, search, detail page*
- [x] IMDb dataset download + IndexedDB build in offscreen worker, with progress, cancel and manual retry (dashboard card) — **first real run in Opera GX: 572,346 titles in 24 s** (2026-11-22); **automatic weekly refresh with retry (2026-11-28)**: alarm every 6 h, `refreshPlan`, setting weekly / monthly / manual, "updated … ago · next update in …" in dashboard and popup
- [x] Schema v1 with separate IMDb / user stores: `wtw-imdb` (rebuildable) and `wtw-user` (`src/db/user.ts`: profiles, watched; `matches` comes as version 2 with match correction)
- [x] Prime adapter: detect tiles, extract Prime id + title + type + season + progress (`docs/ADAPTERS.md`); page watcher for rows that load while scrolling still to do
- [x] Matcher with confidence, diagnostics, `IMDb ?` fallback (`src/matching/match.ts`): title variants (alt title, part before `:`, credit prefix, leading "The") at lower confidence; type and year filters (series: year within the run); vote-ratio confidence; low-vote guards. On 335 real Prime tiles: **301 confident, 16 `IMDb ?`, 18 none**; every confident result reviewed, wrong ones turned into rules (`docs/ADAPTERS.md`)
- [x] Background lookup (`tiles:lookup`, in-memory cache per dataset) + page watcher (MutationObserver, IntersectionObserver, batching, one query per title) — *persistent per-service-id cache comes with the user DB (V1.1, match corrections)*
- [x] Badge: rating + compact votes in a shadow root on the artwork; greyed below min votes; `IMDb ?` when uncertain; click → IMDb page / IMDb search, without opening the tile — **live on Prime (2026-11-22, dev summary): 130 tiles looked up: 120 rated (92%), 5 `IMDb ?`, 5 no match**; no wrong ratings among the 10 checked
- [x] Hover card (`src/content/hover-card.ts`): opens on badge hover (300 ms), one card per page on `document.body`; title, year, type, runtime, genres, votes, status buttons, IMDb link. Uncertain matches: best guess + IMDb search, **no status buttons** (a status must never land on a guessed title). *Unit-tested; live check on Prime still to do*
- [x] Manual statuses (Watching / Watched / Not interested): icon in the badge (▶ ✓ ✕), Watched + Not interested tiles dimmed (`dimWatched` setting); click the active status again to clear it; changes show in every open tab
- [x] Minimal settings: min votes, dim watched on/off, mode (ratings only / ratings + tracking): all three in the dashboard and applied live in open tabs
- [x] ~~Viewer profiles (create, switch in popup)~~ → "your streaming profile" guard (2026-11-28, §5): Prime profile detected by name, remembered as yours on first sight (dashboard: Forget; history page: "This is my profile"); progress bars and history import only on it; panel shows the profile; automatic statuses tagged with it
- [x] First-run onboarding (2026-11-28): welcome page on install (`src/entrypoints/welcome/`): what it does + what's stored where, mode choice, IMDb data download with progress, "All set" with tips; "!" / percentage on the toolbar icon until the data is there; "Set up" in the popup, "Setup guide" in the dashboard
- [x] i18n set up: English only for now (2026-11-28), no hard-coded UI strings
- [ ] **Use it for a week**, note issues

**V1.1 — Data (week 3)**
- [x] Prime watch-history page import (preview, idempotent): panel on `/settings/watch-history` (`src/content/history-import.ts`, reader `src/content/adapters/prime-history.ts`). Page data + a small in-page `fetch` hook for older history (`prime-history-hook.js`); "Load full history" scrolls the page. Films → Watched; series → Watching, or Watched for the ones ticked as finished in the review list (pre-ticked when IMDb says the series ended AND the history covers every season, ≥80% of its episodes: needs the episodes file, `DATASET_FORMAT` 2, tracking mode only); only confident matches; `IMDb ?` / not found are listed and skipped. *Built against the structure described by a public-domain exporter; live check + real fixture still to do*
- [x] Manual match correction: hover card → "Yes, that's it" / "Fix match…" (paste IMDb link, preview, save) / "Not on IMDb"; applies to every tile with the same title, the history import too; undo in the card or the dashboard list. User DB version 2 (`matches`), with an upgrade test
- [ ] JSON export/import with validation + pre-import backup — **deferred** until the user-data schema has settled (plan in §7.2, "Backup plan")
- [x] Wikidata bulk ID mapping — **done for Disney+** (2026-11-28): `src/data/wikidata-disney.json` (2,822 ids, `pnpm wikidata`), used before the matcher with a same-kind guard; **not for Prime** (≈1% coverage, §15.2); Netflix (P1874, 32,845 ids) with its adapter
- [x] Auto *Watching* from Prime "Continue watching" progress bars (any progress > 0 on a confident match; reported once per title per page, `status:auto`). Automatic sources only move a status forward (none → Watching → Watched) and never touch a manual status or Not interested (`setStatus`)

**V1.2 / V1.3 — Disney+, Netflix (weeks 4–5)**
- [x] Disney+ adapter (2026-11-28): no shadow DOM any more; cards `a[data-testid="set-item"]`, title/type/year from Disney+'s own data via a main-world content script at document_start (`world: 'MAIN'`, so `minimum_chrome_version` 111), Disney+-specific title rules, Wikidata id list; 92% confident on the measured titles (`docs/ADAPTERS.md`). Live check pending
- [x] Statuses from detail-page progress, Prime + Disney+ (2026-11-28; Disney+ has no history page): film ≥ 90% → Watched, started → Watching; series: an episode started → Watching, the last season of an ended series fully seen (≥ 90% each, ≥ 80% of IMDb's episodes) → Watched. Automatic rules as always (manual wins, forward only, own profile, confident match). Live check pending
- [ ] Netflix adapter (`data-uia` + `aria-label`) + Netflix CSV import — re-add `src/entrypoints/netflix.content.ts` then (removed 2026-11-28 so the install prompt doesn't ask for Netflix access while the adapter finds nothing; the adapter stub and its test stay)

**Friend build (0.2.0, 2026-11-28)**
- [x] Production ZIP (`pnpm zip`), installed unpacked; `INSTALL.md` (per browser, updating, limits), `PRIVACY.md`
- [x] Placeholder icon (`scripts/make-icons.mjs`: dark square, yellow star; deliberately not IMDb's yellow logo)
- [x] Stable extension id in production builds (`key` from `scripts/make-key.mjs`; private key git-ignored in `keys/`, keep a backup): friends who unzip a new version into another folder keep their data. Dev builds keep their own id
- [x] `minimum_chrome_version: 109` (offscreen + WORKERS); Netflix content script off until its adapter exists
- [ ] Next step for updates without sending ZIPs: a store. Chrome Web Store (one-time fee, can be an unlisted link; Opera GX installs from it too), Edge Add-ons (free), Opera add-ons

**Publishing (when V1.3 is stable)**
- [ ] Ship the maintainer's match fixes with the extension (shared match fixes, step 1 in the Later table)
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
| Sync-service policy changes (Trakt made new apps VIP-only July–Oct 2026, then reverted; deletes apps unused for 30 days) | V2.1 sync could break or become paid | Sync stays optional; local-first works without it; pick the service at V2 and re-check its terms (§15.1) |
| Maintenance burden | Project dies | Small scope, adapters easy to fix, tests |

---

## 13. Immediate next steps

1. ~~Update the project brief with later-feature ideas, separated from V1~~ ✔ (this version)
2. ~~Decide on build tooling~~ ✔ WXT (§9). Next: scaffold the project.
3. Verify IMDb dataset terms and the data-handling approach.
4. Sketch the tile badge, popup and options/dashboard screens.
5. Build the smallest working Netflix prototype.
6. Use it daily before expanding to Prime Video and Disney+.

**Guiding principle:** build a small, reliable first release. Protect the local-first promise, be honest about uncertain matches, and let real usage decide which bigger features deserve to be built next.

---

## 14. Open decisions

- [x] Name: **Worth The Watch** (repo `worth-the-watch`)
- [x] V1 scope (2026-11-22): IMDb only; statuses Watching/Watched/Not interested; auto *Watching* from "Continue watching" progress bars; genres + runtime on hover; Wikidata ID mapping. Sync service decided at V2
- [x] Service order (2026-11-22): **Prime Video → Disney+ → Netflix**
- [x] Audience & context (2026-11-22): built for myself first, friends next, maybe public. No login required. One extension with two modes (ratings only / ratings + tracking). Watched data per viewer profile (streaming accounts are often shared). Localised titles later. JSON backup is enough for now. UI in English + Dutch. Chromecast/TV overlay: not possible
- [ ] Check GitHub + Chrome Web Store for name conflicts before publishing
- [x] Build tool: **WXT** 0.21, pinned, auto-imports off (§9.1)
- [x] Stack (§9): Vue 3 + vue-router, Dexie 4, WXT storage, @webext-core/messaging, Papa Parse, Zod 4, @wxt-dev/i18n (follows browser language), Vitest + fakeBrowser + happy-dom + fake-indexeddb, ESLint + Prettier, pnpm
- [x] License: **MIT**
- [x] Badge design (2026-11-28): compact pill top-left (Prime); hover the badge for the card, click for IMDb; status = icon in the badge + dimmed tile for Watched / Not interested (dimming is a setting)
- [ ] Dataset vote cut-off (start low, measure)
- [ ] Later: optional Laravel backend for a shared match cache — only with a concrete need

---

## 15. Data sources and APIs: possibilities and limitations

Checked on 2026-11-22 against the providers' own pages where possible (marked *unverified* where not). Terms change; re-check before building on a source.

### 15.1 Ratings sources

| Source | What it gives | Access | Limits | Terms that matter | Verdict |
|---|---|---|---|---|---|
| **IMDb datasets** (`datasets.imdbws.com`) | IMDb rating + votes, titles, AKAs, year, type, **runtime, genres**, episodes (seasons/episode numbers) | Plain download, no key | Refreshed daily. Basics + ratings + episodes ≈ 280 MB gzipped; `title.akas` is much larger (Lwolf12 measured ~520 MB) | **Personal, non-commercial use only.** No altering/republishing as a database (except individual personal use), no scraping, permission can be withdrawn. Required credit: *"Information courtesy of IMDb (https://www.imdb.com). Used with permission."* No posters, plots or other sites' ratings | **Core.** Each user downloads their own copy; nothing ships in the repo |
| **OMDb** | IMDb, **Rotten Tomatoes** and **Metacritic** scores, awards, plot, by IMDb ID | Free key (Patreon-linked email), user requests their own | **1,000 requests/day** free; more via Patreon | Content **CC BY-NC 4.0**; terms forbid commercial use and "building a business" on it | **Only realistic route to RT + Metacritic.** Opt-in, user's own key, look up **by `tconst`** (never by title, so no matching errors), only on hover, cache ~30 days |
| **TMDB** | TMDB user score + votes, posters, overview, **watch providers per country** (incl. BE, data from JustWatch), `/find/{imdb_id}` | Free API key | ~40 requests/second (soft, may change); respect HTTP 429 | Free for **non-commercial** use; "commercial if the primary purpose is to create revenue". Attribution text + TMDB logo in About/Credits. JustWatch attribution for provider data | Later: posters in dashboard, "where to stream in your country", optional TMDB score |
| **Trakt** | Community rating; watched history, watchlist, ratings sync | Free API app (needs verified GitHub account). VIP was required temporarily from about July to October 2026, but the policy updated 2026-10-20 says it is not | 500 GET / 5 min per user, 1 POST/s; free accounts: 100K history items, 250 watchlist items (2026 limits; read live from `/users/settings`) | Free incl. commercial; attribution line in About; no redistributing data as a dataset; **apps unused for 30 days are deleted** | Possible V2 sync. Check how to authenticate without shipping a client secret in the extension |
| **Simkl** | Watched sync, ratings, watchlist | Free for non-commercial (and < $150/month revenue) | 10 GET/s, 1 POST/s; **free users 500 requests/day** (AUTH V2, per user) | `client_id` may be public; `client_secret` must never ship; **PKCE flow for extensions** is supported. Tracker apps using Simkl's catalog must offer Simkl sync; visible Simkl branding | **Best fit for V2 sync in an extension** (PKCE, no secret) |
| **MDBList** | Aggregated scores (IMDb, RT, Metacritic, Letterboxd, Trakt, …) | Free key | ~1,000/day *unverified* (site was down during check) | *Unverified*; third-party aggregator | Investigate later as a single "extra scores" source |
| **Rotten Tomatoes** | — | **No public API** (licensed via Fandango, enterprise pricing) | — | Scraping not allowed | Only via OMDb/MDBList |
| **Metacritic** | — | **No public API** | — | — | Only via OMDb/MDBList |
| **Letterboxd** | — | API **by request only**, effectively closed | — | — | No Letterboxd scores. User's own data export can still be *imported* (see 15.2) |
| **TVmaze** (`api.tvmaze.com/schedule/full`) | Air dates of upcoming episodes, with IMDb ids for about half of the shows | Free, no key, CORS open (no permission needed) | ~2 MB compressed, cached 24 h. CC BY-SA: credit on the watchlist page. Full schedule only, matched locally; no per-show requests. **Used since 2026-12-07, opt-in** |

### 15.2 Matching and watched-history sources

**Wikidata coverage (measured 2026-11-28, SPARQL on query.wikidata.org):**

| Service | Wikidata property | Items (with an IMDb id) | Matches our ids? |
|---|---|---|---|
| Prime Video | P14440 "Prime Video ID" (`0P00…`, the `/detail/` id on tiles) | 233 | **3 of 379** ids from the saved Prime pages (<1%) |
| Prime Video | P14462 "Prime Video GTI" (`amzn1.dv.gti.…`, in Prime's page data and watch history) | 3,638 | **3 of 303** GTIs from the saved pages (1%) |
| Prime Video | P8055 "Amazon Prime Video ID" (US ASIN `B0…`) | 1,244 | not the ids primevideo.com uses |
| Disney+ | P7595 movie ID / P7596 series ID (old ids, `2La1zS2K9fXw`) / P13902 browse ID (`entity-<uuid>`, current URLs) | 1,963 / 737 / 2,843 | to check against saved Disney+ pages |
| Netflix | P1874 "Netflix ID" | 32,845 (all items) | likely good; check with the Netflix adapter |

Conclusion: no Wikidata mapping for Prime (the title matcher + user fixes stay the way); build it with the Disney+ / Netflix adapters if their saved pages confirm the coverage.

| Source | Use | Notes |
|---|---|---|
| **Wikidata** (CC0, free SPARQL, no key) | Netflix title ID (**P1874**) ↔ IMDb ID (**P345**); Disney+ / Prime Video ID properties also exist (*property numbers to verify*) | One **bulk** query downloads the whole mapping (no per-title requests, so browsing isn't leaked). Gives an exact `netflix:id → tconst` match for many popular titles; coverage is partial. ReelScore uses this approach |
| **Netflix viewing-activity CSV** | Watched import (V1.1) | Per Netflix profile. `Title, Date` only, no IDs; title and date formats are localised (see §6.2 jensb89) |
| **Netflix public `/title/<id>` page** | Type hint (JSON-LD `Movie`/`TVSeries`), English title | Used by Lwolf12; one request per title, cached forever |
| **Netflix tiles** | "Continue Watching" tiles show a progress bar | Read-only signal for an automatic *Watching* state, no extra requests |
| **Prime Video** | Watch-history page exists, **no export** | V1.1: read by the content script while the user has that page open |
| **Disney+** | **No history export** (only a GDPR data request) | Manual marking only |
| **IMDb ratings/watchlist CSV export** (user downloads from imdb.com) | Watched import | `Const` column = `tconst` → exact match, no guessing. Never scrape IMDb or ask for a password |
| **Letterboxd data export** (user downloads ZIP) | Watched import for films | Name + Year, no IMDb ID → title+year match (reliable for films). *Verify current file format* |

### 15.3 Consequences for the product

1. **Keep it free with no monetisation.** IMDb datasets, OMDb and TMDB all forbid commercial use without a separate licence. No ads, no paid tier.
2. **"Multiple rating sources" in practice:** IMDb everywhere (local, unlimited), plus RT/Metacritic **opt-in via the user's own OMDb key**, shown in the hover card (fetching for every tile would exhaust 1,000/day quickly).
3. **Extra sources only enrich, they never match.** We match once, locally, to a `tconst`; OMDb/TMDB/Trakt are then queried by that ID. Wrong matches can't come from them.
4. **Privacy per source:** IMDb dataset and Wikidata bulk mapping → nothing about your browsing leaves the browser. OMDb/TMDB/Trakt/Simkl → the IDs of titles you look at (and your IP) go to that service. Each is opt-in and listed in `PRIVACY.md`.
5. **Credits page** in the dashboard with the required IMDb, TMDB, Trakt/Simkl and JustWatch attribution texts.
6. **Watched history across services is uneven:** Netflix has a CSV, Prime only a page, Disney+ nothing. Manual marking must stay first-class.
7. **Cross-device sync:** `chrome.storage.sync` is capped at ~100 KB and goes through the browser vendor's account; for V1, JSON export/import is the sync story.

### IMDb terms as read (2026-11-28)

From the datasets page and IMDb's help article "Can I use IMDb data in my software?" (links in §15.4):
- "Subsets of IMDb data are available for access to customers for **personal and non-commercial use**. You can hold **local copies** of this data." The data is refreshed daily.
- The data "must not be altered/republished/resold/repurposed to create any kind of online/offline database of movie information (except for individual personal use)". Worth The Watch: each user's own browser downloads it from IMDb for that user's own use; nothing is redistributed or hosted.
- Attribution is required: "Information courtesy of IMDb (https://www.imdb.com). Used with permission." Shown in the dashboard, on the welcome page and in PRIVACY.md.
- "IMDb reserves the right to withdraw permission to use the data at any time."
- IMDb's trademarks may not be used in a way "likely to cause confusion": the name and icon must not suggest the extension is IMDb's (hence the dark icon, not IMDb's yellow logo).
- Nothing on these pages mentions extensions specifically. Commercial use needs a license (developer.imdb.com): the extension stays free.

### 15.4 References

- IMDb datasets: https://data.imdb.com/non-commercial-datasets/ · terms: https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX
- OMDb: https://www.omdbapi.com/ · terms: https://www.omdbapi.com/legal.htm
- TMDB: https://developer.themoviedb.org/docs/faq · https://developer.themoviedb.org/docs/rate-limiting
- Trakt: https://developer.trakt.tv/docs/api-use-policy · 2026 account limits: https://forums.trakt.tv/t/updating-trakt-limits-for-2026/101592
- Simkl: https://api.simkl.org/resources/rate-limits · https://api.simkl.org/api-rules
- Letterboxd API: https://letterboxd.com/api-beta/
- MDBList: https://mdblist.com/api/

---

## 16. Sources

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
