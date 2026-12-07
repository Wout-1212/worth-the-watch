# Streaming-service adapters

What each adapter reads from the page, how it was verified, and what is still unknown. Update the "Last verified" date whenever a fixture is refreshed or a selector changes. Site-specific code lives only in `src/content/adapters/<service>.ts`.

## Fixtures

**Quickest way (dev build):** run `pnpm dev`, load `.output/chrome-mv3-dev`, open the page, scroll and (if needed) hover or open a title, then press **Alt+Shift+S**. The page downloads as `wtw-<service>-<page>.html`. Run `pnpm fixture:take` (reads ~/Downloads, or pass a folder): it moves each recording to `tests/fixtures/<service>/raw/<page>.html` and runs the cleaner. Do the steps below by hand only if that fails.

Saved pages are the test data for adapters. Raw snapshots contain account data, so:

1. Open the page, let it load, scroll a little so rows render.
2. DevTools → **Elements** → right-click `<html>` → **Copy** → **Copy outerHTML**.
3. Paste into `tests/fixtures/<service>/raw/<page>.html` (git-ignored).
4. Run `pnpm fixture:clean tests/fixtures/<service>/raw/<page>.html` → writes `tests/fixtures/<service>/<page>.html`.

The cleaner keeps only the main content, drops scripts, styles, images and tracking parameters, removes personalised rows ("Because you watched", watchlist, recommendations), anonymises the one "Continue watching" tile it keeps, and **refuses to write** if a profile name, account id or e-mail address is still present (`--explain` shows where, locally).

## Prime Video (`www.primevideo.com`)

**Last verified:** 2026-11-22 · home, category, search and two detail pages (English UI) · `tests/fixtures/prime/` · 335 film/series tiles

| What | Signal | Notes |
|---|---|---|
| Tile | `article[data-testid="card"]` | `data-testid` exists for Amazon's own tests: more stable than the hashed class names |
| Title | `data-card-title` | Includes season and tags; parsed by `parsePrimeTitle()` |
| Type | `data-card-entity-type`: `Movie`, `TV Show` | `EVENT`, `League` (sports) are skipped |
| Service id | `a[href*="/detail/<id>"]` | 26-character ids (`0GZH1FDV88XX8O44RGJV4CSWWQ`), **one per season** for series. Found on 253/253 tiles |
| Entitlement | `data-card-entitlement`: `Entitled`, `Unentitled` | Not used yet (rent/buy tiles still get a rating) |
| Progress | `[data-testid="progress-bar"][aria-valuenow]` | 0–100, on "Continue watching" tiles. For the automatic *Watching* status |
| Active profile | `[data-testid^="active-profile-"]` (the rest of the attribute is the profile **name**) | In the account menu on every page, twice. No id for the active profile (only the *other* profiles have `pv-nav-change-profile-amzn1.actor.person.oid…`). Used by the "your profile" guard. Stripped from committed fixtures (personal); not found → tracking continues (fail open) |
| Hover preview | `section[data-testid="card-section"]` inside the tile | Prime's enlarged preview (bigger image + `div[standard-mini-details]` text box, absolutely positioned) lives in this section, raised while hovered; nothing in it clips. Leaving it closes the preview, so the hover card is placed inside it (`cardMount`). Checked live 2026-11-28 with the dev inspect shortcut (Alt+Shift+D, `src/content/dev-inspect.ts`) |
| Detail page (2026-11-28) | `/detail/<id>`; title = `h1[data-testid="title-art"] img[alt]`; year = `[data-automation-id="release-year-badge"]`; season shown = start of `[data-testid="dp-season-selector"]` text ("Season 4…"); episodes = `[data-testid="episode-list-item"]` with `[data-testid="progress-bar"][aria-valuenow]` (≈90 = finished) | For statuses from detail-page progress (`readDetail`, `src/content/detail-status.ts`). Film progress: a progress bar outside the episode list (not on the saved film page: verify live). The fixture cleaner removes all detail-page progress (personal); tests add synthetic bars |
| Badge anchor | `[data-testid="packshot"]` | The artwork container. Badge **top-left**: Prime's own labels ("TRENDING", "TOP 10", "TOP DRAMA") are top-right, its logo bottom-right (checked live 2026-11-22) |
| Year | `<script id="dv-web-page-hydration-data" type="application/json">`: objects with `releaseYear` + `link.url` (`/detail/<id>`) | Only rows present at page load (~1 in 4 tiles after scrolling). **For series it's the season's year.** Also has `runtime`, `categorizedGenres` (unused). The cleaner keeps only id + year |

