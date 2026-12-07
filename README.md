# Worth The Watch

IMDb ratings + watched status on Netflix, Prime Video and Disney+ tiles.
Free, local-first, no account.

> **Status:** first version (0.3.0). Ratings and the hover card work on all three services; Netflix is the newest and counts as beta. Watched tracking is still being tested.

## What it does

> Sharing a computer? Give each person their own browser profile: each one gets its own Worth The Watch data. Within one browser, automatic tracking only counts on *your* streaming profile.

- Shows the IMDb rating and vote count on every browse tile of **Netflix, Prime Video and Disney+**, with `IMDb ?` when a match is uncertain. Click the badge to open IMDb.
- Hover the badge for details (title, year, type, runtime, genres, votes) and to mark the title **Watching / Watched / Not interested**. Statuses also fill in by themselves: from "Continue watching", from the Netflix and Prime watch history (you choose what is imported; Netflix's history file works too), and from the progress a title's detail page shows (series episodes, films). Watched and Not interested tiles are dimmed. Statuses are kept per viewer profile (managing profiles comes next).
- **Watchlist:** whatever you are Watching is on it; add other titles from the hover card (a bookmark then shows on its tiles). The watchlist page sorts and filters it, links back to the service where you found it, and imports your IMDb watchlist from its CSV export. A watched film or finished series drops out of view; a series that is still running stays. There is no sync back to IMDb.
- **Series:** "Caught up" when you have seen every season that is out. Optionally, release dates from [TVmaze](https://www.tvmaze.com) (CC BY-SA) show when the next season starts and when a new one is out.
- Keeps your data in your browser. No account, no analytics. IMDb's public data is downloaded from IMDb into your browser when you ask for it, then updates itself once a week in the background (or monthly, or never: your choice in the dashboard).

Full project brief, research, scope and roadmap: [`docs/PROJECT.md`](docs/PROJECT.md)

## Tech stack

[WXT](https://wxt.dev/) (Manifest V3) · TypeScript · Vue 3 · Dexie (IndexedDB) · Vitest · ESLint + Prettier · pnpm.
Planned: Papa Parse, Zod. Reasons for each choice: [`docs/PROJECT.md` §9](docs/PROJECT.md).

## Development

Requirements: Node 22+, pnpm 11 (`corepack enable pnpm`, or `corepack prepare pnpm@11.28.13 --activate`).

```sh
pnpm install     # also runs `wxt prepare` (generates types in .wxt/)
pnpm dev         # dev build in .output/chrome-mv3-dev, rebuilds on save
```

**Load it in Opera GX** (once; WXT reloads it on every change while `pnpm dev` runs):

1. Go to `opera://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select `.output/chrome-mv3-dev`.
3. Open Prime Video (or Netflix): the page console logs `[Worth The Watch] prime: watching for tiles…`.

Chrome: same steps via `chrome://extensions`. WXT doesn't auto-launch a browser (`webExt.disabled` in `wxt.config.ts`).

**No badges at all?** The dev build (`.output/chrome-mv3-dev`) only works while `pnpm dev` is running, because its background script comes from the dev server at `localhost:3000`. Start `pnpm dev`, or load the production build `.output/chrome-mv3` (`pnpm build`), which works on its own.

**Changes not showing up?** WXT rebuilds on save, but the browser doesn't always reload the extension by itself. Click **reload** (↻) on the extension's card in `opera://extensions`, then reload the streaming tab. Content-script changes always need this.

| Script | What it does |
|---|---|
| `pnpm dev` | Dev build with reload |
| `pnpm build` | Production build in `.output/chrome-mv3` |
| `pnpm zip` | ZIP for friends / a store upload (production build) |
| `pnpm icons` | Redraw the placeholder icons in `public/icon/` |
| `pnpm wikidata` | Refresh the Disney+ → IMDb id list from Wikidata (`src/data/`) |
| `pnpm typecheck` | `vue-tsc` type check |
| `pnpm lint` | ESLint |
| `pnpm format` / `format:check` | Prettier |
| `pnpm test` / `test:watch` | Vitest |
| `pnpm e2e` | Build, then browser tests of the real extension (`e2e/`, Playwright) |
| `pnpm check` | Type check, lint, format, unit tests |

## Browser tests

Vitest checks the pieces in a simulated page; `pnpm e2e` loads the production build into a real Chromium and checks that they work together (injection, timing, background, storage). Every web address resolves to a local server with saved or made-up pages and made-up IMDb data, so no account is needed and nothing goes online. First time: `pnpm exec playwright install chromium`.

They can't notice a streaming site changing its pages: after changing an adapter, still try the real site.

## Repo layout

```
worth-the-watch/
├─ src/
│  ├─ entrypoints/          # becomes the manifest: background, *.content.ts, popup/, options/
│  ├─ content/              # shared content-script code + one adapter per streaming service
│  ├─ shared/               # code used everywhere (settings, later: messaging, normalisation)
│  ├─ composables/          # Vue composables
│  ├─ assets/               # shared CSS
│  └─ locales/              # en.yml (English only for now)
├─ tests/                   # Vitest
├─ docs/PROJECT.md          # brief, research, scope, architecture, roadmap
├─ prototype/               # throwaway loader test, not part of the build
├─ wxt.config.ts            # manifest settings, permissions, modules
└─ .github/workflows/ci.yml # type check, lint, format, test, build
```

## Giving it to friends

`pnpm zip` makes `.output/worth-the-watch-<version>-chrome.zip` (a production build: it works without `pnpm dev`). Send that ZIP together with [INSTALL.md](INSTALL.md): they load it unpacked in Chrome, Opera, Edge, Brave or Vivaldi. On install a welcome page walks them through the setup.

Production builds have a fixed extension id (`keys/extension-public-key.txt`, from `scripts/make-key.mjs`), so a new version unzipped into another folder keeps its data. Keep a backup of the private key `keys/extension.pem` (git-ignored): it's needed to keep the same id in a web store later.

## Privacy

No account, no analytics, no backend. What is stored and what leaves the browser: [PRIVACY.md](PRIVACY.md).

## Credits

Information courtesy of IMDb (https://www.imdb.com). Used with permission.
Disney+ ids → IMDb ids: [Wikidata](https://www.wikidata.org) (CC0), shipped with the extension in `src/data/` (refresh with `pnpm wikidata` before a release).
Ideas and techniques from the projects in [`docs/PROJECT.md` §6](docs/PROJECT.md); MIT-licensed code that gets reused will be credited here.

## License

[MIT](LICENSE)
