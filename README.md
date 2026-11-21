# Worth The Watch

IMDb ratings + watched status on Netflix, Prime Video and Disney+ tiles.
Free, local-first, no account.

> **Status:** setup — stack and architecture not decided yet.

## What it will do

- Show the IMDb rating and vote count on every browse tile.
- Show which titles you've already watched (dimmed / ✓).
- Keep your data in your browser. No account, no analytics.

Full project brief, research and roadmap: [`docs/PROJECT.md`](docs/PROJECT.md)

## Repo layout (for now)

```
worth-the-watch/
├─ docs/
│  └─ PROJECT.md              # project brief, research, roadmap, open decisions
├─ prototype/
│  └─ hello-extension/        # throwaway MV3 extension to test loading in Opera GX / Chrome
├─ CLAUDE.md                  # context for Claude Code
├─ .editorconfig
└─ .gitignore
```

The real source code (`src/`, tooling, tests) will be added once the stack is decided.

## Try the prototype

The prototype has no build step. It only checks that a content script loads on the three streaming sites.

**Opera GX**
1. Go to `opera://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select `prototype/hello-extension`
4. Open Netflix, Prime Video or Disney+ → a small "Worth The Watch" pill appears bottom-right, and the console logs `[Worth The Watch] loaded on …`

**Chrome:** same steps via `chrome://extensions`.

## Next steps

See §13 and §14 in [`docs/PROJECT.md`](docs/PROJECT.md):

1. Decide build tooling (WXT vs plain Vite) and license.
2. Verify IMDb dataset terms.
3. Sketch the badge, popup and dashboard.
4. Build the smallest working Netflix prototype and use it for a week.

## License

Not chosen yet (MIT recommended — see `docs/PROJECT.md` §14).
