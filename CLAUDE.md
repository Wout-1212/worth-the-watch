# CLAUDE.md

Context for Claude Code working in this repository.

## Project

**Worth The Watch** — a free, privacy-first browser extension that shows IMDb ratings (with vote counts) and the user's watched status on the browse tiles of Netflix, Prime Video and Disney+.

The full brief is in `docs/PROJECT.md`. Read it before proposing architecture or writing code. It contains the market research, scope (V1 vs later), privacy promise, a *proposed* architecture, risks, roadmap and open decisions.

## Current state

- **Decided (2026-11-22):** V1 scope (`docs/PROJECT.md` §5), stack (§9: WXT 0.21 pinned with auto-imports off, Vue 3, Dexie 4, TypeScript, Vitest, pnpm) and MIT license. Architecture details in §7 are still proposals that may change during implementation.
- **Project scaffolded (V0):** WXT + Vue in `src/`, tests in `tests/`, CI in `.github/workflows/ci.yml`. Run `pnpm check` (type check, lint, format, tests) and `pnpm build` before calling work done. Auto-imports are off: import WXT helpers explicitly (`wxt/utils/...`, `wxt/browser`, `#i18n`).
- `prototype/hello-extension/` is a throwaway Manifest V3 extension used only to confirm a content script loads on the three sites in Opera GX / Chrome. Don't build the real product on top of it.

## First tasks

1. Help decide the open items in `docs/PROJECT.md` §14 (build tooling: WXT vs plain Vite; license; badge design). Present trade-offs, let me choose.
2. Once decided, scaffold the real project (`src/`, tooling, lint, tests) and update `README.md` and `docs/PROJECT.md` to reflect the decisions.
3. Start with V1.0 for **Prime Video** only (see roadmap). Order changed 2026-11-22: Prime Video → Disney+ → Netflix.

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
