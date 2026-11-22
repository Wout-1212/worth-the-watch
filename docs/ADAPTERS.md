# Streaming-service adapters

What each adapter reads from the page, how it was verified, and what is still unknown. Update the "Last verified" date whenever a fixture is refreshed or a selector changes. Site-specific code lives only in `src/content/adapters/<service>.ts`.

## Fixtures

Saved pages are the test data for adapters. Raw snapshots contain account data, so:

1. Open the page, let it load, scroll a little so rows render.
2. DevTools → **Elements** → right-click `<html>` → **Copy** → **Copy outerHTML**.
3. Paste into `tests/fixtures/<service>/raw/<page>.html` (git-ignored).
4. Run `pnpm fixture:clean tests/fixtures/<service>/raw/<page>.html` → writes `tests/fixtures/<service>/<page>.html`.

The cleaner keeps only the main content, drops scripts, styles, images and tracking parameters, removes personalised rows ("Because you watched", watchlist, recommendations), anonymises the one "Continue watching" tile it keeps, and **refuses to write** if a profile name, account id or e-mail address is still present (`--explain` shows where, locally).

## Prime Video (`www.primevideo.com`)

**Last verified:** 2026-11-22 · home page (English UI) · `tests/fixtures/prime/home.html` · 253 film/series tiles

| What | Signal | Notes |
|---|---|---|
| Tile | `article[data-testid="card"]` | `data-testid` exists for Amazon's own tests: more stable than the hashed class names |
| Title | `data-card-title` | Includes season and tags; parsed by `parsePrimeTitle()` |
| Type | `data-card-entity-type`: `Movie`, `TV Show` | `EVENT`, `League` (sports) are skipped |
| Service id | `a[href*="/detail/<id>"]` | 26-character ids (`0GZH1FDV88XX8O44RGJV4CSWWQ`), **one per season** for series. Found on 253/253 tiles |
| Entitlement | `data-card-entitlement`: `Entitled`, `Unentitled` | Not used yet (rent/buy tiles still get a rating) |
| Progress | `[data-testid="progress-bar"][aria-valuenow]` | 0–100, on "Continue watching" tiles. For the automatic *Watching* status |
| Badge anchor | `[data-testid="packshot"]` | The artwork container |

**Title formats seen** (all handled, see `tests/prime-adapter.test.ts`): `X - Season 4`, `X Season 1`, `X - Seizoen 1`, `X S1` / `S01`, `X: The Complete First Season`, `X The Complete First Season`, `X: Series 21`, `X - Season 2 Part 1`, `X Season 1 (4K UHD)`, `X [US] - Season 1`, `X ('18), Season 3`, `X (2006)`, `Local (Original)`, `VRT - X`.

**Not handled yet:** hero banner (`top-hero-card`), "super carousel" cards (`super-carousel-card`), the expanded hover card and title detail pages; tiles in rows that load while scrolling (needs the page watcher). No year on tiles: the expanded card / detail page shows it.

**Match rate on this fixture** (exact normalised title against the real IMDb data, 2026-11-22, `WTW_REAL_DATA=1 pnpm test dataset-real`):

| | |
|---|---|
| Tiles with an IMDb candidate | 227 / 253 (90%) |
| Ambiguous: more than one candidate of the right type | 81 |
| No candidate | 26: credit prefixes ("Guy Ritchie's …"), subtitles IMDb doesn't use ("The Continental: From the World of John Wick" = "The Continental"), a missing leading "The", local-language titles (need IMDb AKAs), very obscure titles |

## Disney+ · Netflix

Not started (order: Prime Video → Disney+ → Netflix, see `docs/PROJECT.md` §11).
