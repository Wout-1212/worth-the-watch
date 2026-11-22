# Worth The Watch

IMDb ratings + watched status on Netflix, Prime Video and Disney+ tiles.
Free, local-first, no account.

> **Status:** project set up (V0). V1.0 (Prime Video ratings + watched status) is next; then Disney+, then Netflix.

## What it will do

- Show the IMDb rating and vote count on every browse tile, with `IMDb ?` when a match is uncertain.
- Track what you've watched (Watching / Watched / Not interested) per viewer profile; watched tiles are dimmed.
- Keep your data in your browser. No account, no analytics. IMDb data is downloaded once, from IMDb, into your browser.

Full project brief, research, scope and roadmap: [`docs/PROJECT.md`](docs/PROJECT.md)

## Tech stack

[WXT](https://wxt.dev/) (Manifest V3) · TypeScript · Vue 3 · Vitest · ESLint + Prettier · pnpm.
Planned: Dexie (IndexedDB), Papa Parse, Zod. Reasons for each choice: [`docs/PROJECT.md` §9](docs/PROJECT.md).

## Development

Requirements: Node 22+, pnpm 11 (`corepack enable pnpm`, or `corepack prepare pnpm@11.28.13 --activate`).

```sh
pnpm install     # also runs `wxt prepare` (generates types in .wxt/)
pnpm dev         # dev build in .output/chrome-mv3-dev, rebuilds on save
```

**Load it in Opera GX** (once; WXT reloads it on every change while `pnpm dev` runs):

1. Go to `opera://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select `.output/chrome-mv3-dev`.
3. Open Prime Video (or Netflix): the page console logs `[Worth The Watch] prime: loaded…`.

Chrome: same steps via `chrome://extensions`. WXT doesn't auto-launch a browser (`webExt.disabled` in `wxt.config.ts`).

**Changes not showing up?** WXT rebuilds on save, but the browser doesn't always reload the extension by itself. Click **reload** (↻) on the extension's card in `opera://extensions`, then reload the streaming tab. Content-script changes always need this.

| Script | What it does |
|---|---|
| `pnpm dev` | Dev build with reload |
| `pnpm build` | Production build in `.output/chrome-mv3` |
| `pnpm zip` | ZIP for a release / store upload |
| `pnpm typecheck` | `vue-tsc` type check |
| `pnpm lint` | ESLint |
| `pnpm format` / `format:check` | Prettier |
| `pnpm test` / `test:watch` | Vitest |
| `pnpm check` | Everything CI runs, except the build |

## Repo layout

```
worth-the-watch/
├─ src/
│  ├─ entrypoints/          # becomes the manifest: background, *.content.ts, popup/, options/
│  ├─ content/              # shared content-script code + one adapter per streaming service
│  ├─ shared/               # code used everywhere (settings, later: messaging, normalisation)
│  ├─ composables/          # Vue composables
│  ├─ assets/               # shared CSS
│  └─ locales/              # en.yml, nl.yml (UI follows the browser language)
├─ tests/                   # Vitest
├─ docs/PROJECT.md          # brief, research, scope, architecture, roadmap
├─ prototype/               # throwaway loader test, not part of the build
├─ wxt.config.ts            # manifest settings, permissions, modules
└─ .github/workflows/ci.yml # type check, lint, format, test, build
```

## Privacy

No account, no analytics, no backend. What leaves the browser will be listed precisely in `PRIVACY.md` (V1: only the IMDb dataset download).

## Credits

Information courtesy of IMDb (https://www.imdb.com). Used with permission.
Ideas and techniques from the projects in [`docs/PROJECT.md` §6](docs/PROJECT.md); MIT-licensed code that gets reused will be credited here.

## License

[MIT](LICENSE)
