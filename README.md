# Garntal

Garntal is a knitting pattern progress tracker — a sister app to [Garnval](https://garnval.is). Keep your patterns as row-by-row instructions, tap off rows as
you knit, and pick up exactly where you left off. Supports English, Icelandic, and Polish,
light/dark themes, and works entirely in your browser (patterns are stored locally).

**Live app:** <https://snaevarg.github.io/garnprjon/>

(The repo and URL keep the project's original working title, `garnprjon`; renaming them would
break existing users' bookmarks and localStorage.)

## Creating patterns

**＋ New pattern** opens a guided wizard: enter the pattern section by section (unique rows,
repeated blocks, setup + repeat, or open-ended "repeat until…" rows), or paste the whole
pattern text at once. Either way you land on a review screen showing the fully expanded
pattern exactly as the tracker will count it — tap any row to fix, split, or delete it before
saving. Unfinished wizard sessions autosave locally as a draft, so you can close the app
mid-transcription and pick up where you left off.

## Backing up your data

Everything lives in your browser's localStorage — there is no server. Use **Export data** in
the account menu (bottom of the sidebar) to download a JSON backup, and **Import data** to
restore it. Export regularly: on iOS Safari in particular, browser storage can be evicted
after about 7 days of not using the app.

## Development

Prerequisites: Node 22+, [pnpm](https://pnpm.io).

| Script              | What it does                    |
| ------------------- | ------------------------------- |
| `pnpm dev`          | Start the dev server            |
| `pnpm build`        | Production build to `dist/`     |
| `pnpm preview`      | Preview the production build    |
| `pnpm check`        | Type-check (svelte-check + tsc) |
| `pnpm test`         | Run tests in watch mode         |
| `pnpm test:run`     | Run tests once                  |
| `pnpm format`       | Format with Prettier            |
| `pnpm format:check` | Check formatting                |

The `design/` folder holds the approved design export — the source of truth for the UI. Do not
modify it. CI (GitHub Actions) runs format check, type check, tests, and build on every push,
and deploys `main` to GitHub Pages.
