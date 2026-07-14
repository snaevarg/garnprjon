# Garnprjón v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faithfully implement the approved Claude Design frontend (`design/Knitting Pattern Progress Tracker/Knit Tracker Garnval.dc.html`) as a working static webapp: a knitting pattern progress tracker with a pattern library, row-by-row tracking view, pattern editor, EN/ÍS/PL i18n, light/dark Catppuccin themes, and localStorage persistence.

**Architecture:** Plain Vite + Svelte 5 + TypeScript SPA (no router — a `view` state switches between `track` and `edit`, exactly as the prototype does). All domain logic (pattern operations, paste parser, progress derivation) is pure TypeScript in `src/lib/model/` with zero Svelte imports — this is the TDD surface. Persistence goes through a `StorageAdapter` interface (async signatures) so the v2 backend API client can replace `LocalStorageAdapter` without touching components. Done-state is stored **separately** from pattern content (a per-pattern list of done row-ids), so v3-ingested patterns arrive progress-free.

**Tech Stack:** Svelte 5 (runes), Vite 7, TypeScript, pnpm, Vitest + jsdom + @testing-library/svelte, Prettier + prettier-plugin-svelte, svelte-check, GitHub Actions → GitHub Pages.

## Global Constraints

- **Design source of truth:** `design/Knitting Pattern Progress Tracker/Knit Tracker Garnval.dc.html` (henceforth **DESIGN**). The other HTML file in that folder is a rejected earlier iteration — ignore it. When this plan says "port from DESIGN lines X–Y", open that file and transcribe the referenced styles/strings exactly.
- **Faithful implementation.** Do not "improve" layout, copy, colors, or interaction patterns beyond what this plan explicitly specifies. Native `window.prompt`/`window.confirm` are used where DESIGN uses them.
- **Row tapping is faithful to DESIGN:** only the _current_ row (first not-done row in pattern order) is tappable in the tracking view; the in-memory undo stack (40 deep) is the only way to un-mark a row. This was an explicit product decision — do not add toggle-any-row behavior.
- App working title: **Garnprjón** (`<title>` and README). UI copy stays as DESIGN's i18n tables (sidebar header is "Patterns"/"Uppskriftir"/"Wzory", not the app name).
- Vite `base: '/garnprjon/'` (deploys to default GitHub Pages URL).
- Use `100dvh` (not `100vh`) for full-height layout — mobile Safari URL-bar fix.
- Package manager: **pnpm**. Node 22.
- No runtime dependencies beyond `svelte`. No Tailwind, no router, no state library, no i18n library.
- `src/lib/model/`, `src/lib/storage/` must not import from Svelte or touch `window`/`document` (exception: `storage/local.ts` uses `localStorage`; export-file download DOM code lives in a component).
- Mutations follow DESIGN's undo semantics: structural mutations are undoable (snapshot pushed); continuous text-input edits (pattern name/size/notes, section names, row text), pattern selection, and prefs are **not** undoable.
- Every batch ends with: `pnpm format:check`, `pnpm check`, and `pnpm test:run` all passing, then a commit. Commit messages end with `Co-Authored-By:` trailer per repo convention.
- Mobile acceptance floor: no horizontal page scroll at 360 px viewport width in either view.

## Reference: DESIGN line map

| What                                                                       | DESIGN lines |
| -------------------------------------------------------------------------- | ------------ |
| Google Fonts links                                                         | 11–13        |
| Base CSS (focus, transitions, keyframes, reduced-motion)                   | 14–35        |
| Sidebar markup (patterns list, menus, langs, account)                      | 43–101       |
| Tracking view markup (header, sections, rows, FAB)                         | 105–178      |
| Editor markup (meta card, sections, rows, repeat controls)                 | 181–237      |
| Paste modal markup                                                         | 240–252      |
| Toast markup                                                               | 254–261      |
| I18N tables (en / is / pl)                                                 | 270–352      |
| THEMES (light/dark CSS variable values)                                    | 354–376      |
| ACCENT_DARK mapping                                                        | 378–384      |
| Seed data (`seed()`)                                                       | 433–469      |
| Paste parser (`parsePaste`)                                                | 534–548      |
| All dynamic styles (`renderVals`: button styles, row styles, FAB, sidebar) | 550–846      |

Fixed design-prop values (were configurable in the design tool; hardcode as constants): accent `#179299` (light) / `#81c8be` (dark), `onAccent` `#ffffff` (light) / `#232634` (dark), row text size **18px** ("large"), done style **strikethrough**.

## File structure

```
garnprjon/
├── .github/workflows/ci.yml        # lint+check+test+build, deploy to Pages on main
├── .gitignore, .prettierrc, .prettierignore
├── README.md
├── index.html                      # title, fonts, viewport, #app mount
├── package.json, tsconfig.json, vite.config.ts
├── docs/plans/                     # this plan
├── design/                         # existing design export (do not modify)
└── src/
    ├── main.ts                     # boot: storage → AppState.init() → mount(App)
    ├── App.svelte                  # layout shell, theme/lang/matchMedia effects, view switch
    ├── app.css                     # Catppuccin tokens (light + dark), global styles
    ├── test-setup.ts               # jest-dom matchers, matchMedia stub
    └── lib/
        ├── model/
        │   ├── types.ts            # Row, Section, Pattern, Library, ProgressMap, Prefs
        │   ├── ids.ts              # uid()
        │   ├── ops.ts              # pattern/section/row operations (pure)
        │   ├── progress.ts         # currentPos, totals, markDone, pruneDone (pure)
        │   ├── parse.ts            # parsePaste (pure)
        │   └── seed.ts             # first-run demo data
        ├── i18n/strings.ts         # I18N tables (en/is/pl) + fmt()
        ├── storage/
        │   ├── adapter.ts          # StorageAdapter interface, SCHEMA_VERSION
        │   ├── local.ts            # LocalStorageAdapter, envelopes, migrations
        │   └── export.ts           # buildExport / parseImport
        ├── state/app.svelte.ts     # AppState class ($state runes, undo, toasts)
        └── components/
            ├── Sidebar.svelte
            ├── TrackView.svelte
            ├── SectionCard.svelte
            ├── EditorView.svelte
            ├── EditorSection.svelte
            ├── PasteModal.svelte
            └── Toast.svelte
```

Tests live next to their subject: `src/lib/model/ops.test.ts`, `parse.test.ts`, `progress.test.ts`, `src/lib/storage/local.test.ts`, `export.test.ts`, `src/App.test.ts` (smoke).

---

## Batch 1 — Repo scaffolding, tooling, CI/deploy

**Batch acceptance criteria:**

- `pnpm dev` serves a placeholder page titled "Garnprjón".
- `pnpm format:check`, `pnpm check`, `pnpm test:run` (1 trivial test), `pnpm build` all pass.
- Push to `main` → GitHub Actions green → site live at `https://<user>.github.io/garnprjon/`.

### Task 1.1: Vite + Svelte + TS project with tooling

**Files:**

- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/App.svelte`, `src/app.css`, `src/test-setup.ts`, `src/lib/smoke.test.ts`, `.gitignore`, `.prettierrc`, `.prettierignore`, `README.md`

**Interfaces:**

- Produces: working `pnpm dev/build/check/test/test:run/format/format:check` scripts every later task relies on.

- [ ] **Step 1: Scaffold**

```bash
pnpm create vite@latest . --template svelte-ts
pnpm install
pnpm add -D vitest jsdom @testing-library/svelte @testing-library/jest-dom @testing-library/user-event prettier prettier-plugin-svelte
```

(If `create vite` refuses a non-empty directory, scaffold into a temp dir and move the generated files in — do not touch `design/` or `docs/`.)

- [ ] **Step 2: Configure**

`vite.config.ts` (replace generated file):

```ts
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { svelteTesting } from '@testing-library/svelte/vite';

