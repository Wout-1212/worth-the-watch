# Worth The Watch

**IMDb ratings and your watched status, right on the tiles of Netflix, Prime Video and Disney+.**
A free browser extension with no account, no server and no analytics: your data stays in your browser.

Deciding what to watch usually means looking titles up on IMDb in a second tab, and trying to remember whether you have seen them. Worth The Watch puts both answers on the browse page.

![Netflix rows with an IMDb rating and vote count on every tile](docs/screenshots/tiles.png)

_On Netflix: ▶ marks a title you are watching, the yellow bookmark one on your watchlist._

> **Status:** version 0.4.0, an early version. Ratings and the hover card work on all three services. Netflix is the newest and counts as beta; watched tracking is still being tested. Built for Chromium browsers (Chrome, Opera GX, Edge, Brave, Vivaldi).

## Features

- **Ratings on every tile:** the IMDb score and vote count, with a click through to IMDb. When a match is uncertain you see `IMDb ?` instead of a guess.
- **Hover card:** year, type, runtime, genres and votes, plus **Watching / Watched / Not interested**. Watched and Not interested tiles are dimmed.
- **Tracking that fills itself in:** from "Continue watching", from the progress on a title's own page, and from your Netflix or Prime watch history (you choose what is imported; Netflix's history file works too).
- **One watchlist across services:** everything you are watching is on it, you add the rest from the hover card, and your IMDb watchlist can be imported from its CSV export.
- **Series that aren't finished:** a series shows "Caught up" on the watchlist when you have seen every season that is out. Optional release dates from [TVmaze](https://www.tvmaze.com) show when the next season starts.

Sharing a computer? Give each person their own browser profile, so everyone gets their own data.

### Hover card

<img src="docs/screenshots/hover-card.png" alt="Hover card for House with rating, details, status buttons and Add to watchlist" width="380">

### Watchlist

<img src="docs/screenshots/watchlist.png" alt="Watchlist page sorted by rating, with filters for type and service" width="800">

## How it works

```
 streaming page                       extension background
┌───────────────────────┐   titles   ┌─────────────────────────┐
│ one adapter per site  │ ─────────► │ matcher                 │ ◄── IMDb data  (IndexedDB)
│ badges and hover card │ ◄───────── │ ratings, status, list   │ ◄─► your data  (separate IndexedDB)
└───────────────────────┘   results  └─────────────────────────┘
```

Each streaming service has an adapter that reads titles from the page. The background matches them against a local copy of IMDb's public datasets, so the titles you browse are not sent to a lookup service.

## Tech stack

[WXT](https://wxt.dev/) (Manifest V3) · TypeScript · Vue 3 · Dexie (IndexedDB) · Vitest · Playwright · ESLint + Prettier · pnpm · GitHub Actions

The research, scope, architecture and reasons for each choice are in the project brief: [docs/PROJECT.md](docs/PROJECT.md).

## Install

It isn't in a web store yet, so it is loaded by hand: [INSTALL.md](INSTALL.md).

## Development

Requirements: Node 22+ and pnpm 11 (`corepack enable pnpm`).

```sh
pnpm install     # also generates WXT's types
pnpm dev         # dev build in .output/chrome-mv3-dev, rebuilds on save
pnpm check       # type check, lint, format, unit tests
pnpm e2e         # build, then browser tests (first: pnpm exec playwright install chromium)
```

CI runs these checks on every push to `main` and on pull requests.

<details>
<summary>Loading the dev build, and troubleshooting</summary>

1. Go to `chrome://extensions` (or `opera://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and select `.output/chrome-mv3-dev`.
3. Open Prime Video or Netflix: the page console logs `[Worth The Watch] … watching for tiles…`.

WXT doesn't launch a browser by itself (`webExt.disabled` in `wxt.config.ts`).

- **No badges at all?** The dev build only works while `pnpm dev` is running, because its background script comes from the dev server. Start `pnpm dev`, or load the production build `.output/chrome-mv3` (`pnpm build`).
- **Changes not showing up?** Click **reload** on the extension's card, then reload the streaming tab. Content-script changes always need this.

The browser tests can't notice a streaming site changing its pages: after changing an adapter, try the real site too.

</details>

<details>
<summary>Other scripts and releases</summary>

| Script            | What it does                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `pnpm build`      | Production build in `.output/chrome-mv3`                                   |
| `pnpm zip`        | ZIP of the production build, to share or upload to a store                 |
| `pnpm icons`      | Redraw the placeholder icons in `public/icon/`                             |
| `pnpm wikidata`   | Refresh the Disney+ → IMDb id list in `src/data/` (do this before a release) |
| `pnpm format`     | Prettier                                                                   |
| `pnpm test:watch` | Vitest in watch mode                                                       |

Production builds have a fixed extension id (`keys/extension-public-key.txt`, from `scripts/make-key.mjs`), so a new version unzipped into another folder keeps its data. The private key `keys/extension.pem` is git-ignored; keep a backup, a web store needs it to keep the same id.

</details>

<details>
<summary>Repository layout</summary>

```
src/
├─ entrypoints/   background, content scripts, popup, dashboard, watchlist, welcome
├─ content/       badges, hover card, and one adapter per streaming service
├─ background/    lookups, watchlist, statuses, scheduled data updates
├─ matching/      title → IMDb matching
├─ dataset/       download and processing of IMDb's files
├─ db/            the two IndexedDB databases (IMDb data, your data)
├─ watchlist/     IMDb CSV import
├─ shared/        settings, messaging, title normalisation, series progress
└─ locales/       English only for now
tests/            Vitest, with saved pages in tests/fixtures/
e2e/              Playwright tests of the built extension
docs/             project brief, adapter notes and screenshots
prototype/        throwaway loader test, not part of the build
```

</details>

## Use of AI

I built this with [Claude Code](https://claude.com/claude-code), which wrote much of the code. I decided what to build and how it should behave, and tried it on the streaming sites.

## Privacy

What is stored and what leaves the browser: [PRIVACY.md](PRIVACY.md).

## Credits

- Information courtesy of IMDb (https://www.imdb.com). Used with permission.
- Disney+ ids → IMDb ids: [Wikidata](https://www.wikidata.org) (CC0), shipped with the extension.
- Optional release dates: [TVmaze](https://www.tvmaze.com) (CC BY-SA).
- Ideas and techniques from the projects listed in [docs/PROJECT.md §6](docs/PROJECT.md).

Not affiliated with IMDb, Netflix, Amazon or Disney.

## License

[MIT](LICENSE)