**Title formats seen** (all handled, see `tests/prime-adapter.test.ts`): `X - Season 4`, `X Season 1`, `X - Seizoen 1`, `X S1` / `S01`, `X: The Complete First Season`, `X The Complete First Season`, `X: Series 21`, `X - Season 2 Part 1`, `X Season 1 (4K UHD)`, `X [US] - Season 1`, `X ('18), Season 3`, `X (2006)`, `Local (Original)`, `VRT - X`.

**Detail pages** (`detail-movie-page.html`, `detail-series-page.html`): the title's own header (`title-art`, `metadata-row` with year/age/format badges, `dp-atf-synopsis`) and, on series pages, the episode list (`episode-list-item`, `episode-release-date`, `episode-runtime`). Not read yet; candidates for a header chip and episode ratings. Their "related" rows use the normal tiles.

**Not handled yet:** hero banner (`top-hero-card`), "super carousel" cards (`super-carousel-card`), the expanded hover card and title detail pages; tiles in rows that load while scrolling (needs the page watcher; their years could come from Prime's own API responses later). No year on the tiles themselves.

**Matcher results on these fixtures** (`src/matching/match.ts` against the real IMDb data, 2026-11-22, `WTW_REAL_DATA=1 pnpm test dataset-real`):

| | Home page only, plain exact lookup | Home + category, matcher with years + guards |
|---|---|---|
| Tiles | 253 | 335 |
| Confident (rating shown) | — | **301 (90%)** |
| Uncertain (`IMDb ?`) | 81 ambiguous names | 16 |
| No candidate | 26 | 18 |

Wrong matches found by reviewing every result, and the rule that now prevents them:

| Tile | Was matched to | Rule |
|---|---|---|
| Harry Potter and the Philosopher's Stone | an audiobook entry (459 votes); the film is "…Sorcerer's Stone" on IMDb | several namesakes + winner < 2,000 votes → uncertain |
| Yule Log: Cozy Fireplace, Killing Field | obscure titles via a changed spelling | changed spelling + < 1,000 votes → uncertain |
| The Battle of Britain | 1943 documentary (1,135 votes) | same as Harry Potter |
| JUJUTSU KAISEN: … - The Movie | the TV series | don't drop a subtitle that mentions movie/film/special |

**Live on Prime** (2026-11-22, the dev-mode summary in the console): **130 tiles looked up: 120 rated (92%), 5 `IMDb ?`, 5 no match.** The 10 without a rating were all justified: same-named films without a year (Absolution, The Order), a shortened title (Ballerina: From the World of John Wick), weak guesses (Lil Kleine: Geen Rem, Mission: Impossible - Dead Reckoning), and new or small titles IMDb doesn't have with ≥ 10 votes. Since then an `IMDb ?` badge searches IMDb for the site's title (not for the guess) and hides guesses with confidence < 0.3.

Still at risk: **Cash Truck** → the 2004 film, but in some countries *Wrath of Man* (2021) is released as "Cash Truck". No year in the page data for that tile. IMDb alternative titles (AKAs) for BE/NL/FR/DE would make *Wrath of Man* a candidate (and the most-voted), so AKAs matter for Prime even with an English profile. **Dune** → 2021 (5.7× the votes of the 1984 film): right in practice, but decided by votes alone.

### Prime watch-history page (`/settings/watch-history`)

**Status: NOT verified on a saved page yet** (2026-11-28). Built from the structure that the public-domain [Watch History Exporter for Amazon Prime Video](https://github.com/caret-collective/watch-history-exporter-for-amazon-prime-video) relies on (facts only, no code taken). The tests in `tests/prime-history.test.ts` use synthetic data in that shape.

| What | Where | Notes |
|---|---|---|
| First part of the history | `<script type="text/template">` JSON → a widget with `widgetType: "watch-history"` → `content.content.titles` | Date sections `{ date, titles: [...] }` |
| Per title | `{ title: { text, href }, gti, time, children? }` | `href` has `/detail/<id>/` (same id as the tiles); `time` = epoch ms; `children` = episodes → series. `text` is HTML-escaped |
| Older history | the page's own `fetch()` calls while scrolling, same widget shape | Read by `prime-history-hook.js` in the page, passed on with `window.postMessage` |
| More to load | `div[data-automation-id="activity-history-items"] > div > noscript` | Gone when everything is loaded |

To verify: open the page with the extension loaded and check the panel's count and matches. A saved copy of this page **is your viewing history**: keep it in the git-ignored `raw/` folder only, never as a committed fixture (and the cleaner would strip the `<script>` that holds the data anyway). Check especially: is the JSON really in the page, do the scroll loads go through `fetch` (not XHR), and is a film/series ever listed without `/detail/` link.

## Disney+ (`www.disneyplus.com`)

**Status:** adapter built 2026-11-28 (`src/content/adapters/disney.ts`, `disney-title.ts`, `disney-data.ts`; page script `src/entrypoints/disney-data.content.ts`); live check pending. Raw snapshots in `tests/fixtures/disney/raw/` (git-ignored); cleaned copies committed: `{home,category,search,movie,series}-page.html` (`pnpm fixture:clean <raw> <name>`: no account menu, no Continue watching or "for you" rows, no viewing progress) and `explore-sample.json` (`node scripts/clean-disney-api.mjs`: catalogue only, `infoBlock` reduced to the type).

**After the adapter** (same 211 titles, real pipeline: title rules → Wikidata id → matcher): **194 confident (92%), 5 `IMDb ?`, 12 no match**, no wrong confident match found by eye. Left: Dutch-only titles not in Wikidata ("Star Wars: Jonge Jedi Avonturen", "Gereed voor de Landing: …", LEGO Star Wars specials), and things not on IMDb (a Disneyland ride video, a podcast).

**Not shadow DOM any more.** Each page has only 2 shadow roots; the cards are plain DOM.

### Cards

Every title card is `a[data-testid="set-item"]` with `data-item-id="<uuid>"`, `href="/<locale>/browse/entity-<uuid>"` and an `aria-label`. One rule covers all card types:

| Where | Container `data-testid` | Count (home) | Notes |
|---|---|---|---|
| Rows | `set-shelf` › `set-shelf-item` | ~190 | label usually with year ("Releasedatum 2023") |
| Big carousel at the top | `hero-carousel-shelf` › `hero-carousel-shelf-item` | 15 | label with year |
| "Hero inline" rows | `hero-inline-set-shelf` | 15 | label without year |
| Continue watching | `cw-set-item-wrapper` (+ link `cw-set-item-metadata`) | 4 | label "… Seizoen 7, aflevering 9, … Nog 22 minuten" for series; a progress bar |
| Category grid, search results | `set-grid` | 50 each | search labels with year and genres |
| Suggestions on a detail page | `set-grid` | 8 | label with title only |
| Episodes on a series page | `set-item` (not a link) | – | **no badge**: episodes have no rating in our data; they show "100 procent voltooid" (later: automatic Watched) |

The `aria-label` is a sentence **in the interface language** ("<title> [brand] Classificatie 12+ Releasedatum 2026. Genre …. Selecteer voor informatie over deze titel."), with branding glued on ("Disney+ Original", "Hulu Original Series", "Hulu Generic"). Titles are **localized** ("Vaiana" = *Moana*, "De Mandalorian"). No movie/series type on the card. → Use the label only as a fallback.

### Disney+'s own data (the better source)

Disney+ loads everything from `disney.api.edge.bamgrid.com/explore/v1.21/…` (`page/…`, `set/<id>` for rows loaded later, `search`, `userState`); the page HTML has no data. Each title item: `id` (= the card's `data-item-id`), `visuals.title` (localized, but without branding), `visuals.metastringParts.releaseYearRange.startYear`, `runtime` (films only), genres, and its **type hidden in the base64 `infoBlock`** (decodes to `urn:ds:cmp:eva:movie/…` / `series` / `event` / `episode`). In the recording: 133 films (all with a runtime), 90 series, 20 sports events, 3 episodes. Read like the Prime history hook: a small in-page `fetch` hook.

### Detail pages (2026-11-28)

`/browse/entity-<id>`. Disney+'s data for that page names its subject (`id: "entity-<uuid>"`, type in `infoBlock`), so title/type/year come from the catalogue; fallback: `[data-testid="details-title-treatment"] img[alt]`. Season shown: `main [data-testid="dropdown-button"]` ("Seizoen 24"). Episodes: `a[data-testid="set-item"]` linking to `/play/<id>`, each with `<progress max="100" value="…">` (label "… N procent voltooid"). Film in progress: `<progress>` in `standard-details-progress`, or only `details-progress-label` ("Nog 22 min" → "started"). Disney+ has **no watch-history page**; this is the closest equivalent of Prime's history import.

### Matching (measured 2026-11-28, `WTW_REAL_DATA=1 pnpm test dataset-real`)

211 Disney+ films + series from the recording, current matcher (title + type + year): **152 confident (72%), 15 `IMDb ?`, 44 no match.** No wrong confident match found. Causes of the misses:

- **Wikidata knows the Disney+ id** (P13902 "Disney+ browse ID", `entity-<uuid>`, the card's id): 141 of the 211 titles have an exact IMDb id there, rescuing **35 of the 57** failing titles, including the Dutch ones (Vaiana, De Kronieken van Narnia, Rapunzel = *Tangled*, Frozen 2, De Klokkenluider van de Notre Dame). Small (≈2,800 rows): can be bundled with the extension at build time, CC0.
- **Title rules** for most of the rest: strip `™`; brand prefixes ("Marvel Studios' ", "Disney Pixar ", "Disney's "); "Star Wars: The Force Awakens (Episode VII)" → "Star Wars: Episode VII - The Force Awakens"; Dutch article "De"/"Het" → "The", "De Film" → "The Movie"; suffixes "(Shorts)", "(Series)", "(2025)"; ", The" at the end; "Frozen 2" ↔ "Frozen II".
- **Left:** Dutch-only titles not in Wikidata (e.g. "Star Wars: Jonge Jedi Avonturen", "Gereed voor de Landing: …") would need IMDb's alternative titles (`title.akas`, **525 MB** download: too heavy for now), and a few things that aren't on IMDb (Disneyland Resort videos, a podcast).

Estimated with Wikidata + rules: ≈ 94% confident.

## Netflix (`www.netflix.com`)

Last verified 2026-12-05 on two saved pages (`tests/fixtures/netflix/browse.html`, `browse-genre.html`; Dutch interface), plus live in the browser. Adapter: `src/content/adapters/netflix.ts`; every selector is in `SELECTORS` at the top.

| What | Signal (verified) |
| --- | --- |
| Tile | the link itself: `<a data-uia="standard-card" href="/browse?jbv=<id>" aria-label="<title>">`. Classes are hashed (`default-ltr-iqcdef-cache-…`): never use them |
| Service id | `jbv=<id>` in the link (older/other pages: `/watch/<id>`). One id per title (`stableIds`), the same number as Wikidata P1874 |
| Title | the link's `aria-label`; the picture's `alt` is empty |
| Kinds (`data-uia`) | `standard-card` (rows), `ranked-card` (Top 10), **`cloud-game-card`** (Netflix Games: skipped), **`episodic-card`** (an episode, labelled "Pilot": skipped, it would match the wrong title) |
| Active profile | `[data-uia="navigation+profile-menu+trigger"] img` → `alt` is the profile name |
| Type, year | not on the tile. The matcher decides from the title alone (ids from Wikidata are exact) |

Wikidata has 32,354 usable Netflix ids (P1874 → IMDb, `src/data/wikidata-netflix.json`, `pnpm wikidata`), used for exact matches like Disney+.

**Cleaning** (`scripts/clean-fixture.mjs`): drops the header and profile menu, personalised rows (continue watching, "we think you'll like", watch again, … English and Dutch) and progress bars; keeps `data-uia` and only the `jbv` query parameter. Row titles are `h2`.

**Hover preview and title lightbox** (verified 2026-12-05 on raw recordings; cleaned fixtures `hover-preview.html`, `lightbox-film.html`, `lightbox-series.html`, made with `--dialogs-only`, viewing progress removed). Both are dialogs that open **on top of** the page: `div[role=dialog][data-uia="modal-motion-container-MINI_MODAL"]` (hover preview) and `…DETAIL_MODAL` (lightbox). The preview covers the tile **and our badge**, so a hover card could never be reached: both dialogs now get a badge of their own (each is a tile; the badge sits in `previewModal--player_container`, our card is mounted inside the dialog so Netflix keeps it open).

| What | Signal |
| --- | --- |
| Title | first `img[alt]` with text in `previewModal--player_container` (the title art) |
| Title id, preview | `a[href="/title/<id>"]` in the dialog. The play button's `/watch/<id>` is an **episode** id for a series (checked: Trinity's series id 81696435, its episode 81943183) |
| Title id, lightbox | no `/title/` link. `?jbv=<id>` in the page address while it is open (**unconfirmed in the browser**); without it the title is matched by name |
| Film or series | series has `[data-uia="episode-selector"]` (episodes: `.episode-item`, 7 in Trinity); no selector = film |
| Year | its own element inside `[data-uia="videoMetadata--container"]` ("2026"; the container's text runs year and runtime together) |
| Film progress | `.previewModal-title-progress .progress-completed` with `style="width: 61%"`; text "89 van 145m" next to it; the play button then reads "Hervatten" |
| Series progress | each episode: `<progress class="titleCard-progress" max="1" value="0.44">` (the one to resume; others have none). The title-level bar shows the same episode |
| Seasons | verified on Narcos (`lightbox-multiseason`): the episode list header is `Afleveringen` + a `dropdown-toggle` button whose text is the season shown ("Seizoen 1"); the other seasons are only in the DOM while the dropdown is open, so only the shown season is read. A series without the dropdown is season 1 |

Episodes and "more like this" in a lightbox are `div[data-uia="titleCard--container"][role=button]`, not links: no id, no badge.

**Not seen yet:** the progress bar on a tile in a "Continue watching" row (`SELECTORS.progress` is a guess; the row is on the home page only and none was in a recording yet); playback. (Continue-watching row: may no longer exist; the lightbox covers *Watching*.)

**Watch history:** `/settings/viewed` (`/viewingactivity` redirects there, seen 2026-12-07), rows `viewing-activity-page+list-item` (date span + title link `…/title/<id>`: a film's id, but for a series the **episode's** id, checked on a full history 2026-12-07, so series are matched by name), "show more" button `viewing-activity-page+show-more-btn`. Row text `Show: Seizoen N: "Episode"`, `Show: "Episode"` or `Film` (`netflix-history.ts`). A series row without a season counts as season 1 (checked against one account's CSV and IMDb's episode counts, 2026-12-07). Page dates are D/M/YY here; the downloadable CSV is M/D/YY, so the order is inferred. The downloaded file (`netflix-csv.ts`) has no ids and no quotes around episode names: IMDb decides whether `A: B` is a film or an episode of *A*. A film line with a colon that IMDb only knows by the part before it ("Spider-Man: Een nieuw universum") is listed as not sure, never imported; lines starting with ":" (no show name) are skipped.

**Watchlist links** (`SiteAdapter.titleUrl`): Netflix `/title/<id>`, Prime Video the tile's `/detail/` link, Disney+ the card's own link; tracking queries are dropped. Not yet opened on the live sites.

**From other projects (V2, unverified):** playback via the page's own player state, `netflix.appContext.state.playerApp.getState().videoPlayer.playbackStateBySessionId` → `{videoId, currentTime, duration, paused}` (`videoId` = the same id as `jbv`); needs a script in the page's world.
