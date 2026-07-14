# Garnprjón

Garnprjón is a knitting pattern progress tracker — a sister app to
[Garnval](https://garnval.is). Keep your patterns as row-by-row instructions, tap off rows as
you knit, and pick up exactly where you left off. Supports English, Icelandic, and Polish,
light/dark themes, and works entirely in your browser (patterns are stored locally).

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
modify it.
