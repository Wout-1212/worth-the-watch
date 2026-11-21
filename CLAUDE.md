# CLAUDE.md

Context for Claude Code working in this repository.

## Project

**Worth The Watch** — a free, privacy-first browser extension that shows IMDb ratings (with vote counts) and the user's watched status on the browse tiles of Netflix, Prime Video and Disney+.

The full brief is in `docs/PROJECT.md`. Read it before proposing architecture or writing code. It contains the market research, scope (V1 vs later), privacy promise, a *proposed* architecture, risks, roadmap and open decisions.

## Current state

- Stack and architecture are **not decided yet**. `docs/PROJECT.md` contains proposals, not final decisions.
- `prototype/hello-extension/` is a throwaway Manifest V3 extension used only to confirm a content script loads on the three sites in Opera GX / Chrome. Don't build the real product on top of it.

## First tasks

1. Help decide the open items in `docs/PROJECT.md` §14 (build tooling: WXT vs plain Vite; license; badge design). Present trade-offs, let me choose.
2. Once decided, scaffold the real project (`src/`, tooling, lint, tests) and update `README.md` and `docs/PROJECT.md` to reflect the decisions.
3. Start with V1.0 for Netflix only (see roadmap).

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
