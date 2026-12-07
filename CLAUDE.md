# CLAUDE.md

Context for Claude Code working in this repository.

## Project

**Worth The Watch** — a free, privacy-first browser extension that shows IMDb ratings (with vote counts) and the user's watched status on the browse tiles of Netflix, Prime Video and Disney+.

The full brief is in `docs/PROJECT.md` (~1000 lines, ~22k tokens). Don't read it whole: list its sections with `grep -n '^## ' docs/PROJECT.md` and read only the ones the task needs:

| Need | Section |
|---|---|
| What's in or out of V1, incl. "What not to build (yet)" | §5 Scope |
| Privacy promise | §4 |
| Reusing code from reference repos (licenses) | §6 Inspiration |
| Architecture (proposals, may change) | §7 |
| UX and badge design | §8 |
| Stack and folder structure | §9, §10 |
| Roadmap and risks | §11, §12 |
| Data sources (IMDb, Wikidata) and their limits | §15 |

Read the whole brief only for work that spans the product (a new service, a change of architecture or scope). What each adapter reads from the page, and how fixtures are made, is in `docs/ADAPTERS.md`.

## Current state

- **Decided (2026-11-22):** V1 scope (`docs/PROJECT.md` §5), stack (§9: WXT 0.21 pinned with auto-imports off, Vue 3, Dexie 4, TypeScript, Vitest, pnpm) and MIT license. Architecture details in §7 are still proposals that may change during implementation.
- **Project scaffolded (V0):** WXT + Vue in `src/`, tests in `tests/`, CI in `.github/workflows/ci.yml`. Run `pnpm check` (type check, lint, format, tests) and `pnpm e2e` (build + browser tests of the real extension on fake pages, `e2e/`) before calling work done; add an `e2e` case for new page behaviour. They can't see a site changing its pages, so say what still needs a live check. Auto-imports are off: import WXT helpers explicitly (`wxt/utils/...`, `wxt/browser`, `#i18n`).
- **Service order:** Prime Video → Disney+ → Netflix (changed 2026-11-22). Prime Video and Disney+ adapters are built and verified on fixtures. The Netflix adapter (tiles, Wikidata ids, profile, hover preview + lightbox badges, status from the lightbox) is verified on saved pages; the Continue-watching tile progress, multi-season lightboxes, history and playback are not.
- **Watchlist (2026-12-07):** built (hover card, `watchlist.html`, IMDb CSV import). Not checked against a real IMDb export, and its links back to the services not on the live sites.
- **Release dates:** optional, from TVmaze's full schedule (`src/background/air-dates.ts`), never per-show requests (privacy). Season progress logic is in `src/shared/series-progress.ts`.
- **Test fixtures are huge:** the saved pages in `tests/fixtures/` (and `raw/` below them) are mostly minified HTML/JSON, up to ~130k tokens per file. Never `Read` a fixture whole or grep them without a narrow pattern. Use `grep -o` with a short pattern and limited context (e.g. `grep -oE '.{0,80}<pattern>.{0,80}' <file> | head`), or check behaviour through the adapter tests instead.
- **`src/data/wikidata-disney.json` is generated** (~36k tokens) by `pnpm wikidata` (`scripts/fetch-wikidata.mjs`). Don't edit or `Read` it whole; change the script and regenerate, and grep the file narrowly when you need to check an entry.
- `prototype/hello-extension/` is a throwaway Manifest V3 extension used only to confirm a content script loads on the three sites in Opera GX / Chrome. Don't build the real product on top of it.

## Constraints and principles

- Target: Chromium (Chrome + **Opera GX**), Manifest V3. Firefox is nice-to-have later.
- Services in scope for V1: Netflix, Prime Video, Disney+.
- **Local-first:** no backend, no accounts, no analytics in V1. User data stays in the browser.
- **Honest matching:** show `IMDb ?` when unsure; never display a rating for the wrong title.
- Keep IMDb dataset data and user data (watched, match corrections) strictly separated; a dataset refresh must never overwrite user data.
- One adapter per streaming service; site-specific code stays inside its adapter.
- Minimal permissions: only the streaming domains and the IMDb dataset host.
- Respect licenses of reference repos (see `docs/PROJECT.md` §6): MIT code may be reused with attribution; GPL-3 and unlicensed repos are for ideas only.
- Keep scope tight: check the "What not to build (yet)" table before adding features.

# Compact instructions

Keep: the active task and which service/adapter it concerns, files changed and why, selectors or page structure found, failing tests and their errors, exact commands to continue.
Drop: full command and test output, fixture and file contents, exploration that led nowhere, resolved lint or format issues.