export default defineConfig({
  base: '/garnprjon/',
  plugins: [svelte(), svelteTesting()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
```

Add to `tsconfig.json` compilerOptions types: `"types": ["vitest/globals", "@testing-library/jest-dom"]` and set `"test": { "globals": true }` in the vite config's `test` block.

`src/test-setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';

// jsdom has no matchMedia; components use it for the 900px breakpoint.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
```

`package.json` scripts:

```json
{
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview",
  "check": "svelte-check --tsconfig ./tsconfig.json",
  "test": "vitest",
  "test:run": "vitest run",
  "format": "prettier --write .",
  "format:check": "prettier --check ."
}
```

`.prettierrc`:

```json
{ "useTabs": false, "singleQuote": true, "printWidth": 100, "plugins": ["prettier-plugin-svelte"] }
```

`.prettierignore`: `design/`, `dist/`, `pnpm-lock.yaml`.

`.gitignore`: `node_modules/`, `dist/`, `.DS_Store`, `*.local`.

`index.html`: `<html lang="en">`, `<title>Garnprjón</title>`, standard viewport meta, the three Google Fonts lines copied verbatim from DESIGN lines 11–13, `<div id="app"></div>`, module script `/src/main.ts`.

Strip the generated demo app: `App.svelte` renders `<h1>Garnprjón</h1>` for now; `src/app.css` empty except `*{box-sizing:border-box}`; delete generated assets/counter files.

`README.md`: one-paragraph description (knitting pattern progress tracker, sister app to Garnval), prerequisites (Node 22, pnpm), the script table, note that `design/` holds the design source of truth.

- [ ] **Step 3: Trivial test to prove the harness**

`src/lib/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest';

describe('test harness', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 4: Verify all commands**

Run: `pnpm format && pnpm format:check && pnpm check && pnpm test:run && pnpm build`
Expected: all pass; `dist/index.html` references `/garnprjon/assets/...`.
Run `pnpm dev` and load the page — "Garnprjón" heading renders.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: scaffold Vite + Svelte 5 + TS with Vitest and Prettier"
```

### Task 1.2: CI + GitHub Pages deploy

**Files:**

- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Workflow**

```yaml
name: CI
on:
  push: { branches: [main] }
  pull_request:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm format:check
      - run: pnpm check
      - run: pnpm test:run
      - run: pnpm build
      - uses: actions/upload-pages-artifact@v3
        if: github.ref == 'refs/heads/main'
        with: { path: dist }
  deploy:
    if: github.ref == 'refs/heads/main'
    needs: test
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

(`pnpm/action-setup@v4` reads the version from `packageManager` in package.json — ensure `pnpm create vite` wrote one; if not, add e.g. `"packageManager": "pnpm@10.12.1"` matching your local `pnpm --version`.)

- [ ] **Step 2: Enable Pages + verify**

Manual (or `gh api`): repo Settings → Pages → Source = "GitHub Actions". Push to main. Expected: workflow green, placeholder page live at the Pages URL.

- [ ] **Step 3: Commit** (the workflow file was pushed in step 2; otherwise commit now)

```bash
git add .github && git commit -m "ci: test + build + deploy to GitHub Pages"
```

---

## Batch 2 — Domain model (TDD)

Pure TypeScript, no Svelte, no DOM. Every op treats its input as immutable and returns new objects (implementation may `structuredClone` then mutate the clone).

**Batch acceptance criteria:** all model tests pass; `src/lib/model/` has no imports from `svelte` or DOM globals.

### Task 2.1: Types, ids, pattern/section/row operations

**Files:**

- Create: `src/lib/model/types.ts`, `src/lib/model/ids.ts`, `src/lib/model/ops.ts`
- Test: `src/lib/model/ops.test.ts`

**Interfaces:**

- Produces (consumed by storage, state, seed, parser):

```ts
// types.ts — copy exactly
export interface Row {
  id: string;
  text: string;
}
export interface Section {
  id: string;
  name: string;
  rows: Row[];
}
export interface Pattern {
  id: string;
  name: string;
  size: string;
  notes: string;
  sections: Section[];
}
export interface Library {
  patterns: Pattern[];
  activePatternId: string | null;
}
/** patternId -> ids of rows marked done. Progress is deliberately separate from
 * pattern content: v3 LLM-ingested patterns arrive as bare Patterns with no progress. */
export type ProgressMap = Record<string, string[]>;
export type Lang = 'en' | 'is' | 'pl';
export interface Prefs {
  lang: Lang;
  dark: boolean;
}
```

```ts
// ids.ts
export function uid(): string; // Math.random().toString(36).slice(2, 10) — matches DESIGN line 415

// ops.ts — all pure; out-of-range moves return the input unchanged
export function createPattern(name: string, firstSectionName: string): Pattern;
export function duplicatePattern(
  src: Pattern,
  doneIds: string[],
  copySuffix: string,
): { pattern: Pattern; doneIds: string[] };
export function addSection(p: Pattern, name: string): Pattern;
export function deleteSection(p: Pattern, si: number): Pattern;
export function moveSection(p: Pattern, si: number, dir: -1 | 1): Pattern;
export function addRow(p: Pattern, si: number): Pattern; // empty text
export function setRowText(p: Pattern, si: number, ri: number, text: string): Pattern;
export function moveRow(p: Pattern, si: number, ri: number, dir: -1 | 1): Pattern;
export function deleteRow(p: Pattern, si: number, ri: number): Pattern;
export function duplicateRow(p: Pattern, si: number, ri: number, copies: number): Pattern; // inserts after ri, fresh ids
export function repeatRows(p: Pattern, si: number, x: number, y: number, n: number): Pattern | null;
// repeatRows: 1-based inclusive range x..y repeated n times, copies inserted after row y,
// fresh ids. Returns null when invalid: !x || !y || !n || x < 1 || y < x || y > rows.length || n < 1
// (DESIGN lines 735–745). Callers toast t.invalidRange on null.
```

- [ ] **Step 1: Write failing tests** — `src/lib/model/ops.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  createPattern,
  duplicatePattern,
  addSection,
  deleteSection,
  moveSection,
  addRow,
  setRowText,
  moveRow,
  deleteRow,
  duplicateRow,
  repeatRows,
} from './ops';
import type { Pattern } from './types';

function fixture(): Pattern {
  const p = addSection(addSection(createPattern('Sock', 'Cuff'), 'Leg'), '');
  // Cuff gets 3 rows A,B,C; Leg gets 1 row D
  let q = addRow(addRow(addRow(p, 0), 0), 0);
  q = setRowText(setRowText(setRowText(q, 0, 0, 'A'), 0, 1, 'B'), 0, 2, 'C');
  q = setRowText(addRow(q, 1), 1, 0, 'D');
  return q;
}
const texts = (p: Pattern, si: number) => p.sections[si].rows.map((r) => r.text);

describe('createPattern', () => {
  it('creates a named pattern with one empty section', () => {
    const p = createPattern('Sock', 'New section');
    expect(p.name).toBe('Sock');
    expect(p.size).toBe('');
    expect(p.notes).toBe('');
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0].name).toBe('New section');
    expect(p.sections[0].rows).toEqual([]);
    expect(p.id).toBeTruthy();
  });
});

describe('immutability', () => {
  it('ops do not mutate their input', () => {
    const p = fixture();
    const before = JSON.stringify(p);
    duplicateRow(p, 0, 0, 2);
    deleteSection(p, 0);
    repeatRows(p, 0, 1, 2, 3);
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('sections', () => {
  it('moveSection swaps neighbours and clamps at edges', () => {
    const p = fixture();
    expect(moveSection(p, 0, 1).sections.map((s) => s.name)).toEqual(['Leg', 'Cuff', '']);
    expect(moveSection(p, 0, -1)).toBe(p); // unchanged reference at edge
    expect(moveSection(p, 2, 1)).toBe(p);
  });
  it('deleteSection removes by index', () => {
    expect(deleteSection(fixture(), 1).sections.map((s) => s.name)).toEqual(['Cuff', '']);
  });
});

describe('rows', () => {
  it('moveRow swaps neighbours and clamps at edges', () => {
    const p = fixture();
    expect(texts(moveRow(p, 0, 2, -1), 0)).toEqual(['A', 'C', 'B']);
    expect(moveRow(p, 0, 0, -1)).toBe(p);
    expect(moveRow(p, 0, 2, 1)).toBe(p);
  });
  it('deleteRow removes by index', () => {
    expect(texts(deleteRow(fixture(), 0, 1), 0)).toEqual(['A', 'C']);
  });
  it('duplicateRow inserts n copies after ri with fresh ids', () => {
    const p = fixture();
    const q = duplicateRow(p, 0, 1, 2);
    expect(texts(q, 0)).toEqual(['A', 'B', 'B', 'B', 'C']);
    const ids = q.sections[0].rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('repeatRows', () => {
  it('repeats an inclusive 1-based range n times after row y', () => {
    const q = repeatRows(fixture(), 0, 1, 2, 2)!;
    expect(texts(q, 0)).toEqual(['A', 'B', 'A', 'B', 'A', 'B', 'C']);
  });
  it('rejects invalid ranges', () => {
    const p = fixture();
    expect(repeatRows(p, 0, 0, 2, 1)).toBeNull(); // x < 1
    expect(repeatRows(p, 0, 2, 1, 1)).toBeNull(); // y < x
    expect(repeatRows(p, 0, 1, 4, 1)).toBeNull(); // y > rows.length
    expect(repeatRows(p, 0, 1, 2, 0)).toBeNull(); // n < 1
    expect(repeatRows(p, 0, NaN, 2, 1)).toBeNull();
  });
  it('inserted copies have fresh ids', () => {
    const p = fixture();
    const q = repeatRows(p, 0, 1, 1, 1)!;
    expect(q.sections[0].rows[1].text).toBe('A');
    expect(q.sections[0].rows[1].id).not.toBe(p.sections[0].rows[0].id);
  });
});

describe('duplicatePattern', () => {
  it('re-ids everything, appends suffix, and remaps done row ids', () => {
    const p = fixture();
    const doneIds = [p.sections[0].rows[0].id, p.sections[1].rows[0].id];
    const { pattern: c, doneIds: newDone } = duplicatePattern(p, doneIds, ' (copy)');
    expect(c.name).toBe('Sock (copy)');
    expect(c.id).not.toBe(p.id);
    expect(c.sections.map((s) => s.rows.map((r) => r.text))).toEqual(
      p.sections.map((s) => s.rows.map((r) => r.text)),
    );
    // no id survives
    const oldIds = new Set([
      p.id,
      ...p.sections.flatMap((s) => [s.id, ...s.rows.map((r) => r.id)]),
    ]);
    for (const s of c.sections) for (const r of s.rows) expect(oldIds.has(r.id)).toBe(false);
    // progress carried across via positional remap
    expect(newDone).toEqual([c.sections[0].rows[0].id, c.sections[1].rows[0].id]);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL (modules don't exist).

- [ ] **Step 3: Implement** `ids.ts`, `types.ts` (verbatim from the Interfaces block above) and `ops.ts`. Reference implementation:

```ts
// ops.ts
import { uid } from './ids';
import type { Pattern, Row, Section } from './types';

const clone = <T>(x: T): T => structuredClone(x);
const freshRow = (text: string): Row => ({ id: uid(), text });

export function createPattern(name: string, firstSectionName: string): Pattern {
  return {
    id: uid(),
    name,
    size: '',
    notes: '',
    sections: [{ id: uid(), name: firstSectionName, rows: [] }],
  };
}

export function duplicatePattern(src: Pattern, doneIds: string[], copySuffix: string) {
  const pattern = clone(src);
  const idMap = new Map<string, string>();
  pattern.id = uid();
  pattern.name = src.name + copySuffix;
  for (const s of pattern.sections) {
    s.id = uid();
    for (const r of s.rows) {
      const next = uid();
      idMap.set(r.id, next);
      r.id = next;
    }
  }
  return { pattern, doneIds: doneIds.flatMap((id) => (idMap.has(id) ? [idMap.get(id)!] : [])) };
}

export function addSection(p: Pattern, name: string): Pattern {
  const q = clone(p);
  q.sections.push({ id: uid(), name, rows: [] });
  return q;
}
export function deleteSection(p: Pattern, si: number): Pattern {
  const q = clone(p);
  q.sections.splice(si, 1);
  return q;
}
export function moveSection(p: Pattern, si: number, dir: -1 | 1): Pattern {
  const j = si + dir;
  if (j < 0 || j >= p.sections.length) return p;
  const q = clone(p);
  [q.sections[si], q.sections[j]] = [q.sections[j], q.sections[si]];
  return q;
}
export function addRow(p: Pattern, si: number): Pattern {
  const q = clone(p);
  q.sections[si].rows.push(freshRow(''));
  return q;
}
export function setRowText(p: Pattern, si: number, ri: number, text: string): Pattern {
  const q = clone(p);
  q.sections[si].rows[ri].text = text;
  return q;
}
export function moveRow(p: Pattern, si: number, ri: number, dir: -1 | 1): Pattern {
  const rows = p.sections[si].rows;
  const j = ri + dir;
  if (j < 0 || j >= rows.length) return p;
  const q = clone(p);
  const r = q.sections[si].rows;
  [r[ri], r[j]] = [r[j], r[ri]];
  return q;
}
export function deleteRow(p: Pattern, si: number, ri: number): Pattern {
  const q = clone(p);
  q.sections[si].rows.splice(ri, 1);
  return q;
}
export function duplicateRow(p: Pattern, si: number, ri: number, copies: number): Pattern {
  const q = clone(p);
  const rows = q.sections[si].rows;
  rows.splice(ri + 1, 0, ...Array.from({ length: copies }, () => freshRow(rows[ri].text)));
  return q;
}
export function repeatRows(
  p: Pattern,
  si: number,
  x: number,
  y: number,
  n: number,
): Pattern | null {
  const len = p.sections[si].rows.length;
  if (!x || !y || !n || x < 1 || y < x || y > len || n < 1) return null;
  const q = clone(p);
  const rows = q.sections[si].rows;
  const block = rows.slice(x - 1, y);
  const copies: Row[] = [];
  for (let i = 0; i < n; i++) for (const r of block) copies.push(freshRow(r.text));
  rows.splice(y, 0, ...copies);
  return q;
}
```

- [ ] **Step 4: Run to verify pass** — `pnpm test:run` → all ops tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/model && git commit -m "feat(model): pattern types and pure section/row operations"
```

### Task 2.2: Progress derivation

**Files:**

- Create: `src/lib/model/progress.ts`
- Test: `src/lib/model/progress.test.ts`

**Interfaces:**

- Produces:

```ts
export interface RowPos {
  si: number;
  ri: number;
  sectionId: string;
  rowId: string;
}
export interface Totals {
  done: number;
  total: number;
  pct: number;
} // pct rounded, 0 when total 0
export function currentPos(p: Pattern, done: ReadonlySet<string>): RowPos | null; // first not-done row in order; null if all done or no rows
export function totals(p: Pattern, done: ReadonlySet<string>): Totals;
export function sectionTotals(
  s: Section,
  done: ReadonlySet<string>,
): Totals & { complete: boolean }; // complete = total > 0 && done === total
export function pruneDone(p: Pattern, doneIds: string[]): string[]; // drop ids no longer present in p
```

- [ ] **Step 1: Write failing tests** — `src/lib/model/progress.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { currentPos, totals, sectionTotals, pruneDone } from './progress';
import type { Pattern } from './types';

const p: Pattern = {
  id: 'p1',
  name: 'P',
  size: '',
  notes: '',
  sections: [
    {
      id: 's1',
      name: 'Cuff',
      rows: [
        { id: 'r1', text: 'A' },
        { id: 'r2', text: 'B' },
      ],
    },
    { id: 's2', name: 'Leg', rows: [{ id: 'r3', text: 'C' }] },
    { id: 's3', name: 'Empty', rows: [] },
  ],
};

describe('currentPos', () => {
  it('finds the first not-done row across sections', () => {
    expect(currentPos(p, new Set(['r1']))).toEqual({ si: 0, ri: 1, sectionId: 's1', rowId: 'r2' });
    expect(currentPos(p, new Set(['r1', 'r2']))).toEqual({
      si: 1,
      ri: 0,
      sectionId: 's2',
      rowId: 'r3',
    });
  });
  it('returns null when all rows done or pattern empty', () => {
    expect(currentPos(p, new Set(['r1', 'r2', 'r3']))).toBeNull();
    expect(currentPos({ ...p, sections: [] }, new Set())).toBeNull();
  });
});

describe('totals', () => {
  it('counts across sections and rounds pct', () => {
    expect(totals(p, new Set(['r1', 'r3']))).toEqual({ done: 2, total: 3, pct: 67 });
    expect(totals({ ...p, sections: [] }, new Set())).toEqual({ done: 0, total: 0, pct: 0 });
  });
});

describe('sectionTotals', () => {
  it('flags completeness; empty section is never complete', () => {
    expect(sectionTotals(p.sections[0], new Set(['r1', 'r2']))).toEqual({
      done: 2,
      total: 2,
      pct: 100,
      complete: true,
    });
    expect(sectionTotals(p.sections[2], new Set())).toEqual({
      done: 0,
      total: 0,
      pct: 0,
      complete: false,
    });
  });
});

describe('pruneDone', () => {
  it('drops ids not present in the pattern', () => {
    expect(pruneDone(p, ['r1', 'gone', 'r3'])).toEqual(['r1', 'r3']);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL.

- [ ] **Step 3: Implement** `progress.ts`:

```ts
import type { Pattern, Section } from './types';

export interface RowPos {
  si: number;
  ri: number;
  sectionId: string;
  rowId: string;
}
export interface Totals {
  done: number;
  total: number;
  pct: number;
}

export function currentPos(p: Pattern, done: ReadonlySet<string>): RowPos | null {
  for (let si = 0; si < p.sections.length; si++) {
    const s = p.sections[si];
    for (let ri = 0; ri < s.rows.length; ri++) {
      if (!done.has(s.rows[ri].id)) return { si, ri, sectionId: s.id, rowId: s.rows[ri].id };
    }
  }
  return null;
}

function count(rows: { id: string }[], done: ReadonlySet<string>): Totals {
  const total = rows.length;
  const doneCount = rows.filter((r) => done.has(r.id)).length;
  return { done: doneCount, total, pct: total ? Math.round((doneCount / total) * 100) : 0 };
}

export function totals(p: Pattern, done: ReadonlySet<string>): Totals {
  return count(
    p.sections.flatMap((s) => s.rows),
    done,
  );
}

export function sectionTotals(
  s: Section,
  done: ReadonlySet<string>,
): Totals & { complete: boolean } {
  const t = count(s.rows, done);
  return { ...t, complete: t.total > 0 && t.done === t.total };
}

export function pruneDone(p: Pattern, doneIds: string[]): string[] {
  const present = new Set(p.sections.flatMap((s) => s.rows.map((r) => r.id)));
  return doneIds.filter((id) => present.has(id));
}
```

- [ ] **Step 4: Run to verify pass**, then **Step 5: Commit** `feat(model): progress derivation`.

### Task 2.3: Seed data

**Files:**

- Create: `src/lib/model/seed.ts`
- Test: `src/lib/model/seed.test.ts`

**Interfaces:**

- Produces: `export function seed(): { library: Library; progress: ProgressMap }`

Port DESIGN lines 433–469 exactly: two patterns, "Winter Socks" (7 sections; row texts and counts verbatim from DESIGN, done rows: Cuff all 12, Leg first 18 of 24) and "Chunky Ribbed Beanie" (3 sections; done: Brim all 8, Body first 6 of 22). In DESIGN, done was a boolean on each row; here, collect those rows' ids into `progress[pattern.id]`. Reuse DESIGN's helper style (`rep(text, n, doneN)`, `alt(a, b, n, doneN)`) adapted to also emit done ids. `library.activePatternId` = Winter Socks id.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from 'vitest';
import { seed } from './seed';
import { totals } from './progress';

describe('seed', () => {
  it('creates the two demo patterns with correct shape and progress', () => {
    const { library, progress } = seed();
    expect(library.patterns.map((p) => p.name)).toEqual(['Winter Socks', 'Chunky Ribbed Beanie']);
    expect(library.activePatternId).toBe(library.patterns[0].id);
    const socks = library.patterns[0];
    expect(socks.sections.map((s) => s.name)).toEqual([
      'Cuff',
      'Leg',
      'Heel flap',
      'Heel turn',
      'Gusset',
      'Foot',
      'Toe',
    ]);
    expect(socks.sections[0].rows).toHaveLength(12);
    const socksTotals = totals(socks, new Set(progress[socks.id]));
    expect(socksTotals.done).toBe(30); // 12 cuff + 18 leg
    const hat = library.patterns[1];
    expect(totals(hat, new Set(progress[hat.id])).done).toBe(14); // 8 brim + 6 body
  });
  it('generates unique ids per call', () => {
    expect(seed().library.patterns[0].id).not.toBe(seed().library.patterns[0].id);
  });
});
```

- [ ] **Step 2: verify failure. Step 3: implement (transcribe every row string from DESIGN 433–469 verbatim). Step 4: verify pass. Step 5: Commit** `feat(model): first-run seed data`.

---

## Batch 3 — Bulk-paste parser (TDD)

**Batch acceptance criteria:** parser matches DESIGN lines 534–548 behavior exactly, incl. i18n row-prefix stripping.

### Task 3.1: parsePaste

**Files:**

- Create: `src/lib/model/parse.ts`
- Test: `src/lib/model/parse.test.ts`

**Interfaces:**

- Produces: `export function parsePaste(text: string, fallbackSectionName: string): Section[]`

Rules (from DESIGN):

1. Split on `/\r?\n/`; trim each line; skip empty lines.
2. A line matching `/^([^:]{1,48}):\s*$/` starts a new section named by the captured group (trimmed).
3. Any other line becomes a row in the current section; if none exists yet, create one named `fallbackSectionName`.
4. Row text strips a leading row prefix: `/^(row|umferð|rząd)\s*\d+\s*[:.)\-]?\s*/i`. If stripping leaves an empty string, keep the original trimmed line.
5. Returns `Section[]` with fresh ids; rows carry no done state (progress is separate).

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from 'vitest';
import { parsePaste } from './parse';

const names = (s: ReturnType<typeof parsePaste>) => s.map((x) => x.name);
const rows = (s: ReturnType<typeof parsePaste>, i: number) => s[i].rows.map((r) => r.text);

describe('parsePaste', () => {
  it('turns colon-terminated lines into sections, others into rows', () => {
    const out = parsePaste('Cuff:\nCast on 64 sts\nK2, p2 rib\n\nLeg:\nKnit all sts\n', 'Imported');
    expect(names(out)).toEqual(['Cuff', 'Leg']);
    expect(rows(out, 0)).toEqual(['Cast on 64 sts', 'K2, p2 rib']);
    expect(rows(out, 1)).toEqual(['Knit all sts']);
  });
  it('creates a fallback section for rows before any header', () => {
    const out = parsePaste('Cast on 20\nCuff:\nrib', 'Imported');
    expect(names(out)).toEqual(['Imported', 'Cuff']);
    expect(rows(out, 0)).toEqual(['Cast on 20']);
  });
  it('strips Row/Umferð/Rząd N prefixes case-insensitively, with :, ., ), - separators', () => {
    const out = parsePaste(
      ['S:', 'Row 1: knit', 'row 2. purl', 'ROW 3) k2tog', 'Umferð 4 - sl1', 'Rząd 5 knit'].join(
        '\n',
      ),
      'Imported',
    );
    expect(rows(out, 0)).toEqual(['knit', 'purl', 'k2tog', 'sl1', 'knit']);
  });
  it('a bare "Row 6:" line is a section header (colon rule is checked first)', () => {
    // Faithful to DESIGN: the header regex wins over prefix-stripping. Do not special-case this.
    const out = parsePaste('Row 6:\nknit', 'Imported');
    expect(names(out)).toEqual(['Row 6']);
    expect(rows(out, 0)).toEqual(['knit']);
  });
  it('keeps the original line when prefix-stripping would leave it empty', () => {
    // 'Row 6' with trailing text-less separator other than colon, e.g. 'Row 6.'
    const out = parsePaste('S:\nRow 6.', 'Imported');
    expect(rows(out, 0)).toEqual(['Row 6.']);
  });
  it('treats a line with text after the colon as a row, not a section', () => {
    const out = parsePaste('Cuff: k2 p2', 'Imported');
    expect(names(out)).toEqual(['Imported']);
    expect(rows(out, 0)).toEqual(['Cuff: k2 p2']);
  });
  it('section names longer than 48 chars are rows', () => {
    const long = 'x'.repeat(49) + ':';
    expect(names(parsePaste(long, 'Imported'))).toEqual(['Imported']);
  });
  it('handles CRLF and whitespace-only lines', () => {
    const out = parsePaste('A:\r\n  \r\nknit\r\n', 'Imported');
    expect(rows(out, 0)).toEqual(['knit']);
  });
  it('returns [] for empty/blank input', () => {
    expect(parsePaste('', 'Imported')).toEqual([]);
    expect(parsePaste('\n  \n', 'Imported')).toEqual([]);
  });
});
```

- [ ] **Step 2: verify failure. Step 3: implement (port DESIGN 534–548 to typed code, using `uid()` from ids.ts). Step 4: verify pass. Step 5: Commit** `feat(model): bulk-paste pattern parser`.

---

## Batch 4 — Storage layer (TDD)

**Batch acceptance criteria:** localStorage round-trip with versioned envelopes; corrupt data is backed up (not silently destroyed) before falling back; export/import round-trips; a registered migration runs on load.

### Task 4.1: StorageAdapter + LocalStorageAdapter with migrations

**Files:**

- Create: `src/lib/storage/adapter.ts`, `src/lib/storage/local.ts`
- Test: `src/lib/storage/local.test.ts`

**Interfaces:**

```ts
// adapter.ts
import type { Library, Prefs, ProgressMap } from '../model/types';
export const SCHEMA_VERSION = 1;
export interface AppData {
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
}
export interface StorageAdapter {
  load(): Promise<AppData>; // applies migrations; falls back to seed()+default prefs when nothing stored
  saveLibrary(lib: Library): Promise<void>;
  saveProgress(p: ProgressMap): Promise<void>;
  savePrefs(p: Prefs): Promise<void>;
}
export const DEFAULT_PREFS: Prefs = { lang: 'en', dark: false };
```

```ts
// local.ts
export type Migration = (data: unknown) => unknown; // migrates v -> v+1
export const MIGRATIONS: Record<'library' | 'progress' | 'prefs', Migration[]> = {
  library: [],
  progress: [],
  prefs: [],
}; // index i migrates schema version i+1 -> i+2; empty at v1
export class LocalStorageAdapter implements StorageAdapter {
  /* ... */
}
```

Storage keys: `garnprjon.library`, `garnprjon.progress`, `garnprjon.prefs`. Each value is an envelope `{ v: number, data: <payload> }`. On read: missing key → fallback; JSON parse failure, non-envelope shape, or `v > SCHEMA_VERSION` → **copy the raw string to `<key>.corrupt.<Date.now()>` first**, then fallback (never silently destroy a knitter's data); `v < SCHEMA_VERSION` → run `MIGRATIONS[store]` from index `v-1` upward, then return. Fallbacks: library+progress from `seed()` **only when the library key is missing entirely**; a present-but-corrupt library also seeds, but after backup. Missing/corrupt prefs → `DEFAULT_PREFS`. Saves are fire-and-forget JSON writes wrapped in try/catch (quota errors must not crash the app).

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { LocalStorageAdapter, MIGRATIONS } from './local';
import { SCHEMA_VERSION } from './adapter';
import { seed } from '../model/seed';

beforeEach(() => localStorage.clear());

describe('LocalStorageAdapter', () => {
  it('seeds on first run and persists the seed', async () => {
    const a = new LocalStorageAdapter();
    const d = await a.load();
    expect(d.library.patterns).toHaveLength(2);
    expect(d.prefs).toEqual({ lang: 'en', dark: false });
    expect(JSON.parse(localStorage.getItem('garnprjon.library')!).v).toBe(SCHEMA_VERSION);
  });
  it('round-trips saves', async () => {
    const a = new LocalStorageAdapter();
    const { library, progress } = seed();
    library.patterns[0].name = 'Renamed';
    await a.saveLibrary(library);
    await a.saveProgress(progress);
    await a.savePrefs({ lang: 'is', dark: true });
    const d = await new LocalStorageAdapter().load();
    expect(d.library.patterns[0].name).toBe('Renamed');
    expect(d.prefs).toEqual({ lang: 'is', dark: true });
    expect(d.progress).toEqual(progress);
  });
  it('backs up corrupt data before falling back', async () => {
    localStorage.setItem('garnprjon.library', '{not json');
    await new LocalStorageAdapter().load();
    const backupKeys = Object.keys(localStorage).filter((k) =>
      k.startsWith('garnprjon.library.corrupt.'),
    );
    expect(backupKeys).toHaveLength(1);
    expect(localStorage.getItem(backupKeys[0])).toBe('{not json');
  });
  it('treats a future schema version as corrupt (backup + fallback)', async () => {
    localStorage.setItem('garnprjon.library', JSON.stringify({ v: SCHEMA_VERSION + 1, data: {} }));
    const d = await new LocalStorageAdapter().load();
    expect(d.library.patterns).toHaveLength(2); // seeded
    expect(Object.keys(localStorage).some((k) => k.startsWith('garnprjon.library.corrupt.'))).toBe(
      true,
    );
  });
  it('runs registered migrations on older versions', async () => {
    // Convention: an envelope at version v needs MIGRATIONS[store][v], [v+1], …,
    // [SCHEMA_VERSION - 1] applied in order. With SCHEMA_VERSION = 1, a v:0 envelope
    // runs MIGRATIONS[store][0] only.
    localStorage.setItem('garnprjon.prefs', JSON.stringify({ v: 0, data: { language: 'is' } }));
    MIGRATIONS.prefs.push((old) => ({ lang: (old as { language: string }).language, dark: false }));
    try {
      const d = await new LocalStorageAdapter().load();
      expect(d.prefs).toEqual({ lang: 'is', dark: false });
    } finally {
      MIGRATIONS.prefs.length = 0;
    }
  });
});
```

**Migration convention (document it in a comment in `local.ts`):** an envelope at version `v` is upgraded by applying `MIGRATIONS[store][v]`, `[v+1]`, …, `[SCHEMA_VERSION - 1]` in order. The registries are empty at v1; the test above registers a temporary fake migration to prove the machinery.

- [ ] **Step 2: verify failure. Step 3: implement. Step 4: verify pass. Step 5: Commit** `feat(storage): localStorage adapter with versioned envelopes and migrations`.

### Task 4.2: Export / import

**Files:**

- Create: `src/lib/storage/export.ts`
- Test: `src/lib/storage/export.test.ts`

**Interfaces:**

```ts
export interface ExportFile {
  app: 'garnprjon';
  v: number; // SCHEMA_VERSION at export time
  exportedAt: string; // ISO timestamp
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
}
export function buildExport(data: AppData): string; // pretty-printed JSON
export function parseImport(text: string): AppData; // throws Error('invalid') on anything not a valid export; runs MIGRATIONS for older v
export function exportFilename(now: Date): string; // `garnprjon-export-YYYY-MM-DD.json`
```

Validation in `parseImport`: JSON parses; `app === 'garnprjon'`; `typeof v === 'number'` and `v <= SCHEMA_VERSION`; `library.patterns` is an array. Older `v` runs the same `MIGRATIONS` registries as local.ts. Anything else throws.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from 'vitest';
import { buildExport, parseImport, exportFilename } from './export';
import { DEFAULT_PREFS } from './adapter';
import { seed } from '../model/seed';

const data = () => ({ ...seed(), prefs: DEFAULT_PREFS });

describe('export/import', () => {
  it('round-trips', () => {
    const d = data();
    expect(parseImport(buildExport(d))).toEqual(d);
  });
  it('rejects garbage, wrong app, and future versions', () => {
    expect(() => parseImport('nope')).toThrow();
    expect(() => parseImport('{}')).toThrow();
    expect(() => parseImport(JSON.stringify({ app: 'other', v: 1 }))).toThrow();
    const future = JSON.parse(buildExport(data()));
    future.v = 999;
    expect(() => parseImport(JSON.stringify(future))).toThrow();
  });
  it('names files by date', () => {
    expect(exportFilename(new Date('2026-07-14T10:00:00Z'))).toBe(
      'garnprjon-export-2026-07-14.json',
    );
  });
});
```

- [ ] **Step 2: verify failure. Step 3: implement. Step 4: verify pass. Step 5: Commit** `feat(storage): versioned JSON export/import`.

---

## Batch 5 — i18n strings + app state store

**Batch acceptance criteria:** `AppState` unit tests pass (undo push/pop/cap, toast replace, mutate persistence); i18n tables complete for all three languages including the new export/import keys.

### Task 5.1: i18n

**Files:**

- Create: `src/lib/i18n/strings.ts`
- Test: `src/lib/i18n/strings.test.ts`

**Interfaces:**

```ts
import type { Lang } from '../model/types';
export type Strings = typeof I18N.en;
export const I18N: Record<Lang, Strings>;
export function fmt(s: string, vals: Record<string, string | number>): string; // replaces {key} occurrences (DESIGN line 488)
```

Copy the `en`, `is`, `pl` tables **verbatim** from DESIGN lines 270–352 (every key, every string, including `＋` characters and typographic quotes). Then add five new keys to each language (not in DESIGN — these are for the export/import escape hatch):

| key             | en                                                                                 | is                                                                                             | pl                                                                                       |
| --------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `exportData`    | `Export data`                                                                      | `Flytja út gögn`                                                                               | `Eksportuj dane`                                                                         |
| `importData`    | `Import data`                                                                      | `Flytja inn gögn`                                                                              | `Importuj dane`                                                                          |
| `importConfirm` | `Replace all local data with the imported file? Current data will be overwritten.` | `Skipta út öllum staðbundnum gögnum fyrir innfluttu skrána? Núverandi gögn verða yfirskrifuð.` | `Zastąpić wszystkie lokalne dane zaimportowanym plikiem? Obecne dane zostaną nadpisane.` |
| `importDone`    | `Data imported`                                                                    | `Gögn flutt inn`                                                                               | `Dane zaimportowane`                                                                     |
| `importInvalid` | `Could not import: not a valid Garnprjón export file`                              | `Tókst ekki að flytja inn: ekki gild Garnprjón-skrá`                                           | `Nie można zaimportować: nieprawidłowy plik Garnprjón`                                   |

- [ ] **Step 1: Write failing tests** — `src/lib/i18n/strings.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { I18N, fmt } from './strings';

describe('i18n', () => {
  it('all languages share the identical key set', () => {
    const en = Object.keys(I18N.en).sort();
    expect(Object.keys(I18N.is).sort()).toEqual(en);
    expect(Object.keys(I18N.pl).sort()).toEqual(en);
  });
  it('includes the new export/import keys', () => {
    expect(I18N.en.exportData).toBe('Export data');
    expect(I18N.is.importDone).toBe('Gögn flutt inn');
  });
  it('spot-checks verbatim DESIGN strings', () => {
    expect(I18N.is.undo).toBe('Afturkalla');
    expect(I18N.pl.patterns).toBe('Wzory');
    expect(I18N.en.pasteHint).toContain('“Cuff:”');
  });
  it('fmt replaces all occurrences of each placeholder', () => {
    expect(fmt('a {n} b {n} c {m}', { n: 2, m: 'x' })).toBe('a 2 b 2 c x');
  });
});
```

- [ ] **Step 2–4: verify failure → implement → verify pass. Step 5: Commit** `feat(i18n): EN/IS/PL string tables`.

### Task 5.2: AppState store

**Files:**

- Create: `src/lib/state/app.svelte.ts`
- Test: `src/lib/state/app.svelte.test.ts`

**Interfaces (consumed by every component via `getContext('app')`):**

```ts
import type { Library, Pattern, Prefs, ProgressMap } from '../model/types';
import type { AppData, StorageAdapter } from '../storage/adapter';
import type { Strings } from '../i18n/strings';

export type View = 'track' | 'edit';
export interface ToastState { msg: string; undoable: boolean }

export class AppState {
  // persisted state
  library = $state<Library>(...);
  progress = $state<ProgressMap>({});
  prefs = $state<Prefs>(...);
  // ui state
  view = $state<View>('track');
  sidebarOpen = $state(false);
  isWide = $state(false);
  expanded = $state<Record<string, boolean>>({}); // section id -> explicit override
  menuFor = $state<string | null>(null);          // pattern id whose ⋯ menu is open
  accountMenu = $state(false);
  toast = $state<ToastState | null>(null);
  pasteOpen = $state(false);
  pasteText = $state('');
  canUndo = $state(false);

  constructor(storage: StorageAdapter) {}
  async init(): Promise<void>;                          // storage.load() -> populate state
  get t(): Strings;                                     // I18N[this.prefs.lang]
  get activePattern(): Pattern | null;                  // by activePatternId, else patterns[0], else null
  get activeDone(): ReadonlySet<string>;                // Set(progress[activePattern.id] ?? [])

  /** Clone-mutate-persist. fn edits the drafts in place; return false to abort.
   *  undoable defaults to true; snapshot (library+progress JSON) pushed BEFORE applying, capped at 40. */
  mutate(fn: (lib: Library, prog: ProgressMap) => void | false, opts?: { undoable?: boolean }): void;
  undo(): void;                                         // pop, restore, persist, toast(t.undone, not undoable)
  showToast(msg: string, undoable: boolean): void;      // 4s timer, replaces current
  setLang(lang: Lang): void;                            // persists prefs; not undoable
  toggleDark(): void;                                   // persists prefs; not undoable
  replaceAllData(data: AppData): void;                  // import path: replace all three stores, persist all, clear undo stack
}
```

Implementation notes:

- Runes in a `.svelte.ts` file; `mutate` clones via `structuredClone($state.snapshot(this.library))` (ditto progress), runs `fn`, persists via the adapter (fire-and-forget `void`), reassigns state.
- `canUndo` is plain `$state` updated whenever the stack changes (the stack itself is a private non-reactive array).
- Toast timer: `clearTimeout` before setting a new one (DESIGN lines 520–524).
- The store never calls `window.prompt/confirm` and never touches `document` — components own all DOM interop (theme attribute, dialogs, file download). This keeps the store testable in plain jsdom.

- [ ] **Step 1: Write failing tests** (construct with `new LocalStorageAdapter()`, `localStorage.clear()` in `beforeEach`, `await app.init()`):
  - `mutate` applies the edit, persists (fresh adapter `load()` sees it), and sets `canUndo`.
  - `mutate` with `undoable: false` leaves `canUndo` false.
  - `mutate` returning `false` changes nothing.
  - `undo()` restores both library and progress to pre-mutation values and shows the `Afturkallað`/`Undone` toast (assert via `app.toast`).
  - undo stack caps at 40: apply 45 mutations, then 45 undos → state equals the state after mutation #5, `canUndo` false.
  - `showToast` replaces an existing toast.
  - Use `vi.useFakeTimers()` to assert the toast clears after 4000 ms.
- [ ] **Step 2–4: verify failure → implement → verify pass. Step 5: Commit** `feat(state): AppState store with snapshot undo and toasts`.

---

## Batch 6 — Theme CSS, app shell, sidebar

From here on, tasks are UI ports of DESIGN. The styling approach: DESIGN uses inline styles everywhere; port them into each component's `<style>` block (classes) or keep dynamic ones as inline `style:` directives where they depend on state (bar widths, current-row highlight). Copy exact values — px sizes, radii, colors as `var(--…)`, font stacks — from the referenced DESIGN lines. **Do not eyeball or approximate.**

**Batch acceptance criteria:**

- App boots showing the sidebar with both seed patterns, their progress bars and labels ("30/118 rows" for Winter Socks, "14/41 rows" for the beanie), and the tracking view behind it.
- Dark toggle flips the whole app between Latte and Frappé palettes and persists across reload.
- Language buttons switch all visible strings and persist.
- <900 px: sidebar is off-canvas with scrim, hamburger opens it, selecting a pattern closes it. ≥900 px: sidebar inline, hamburger collapses it to 0 width.
- Pattern ⋯ menu: rename (prompt), duplicate (suffix " (copy)", inserted after source, progress carried over, toast + Undo), delete (confirm, active falls back to first remaining, toast + Undo).
- Account popover: signed-in line, Export data (downloads `garnprjon-export-YYYY-MM-DD.json`), Import data (file picker → confirm → replaces data or `importInvalid` toast), Sign out (toast `mockSignin`).
- "Import PDF (soon)" button shows the `pdfSoon` toast.
- Smoke test passes.

### Task 6.1: Theme tokens + global CSS

**Files:**

- Create/replace: `src/app.css`

Port the THEMES object (DESIGN 354–376) into CSS custom properties: light values under `:root`, dark values under `:root[data-theme='dark']`. Add accent variables (DESIGN computes these in JS; we fix them since the accent prop is hardcoded):

```css
:root {
  /* …all light THEMES values as --bg, --card, --mantle, etc.… */
  --accent: #179299;
  --on-accent: #ffffff;
  --accent-glow: rgba(23, 146, 153, 0.33); /* accent + '55' */
  --accent-soft: rgba(23, 146, 153, 0.08); /* accent + '14' — current-row bg */
  --accent-faint: rgba(23, 146, 153, 0.13); /* accent + '22' — current-section badge bg */
}
:root[data-theme='dark'] {
  /* …all dark THEMES values… */
  --accent: #81c8be;
  --on-accent: #232634;
  --accent-glow: rgba(129, 200, 190, 0.27); /* accent + '44' */
  --accent-soft: rgba(129, 200, 190, 0.08);
  --accent-faint: rgba(129, 200, 190, 0.13);
}
```

Also port the global base CSS from DESIGN lines 25–34 (body font/size/line-height, link colors, input/textarea/button transitions and focus styles, `:focus-visible`, `tabular-nums` on number inputs, `toastIn`/`fadeIn` keyframes, `prefers-reduced-motion` block). The focus/link colors reference the accent — use `var(--accent)` / `var(--accent-glow)` instead of DESIGN's hardcoded teal so dark mode is correct.

- [ ] Port CSS; verify with `pnpm dev` that body background/typography match DESIGN in both themes (toggle `data-theme` manually in devtools). Commit `feat(ui): Catppuccin theme tokens and global styles`.

### Task 6.2: App shell + Sidebar

**Files:**

- Create: `src/lib/components/Sidebar.svelte`, `src/lib/components/Toast.svelte`
- Replace: `src/App.svelte`, `src/main.ts`
- Test: `src/App.test.ts`

**Interfaces:**

- Consumes: `AppState` (Task 5.2), `LocalStorageAdapter`, `buildExport/parseImport/exportFilename`, ops `duplicatePattern/createPattern`, i18n.
- Produces: `App.svelte` accepts `{ app: AppState }` as a **prop** (injected by `main.ts` and by tests) and provides it via `setContext('app', app)`. All child components do `const app = getContext<AppState>('app')`.

`src/main.ts`:

```ts
import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';

const app = new AppState(new LocalStorageAdapter());
await app.init();
mount(App, { target: document.getElementById('app')!, props: { app } });
```

`App.svelte` responsibilities (port DESIGN lines 37–41, 103, 567–569):

- Outer `div` flex row, `height: 100dvh; overflow: hidden`.
- `$effect`: `document.documentElement.dataset.theme = app.prefs.dark ? 'dark' : 'light'` and `document.documentElement.lang = app.prefs.lang`.
- `$effect` with cleanup: `matchMedia('(min-width: 900px)')` — sets `app.isWide` on change; on init also `app.sidebarOpen = mq.matches`.
- `<svelte:document onclick={...}>` closes `menuFor`/`accountMenu` (DESIGN 477–480; menu buttons stopPropagation).
- Scrim div when `!isWide && sidebarOpen` (DESIGN 39–41).
- Renders `Sidebar`, then main column with `TrackView`/`EditorView` by `app.view` (placeholder `<div>` for each until Batches 7–8), `PasteModal` when `pasteOpen`, `Toast` when `toast`.
- Sidebar container style logic from DESIGN 567–569 (wide: animated width 292px↔0; narrow: fixed, translateX slide, shadow).

`Sidebar.svelte` (port DESIGN 43–101 and handlers 581–634, 771–792):

- Header "Patterns" + ✕ (closes sidebar).
- Pattern list: name, progress label (`finished` / `n/m rows` / `noRows`), progress bar (green when complete, accent otherwise), active pattern gets accent border + `--sideactive` bg. Click selects: `activePatternId` (mutate, not undoable), `view='track'`, `expanded={}`, close sidebar if narrow.
- ⋯ menu per pattern (rename via `prompt(t.phName, name)`; duplicate via `duplicatePattern` op inserting after source and merging remapped done ids into progress, toast `patDup` undoable; delete via `confirm(fmt(t.confirmDelPat,{name}))`, removing progress entry too, toast `patDel` undoable).
- "＋ New pattern": `createPattern(t.untitled, t.newSection)` appended, becomes active, `view='edit'` (undoable).
- "Import PDF (soon)" button → `showToast(t.pdfSoon, false)`.
- Language row (EN/ÍS/PL pills) + dark toggle (☾/☀), per DESIGN 77–83, 581–591, 771–773.
- Account block (avatar "AV", "Astrid Vala", `t.freePlan`) opening a popover with: `t.signedInAs` line, **Export data**, **Import data**, `t.signOut` (→ toast `t.mockSignin`). Export: `const blob = new Blob([buildExport(...)], { type: 'application/json' })`, temp `<a download={exportFilename(new Date())}>` click. Import: hidden `<input type="file" accept=".json,application/json">`; on pick → `confirm(t.importConfirm)` → `parseImport` in try/catch → `app.replaceAllData(data)` + toast `importDone`, or toast `importInvalid` on throw.

`Toast.svelte`: port DESIGN 254–261 — fixed, bottom 100px, centered, msg + optional Undo pill calling `app.undo()`.

- [ ] **Step 1: Write the failing smoke test** — `src/App.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';

async function boot() {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return app;
}
beforeEach(() => localStorage.clear());

describe('app shell', () => {
  it('renders seed patterns in the sidebar', async () => {
    await boot();
    expect(screen.getByText('Winter Socks')).toBeInTheDocument();
    expect(screen.getByText('Chunky Ribbed Beanie')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: verify failure. Step 3: implement shell + sidebar. Step 4: verify pass + manual check of every batch criterion in `pnpm dev` (resize across 900 px; toggle dark; switch languages; exercise every menu). Step 5: Commit** `feat(ui): app shell, sidebar, theming, export/import`.

---

## Batch 7 — Tracking view

**Batch acceptance criteria:**

- Header: hamburger, pattern name, meta (`size · notes`), Undo button only when `canUndo`, Edit button; overall progress bar + label (`X of Y rows · Z%`, `finished` when done, `—` when empty) per DESIGN 107–125.
- Section cards (DESIGN 136–168, 636–700): badge (✓ green when complete; accent ring+glow when contains current row), name, `n/m rows`, chevron, per-section bar; collapsed by default **except** the section containing the current row; header click toggles (explicit override wins thereafter).
- Rows: number pill (green-tinted when done, accent when current, neutral otherwise), 18 px text, done rows struck through in `--donetext` with trailing ✓; current row highlighted (`--accent-soft` bg + inset 2px accent ring) with CURRENT pill; **only the current row is clickable** — click marks it done with toast `"{section} · Row {n} done"` + Undo.
- FAB (DESIGN 172–177, 813–816): fixed bottom-right pill `✓ Row {n} done`, shown only in track view when a current row exists; click = mark current row done (same toast). Scroll container bottom padding 130px so the FAB never covers the last row.
- Empty state (DESIGN 129–135) when the pattern has no rows: title/body + "Open editor" button.
- No horizontal scroll at 360 px.

### Task 7.1: TrackView + SectionCard

**Files:**

- Create: `src/lib/components/TrackView.svelte`, `src/lib/components/SectionCard.svelte`
- Modify: `src/App.svelte` (replace track placeholder)
- Test: extend `src/App.test.ts`

**Interfaces:**

- Consumes: `app` context; `currentPos/totals/sectionTotals` from model/progress.
- Produces: marking done = `app.mutate((lib, prog) => { prog[patternId] = [...(prog[patternId] ?? []), rowId] })` + toast. Section expansion state: `app.expanded[sectionId] ?? isCurrentSection`.

- [ ] **Step 1: Write failing smoke tests** (add to `src/App.test.ts`):

```ts
it('FAB advances the current row and undo reverts it', async () => {
  const app = await boot();
  const user = userEvent.setup();
  const before = app.activeDone.size;
  await user.click(screen.getByRole('button', { name: /row 19 done/i })); // seed: leg row 19 is current
  expect(app.activeDone.size).toBe(before + 1);
  await user.click(screen.getByRole('button', { name: /^undo$/i })); // toast's undo pill (or header Undo)
  expect(app.activeDone.size).toBe(before);
});
```

(Import `userEvent` from `@testing-library/user-event`. If two Undo buttons match (header + toast), disambiguate with `getAllByRole(...)[0]` — assert on state, not on which button.)

- [ ] **Step 2: verify failure. Step 3: implement, porting DESIGN 105–178 markup and 636–708 style logic. Step 4: verify tests + manual criteria at 360 px and desktop. Step 5: Commit** `feat(ui): tracking view with section cards and next-row FAB`.

---

## Batch 8 — Editor + paste modal

**Batch acceptance criteria:**

- Editor header (DESIGN 183–189): `‹ Done` (accent button, back to track), title, Undo when available.
- Meta card: name/size/notes inputs (live-update pattern, not undoable).
- `＋ Add section` and `Paste pattern text` buttons.
- Per section (DESIGN 201–233): name input (not undoable), ↑ ↓ ✕ (delete confirms via `fmt(t.confirmDelSec, {name, n})` when it has rows; toast `secDel` undoable); rows with number, text input (not undoable), ↑ ↓ ⧉ ×N ✕ (×N prompts `fmt(t.promptCopies,{r})` default `'4'`, toast `addedCopies` undoable; delete toasts `rowDel` undoable); `＋ Add row`; repeat controls `Repeat rows [x]–[y] [n] times · Apply` — invalid input toasts `t.invalidRange`, valid inserts and toasts `fmt(t.addedRows, {n: n*(y-x+1)})` undoable. Repeat inputs are **local component state** per section (`$state` in EditorSection), cleared on apply.
- Paste modal (DESIGN 240–252): overlay click closes, card click doesn't; textarea (monospace, placeholder from DESIGN line 245); Cancel / Import. Import: `parsePaste(text, t.importedSec)` → empty result toasts `nothingImport`; otherwise appends sections to active pattern (undoable), closes modal, clears text, toasts `fmt(t.imported, {s, n})` with Undo.
- All structural editor ops route through model/ops functions inside `app.mutate` — no inline splicing in components.
- Any op that removes rows (delete row, delete section) also prunes that pattern's progress inside the same `mutate` call: `prog[p.id] = pruneDone(updatedPattern, prog[p.id] ?? [])` — stale done-ids must not linger.
- Editor usable at 360 px: row toolbars may compress the text input but must not overflow horizontally.

### Task 8.1: EditorView + EditorSection + PasteModal

**Files:**

- Create: `src/lib/components/EditorView.svelte`, `src/lib/components/EditorSection.svelte`, `src/lib/components/PasteModal.svelte`
- Modify: `src/App.svelte` (replace edit placeholder)
- Test: extend `src/App.test.ts`

**Interfaces:**

- Consumes: `app` context; every function in model/ops; `parsePaste`.

- [ ] **Step 1: Write failing smoke test:**

```ts
it('editor round-trips a pattern rename', async () => {
  const app = await boot();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /^edit$/i }));
  const nameInput = screen.getByPlaceholderText('Pattern name');
  await user.clear(nameInput);
  await user.type(nameInput, 'Summer Socks');
  await user.click(screen.getByRole('button', { name: /done/i }));
  expect(app.activePattern?.name).toBe('Summer Socks');
  expect(screen.getByRole('heading', { name: 'Summer Socks' })).toBeInTheDocument();
});
```

(If the tracking header isn't a semantic heading, assert with `getAllByText('Summer Socks')` instead — match what you build, but prefer adding an `<h1>` role to the tracking header title, which is also better a11y and faithful to the design's visual hierarchy.)

- [ ] **Step 2: verify failure. Step 3: implement, porting DESIGN 181–252 and handler logic 716–766, 818–840. Step 4: verify tests + walk every acceptance criterion manually, including paste-importing the placeholder example from DESIGN line 245. Step 5: Commit** `feat(ui): pattern editor with repeat/duplicate and bulk paste`.

---

## Batch 9 — Polish & design-fidelity pass

**Batch acceptance criteria:** the checklist below fully walked in `pnpm dev` against the design export opened in a browser (`design/Knitting Pattern Progress Tracker/Knit Tracker Garnval.dc.html` renders standalone — open it side-by-side); all tests/checks green; deployed site verified.

### Task 9.1: Fidelity + QA checklist

- [ ] Side-by-side with DESIGN in **light** theme: sidebar (spacing, 292px, fonts, progress bars), tracking view (card gradients, borders, radii 16px cards / 12px buttons / pill 9999px, badge glow on current section, FAB shadow), editor (input styles, icon-button sizes 34×38, dashed add-row/import buttons), paste modal, toast.
- [ ] Same pass in **dark** theme (Frappé values, `ACCENT_DARK` teal `#81c8be`, dark toast/shadows).
- [ ] Typography: Fraunces 600 on headings/pattern names, Source Sans 3 body 17px, row text 18px, `tabular-nums` on all counters and number inputs.
- [ ] All three languages: switch to ÍS and PL; look for overflowing/truncated strings in sidebar buttons, repeat controls, toasts.
- [ ] Mobile (devtools 360×740 + a real phone if available): no horizontal scroll in either view; FAB thumb-reachable and not covering content; sidebar slide + scrim; one-handed flow: open app → tap FAB repeatedly → sections auto-collapse/expand as progress crosses boundaries.
- [ ] Keyboard/a11y: tab through both views — `:focus-visible` rings render; `prefers-reduced-motion` disables transitions (emulate in devtools).
- [ ] Persistence: mark rows, reload → progress intact. Export, wipe site data, import → identical state (patterns, progress, prefs, active pattern).
- [ ] Undo edge cases: undo after delete-pattern restores it _and_ its progress; undo cap doesn't crash after 40+ actions.
- [ ] Empty states: new pattern with empty section shows editor; delete all rows → tracking view shows empty state; delete ALL patterns → sidebar empty, tracking shows `t.noPattern` / `t.createToStart` and no FAB (guard `activePattern === null` everywhere — check header, edit button target, editor).
- [ ] README: finalize (screenshot optional, live URL, export/import documented as the backup mechanism, note that localStorage on iOS Safari can be evicted after ~7 days of inactivity — export regularly).
- [ ] Fix everything found; each fix follows red/green where it's logic, plain fix where it's CSS. Final `pnpm format && pnpm check && pnpm test:run && pnpm build`.
- [ ] Commit `polish: design-fidelity pass and QA fixes`; push; verify the live GitHub Pages site on a phone.

---

## Post-v1 notes for the next planner (do NOT implement)

- v2 (backend + Google OAuth): implement a new `StorageAdapter` (`ApiStorageAdapter`) against the same interface; add sync/conflict strategy; `AppData` shape is the wire format starting point.
- v3 (PDF → LLM ingestion): ingestion produces a bare `Pattern` (no progress entry — the model already supports this); add pattern-hash cache and review/edit step in front of `addSection`-style ops; the editor from Batch 8 is the review UI.
- The corrupt-data backup keys (`garnprjon.*.corrupt.*`) are never cleaned up in v1 — acceptable; revisit if quota complaints appear.
