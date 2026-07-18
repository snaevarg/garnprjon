# Garnprjón v3 Implementation Plan — Live Polish + Accounts & Sync

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Part A — five fixes/polish items from live v1+v2 usage (save-bar layout bug, paste placeholders, frogging, completion moment, duplicate-fresh). Part B — optional accounts (Google OAuth + magic links, never passwords) with server-side pattern sync on Supabase, while the app stays fully usable anonymously and fully functional offline.

**Architecture:** Part A introduces a fourth localStorage store, `garnprjon.meta` (per-pattern `startedAt`/`completedAt`/`updatedAt` timestamps), maintained centrally in `AppState.mutate()`; everything else in Part A is pure-function ops + existing component vocabulary. Part B keeps localStorage as the source of truth for **everyone**; a transport-injected sync engine (pure planning functions, TDD) pushes dirty patterns (`meta.updatedAt` newer than last push) and pulls remote changes with per-pattern last-write-wins and tombstones. Supabase (project region **eu-central-1**, Frankfurt) provides Postgres + RLS + auth; the app remains 100% static on GitHub Pages. The only server code is one Edge Function (`delete-account`).

**Tech Stack:** Svelte 5 (runes), Vite 7, TypeScript, pnpm, Vitest + jsdom + @testing-library/svelte, Prettier. Part B adds the project's **first runtime dependency**: `@supabase/supabase-js` (explicit amendment to the v1/v2 "no runtime deps" rule — nothing else gets added).

## Global Constraints

- **Part A ships alone.** Batches A1–A4 must land, pass CI, and be releasable with zero Part B code present. Do not interleave.
- **`SCHEMA_VERSION` stays 1. Never bump it.** A stale cached GH-Pages build reading a bumped envelope backs it up as corrupt and reseeds — that is user-visible data loss. All new persistence goes in **new localStorage keys** (`garnprjon.meta`, `garnprjon.sync.<userId>`) that old builds never read; the account-hint dismissal is an additive optional `Prefs` field.
- `src/lib/model/`, `src/lib/wizard/`, `src/lib/storage/`, `src/lib/sync/`, `src/lib/entitlements.ts` must not import from Svelte or touch `window`/`document` (existing exceptions: `storage/local.ts` uses `localStorage`; new exception: `sync/store.ts` uses `localStorage`; `auth/` may touch `window` — it is browser glue).
- Pure functions treat inputs as immutable and return new objects (v1 convention: `structuredClone` then mutate the clone; invalid ops return `null`; no-op moves return the input reference).
- **$state proxy pitfall (learned in v2):** `structuredClone` throws on `$state`proxies. Any component calling a pure op on reactive state must`$state.snapshot(...)` first. Component tests with plain fixtures do NOT catch violations — check call sites by eye in review.
- Every user-visible string goes through `I18N` with EN/ÍS/PL translations (exact strings are given in this plan — copy verbatim). Buttons keep accessible names; tests select by role + name.
- Visual language: reuse the existing vocabulary only. "Card" = 16px-radius `linear-gradient(135deg, var(--card), var(--mantle))`, `2px solid var(--line)` border, `var(--shadow)`. "Primary button" = the `.primary` style used in `TrackView.svelte`. Overlays match `PasteModal.svelte`/`Dialog.svelte`. No new colors, fonts, radii, or shadows. Confetti uses existing CSS variables only.
- Mobile floor: no horizontal page scroll at 360px viewport; primary actions thumb-reachable.
- Anonymous UX is sacred: **no login walls, no nag modals, no limits for anonymous users.** Account messaging appears only where this plan says it does.
- Free-tier entitlement: **20 synced patterns**, defined in exactly two places — `src/lib/entitlements.ts` (client) and `public.pattern_limit(text)` (SQL). v4 must not need to touch anything else.
- The app must build and all tests must pass **without** Supabase env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`); with them absent, account UI collapses to the anonymous experience.
- Package manager **pnpm**, Node 22. Every batch ends with `pnpm format:check`, `pnpm check`, and `pnpm test:run` all passing, then a commit ending with the `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` trailer (repo convention).

## Approved product decisions (from brainstorming — do not relitigate)

1. Timestamps live in a **new separate meta store**, not a schema bump. Existing WIP patterns get `startedAt` on their next row-tap; stats render only when known.
2. Completion moment = **overlay card** shown on the completing tap (never on page load), with stats and a "Duplicate & start fresh" button; re-triggers only after frog + re-finish.
3. Copy naming = **"Name (2)" counter**: base name strips an existing ` (N)` suffix; pick the smallest free counter ≥ 2 against current library names.
4. Tier limits: anonymous **uncapped forever**; free accounts sync up to **20** patterns; paid tier is **scaffold only** (tier column + entitlements map — no payments, no pricing UI). Hitting the cap never blocks local creation; the pattern simply doesn't sync (badge + one-time dialog).
5. Sign-out on a shared device: **ask, default remove** ("Remove & sign out" primary / "Keep a local copy" secondary); warn first if unsynced changes exist while offline.
6. Backend: **Supabase, Frankfurt**, app stays static on GH Pages. Accepted chores: weekly keepalive GitHub Action, Brevo SMTP for magic-link email, one `delete-account` Edge Function.
7. Sync = per-pattern **last-write-wins** on `meta.updatedAt` with tombstones (`deleted_at`, purged after 30 days). Upsert key `(user_id, id)` makes first-sign-in import idempotent — repeat sign-ins can never duplicate.
8. First sign-in on a device: offer "Import all N patterns" (primary) or "Keep them device-only" (`localOnly` flag in meta; revisitable via account menu). No partial selection.
9. Prefs and wizard drafts are **device-local, never synced**.
10. Sign-in UI lives in the existing sidebar account corner (the v1 mock becomes real). Anonymous storage warning lives inside the account menu + one dismissible sidebar hint card (shown once, only when the user has ≥ 2 patterns).

## File structure (v3 delta)

```
src/lib/
├── model/
│   ├── types.ts               # A2: PatternMeta, MetaMap
│   ├── progress.ts            # A3: frogBackTo
│   └── ops.ts                 # A4: copyName
├── storage/
│   ├── adapter.ts             # A2: AppData gains meta; saveMeta()  [explicit interface amendment]
│   └── local.ts               # A2: meta store (new key, own envelope)
├── state/
│   ├── app.svelte.ts          # A2: meta maintenance in mutate(); A3/A4/A5 helpers; B: choose() dialog
│   └── account.svelte.ts      # B4/B6: NEW — session, tier, sync orchestration, import/sign-out/delete flows
├── entitlements.ts            # B2: NEW — Tier, entitlements(tier)
├── sync/                      # B3: NEW — pure TS, no Svelte imports
│   ├── types.ts               # RemotePattern, SyncState, SyncTransport
│   ├── engine.ts              # planPush, applyRemote, runSync
│   └── store.ts               # per-user sync-state persistence (localStorage)
├── auth/                      # B4: NEW — browser glue, no business logic
│   ├── client.ts              # createClient guarded by env presence
│   └── auth.ts                # signInWithGoogle, sendMagicLink, signOut, onSession
├── i18n/strings.ts            # A1–B6: new keys ×3 languages (all given verbatim below)
└── components/
    ├── PatternReview.svelte   # A1: save bar fix
    ├── WizardView.svelte      # A1: footer fix + paste placeholder
    ├── PasteModal.svelte      # A1: i18n placeholder
    ├── SectionCard.svelte     # A3: tappable done rows
    ├── TrackView.svelte       # A3: frog flow; A4: completion overlay mount
    ├── CompletionOverlay.svelte # A4: NEW
    ├── Sidebar.svelte         # A5: duplicate-fresh menu item; B5: real account corner + hint card
    ├── AuthSheet.svelte       # B5: NEW — sign-in overlay
    └── Dialog.svelte          # B5: third "alt" button support
supabase/
├── migrations/0001_init.sql   # B1: schema, RLS, limit trigger, tombstone purge
└── functions/delete-account/index.ts  # B1: Edge Function
.github/workflows/
├── ci.yml                     # B1: build env vars
└── keepalive.yml              # B1: NEW — weekly free-tier keepalive
public/privacy.html            # B7: NEW — static privacy policy (placeholder text)
docs/OPS.md                    # B1: NEW — manual Supabase setup checklist
.env.example                   # B1: NEW
```

Tests: extend `src/lib/model/progress.test.ts`, `ops.test.ts`, `storage/local.test.ts`, `state/app.svelte.test.ts`, `i18n/strings.test.ts`, `components/review.test.ts`; new `src/lib/sync/engine.test.ts`, `sync/store.test.ts`, `entitlements.test.ts`, `state/account.svelte.test.ts`, `components/track.frog.test.ts`, `components/completion.test.ts`.

---

# PART A — Fixes & polish (shippable alone)

## Batch A1 — Save-bar layout fix + paste placeholders

**Batch acceptance criteria:** On the wizard review screen at 360px and 900px widths, scrolling to the bottom shows the last row, the repeat tool, and the save bar with nothing overlapped and no stray box; the wizard paste screen and the editor paste modal both show a greyed miniature format example in the user's language; all tests green.

### Task A1.1: Save bar and wizard footer become in-flow sticky elements

**Files:**

- Modify: `src/lib/components/PatternReview.svelte` (the `.savebar` rule, ~line 523)
- Modify: `src/lib/components/WizardView.svelte` (the `.scroll` and `.footer` rules, ~lines 326–337 and 495–502)

**Background — the bug:** `.savebar` uses `margin: 0 -14px -80px` with `bottom: 0` and a `var(--card)` background. The negative bottom margin removes the bar's layout space, so it floats over the last rows even at full scroll, and the negative side margins + card background produce the stray background-colored box. `WizardView`'s `.footer` (`bottom: -80px; margin-bottom: -80px`) is the same hack; both exist to compensate for `.scroll`'s `padding: 16px 14px 80px`. Fix the root cause: drop the 80px scroll padding inside the wizard and make both bars ordinary in-flow sticky elements that reserve their own space.

- [ ] **Step 1: Fix WizardView scroll + footer.** In `src/lib/components/WizardView.svelte` replace the `.scroll` and `.footer` rules:

```css
.scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px 14px 0;
}
.footer {
  position: sticky;
  bottom: 0;
  z-index: 10;
  background: var(--bg);
  padding: 12px 0 16px;
}
```

(Everything else in both rules is deleted: no negative bottoms, no negative margins.)

- [ ] **Step 2: Fix the review save bar.** In `src/lib/components/PatternReview.svelte` replace the `.savebar` rule:

```css
.savebar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  background: var(--bg);
  padding: 12px 0 16px;
}
```

The bar now matches the page background (no floating card box), spans only the content column, and — being in normal flow — reserves its own height, so full scroll shows everything above it. `border-top` is gone deliberately: the button's own shadow separates it.

- [ ] **Step 3: Manual verification.** `pnpm dev`, open the wizard → paste a pattern → review. At 360px (devtools) and desktop widths: scroll fully down; the last row's action bar, the repeat tool, and Add-row button must be fully visible above the save bar. Check the guided path's Continue footers on basics/section screens the same way. Check the editor view is unaffected (it has its own layout).

- [ ] **Step 4: Run checks** — `pnpm format:check && pnpm check && pnpm test:run` → all pass (no test changes; this is CSS-only).

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/PatternReview.svelte src/lib/components/WizardView.svelte
git commit -m "fix(ui): review save bar reserves layout space instead of floating"
```

### Task A1.2: i18n paste placeholder in both paste surfaces

**Files:**

- Modify: `src/lib/i18n/strings.ts` (new key `phPaste` ×3)
- Modify: `src/lib/components/WizardView.svelte` (`.pastebox` textarea, ~line 149)
- Modify: `src/lib/components/PasteModal.svelte` (textarea, ~line 44)
- Test: `src/lib/i18n/strings.test.ts` (extend)

**Interfaces:**

- Produces: `t.phPaste: string` — multi-line placeholder showing the expected format.

- [ ] **Step 1: Write the failing test** — append to the `i18n` describe block in `src/lib/i18n/strings.test.ts`:

```ts
it('includes the v3 paste placeholder in all languages', () => {
  expect(I18N.en.phPaste).toContain('Cuff:');
  expect(I18N.is.phPaste).toContain('Stroff:');
  expect(I18N.pl.phPaste).toContain('Ściągacz:');
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL (`phPaste` missing; the shared-key-set test also fails once one language has it).

- [ ] **Step 3: Add the key to all three tables** in `src/lib/i18n/strings.ts` (multi-line template literals are fine — the value is a placeholder attribute):

```ts
// en
phPaste: 'Cuff:\nCast on 64 sts\nK2, p2 to end\nLeg:\nKnit all rounds',
// is
phPaste: 'Stroff:\nFitjið upp 64 lykkjur\nPrjónið 2 sl, 2 br\nLeggur:\nPrjónið allar umferðir',
// pl
phPaste: 'Ściągacz:\nNabierz 64 oczka\n2 prawe, 2 lewe\nNogawka:\nPrzerabiaj wszystkie okrążenia',
```

- [ ] **Step 4: Use it in both textareas.**

`WizardView.svelte` paste screen:

```svelte
<textarea class="pastebox" rows="12" bind:value={s.pasteText} placeholder={t.phPaste}></textarea>
```

`PasteModal.svelte` (replacing the hardcoded English literal):

```svelte
<textarea bind:value={app.pasteText} rows="10" placeholder={t.phPaste}></textarea>
```

- [ ] **Step 5: Run to verify pass** — `pnpm test:run` → PASS. Manually eyeball both textareas in all three languages (the placeholder renders greyed with visible line breaks).

- [ ] **Step 6: Commit**

```bash
git add src/lib/i18n src/lib/components/WizardView.svelte src/lib/components/PasteModal.svelte
git commit -m "feat(ui): localized format example placeholder in both paste surfaces"
```

## Batch A2 — Meta store: per-pattern timestamps (TDD)

**Batch acceptance criteria:** `garnprjon.meta` persists `startedAt`/`completedAt`/`updatedAt` per pattern through the storage adapter; `AppState.mutate()` and `undo()` maintain them automatically; deleting a pattern removes its meta; no `SCHEMA_VERSION` change; old stores untouched.

### Task A2.1: `PatternMeta` types + storage adapter amendment

**Files:**

- Modify: `src/lib/model/types.ts`
- Modify: `src/lib/storage/adapter.ts`
- Modify: `src/lib/storage/local.ts`
- Test: `src/lib/storage/local.test.ts` (extend)

**Interfaces:**

- Produces (consumed by AppState, sync engine, completion overlay):

```ts
// types.ts additions:
/** Per-pattern timestamps, stored OUTSIDE the pattern in the meta store.
 * ISO 8601 strings. Additive v3 store — lives in its own localStorage key so
 * old cached builds never see it (SCHEMA_VERSION stays 1). */
export interface PatternMeta {
  /** Set when the first row is marked done. Absent for patterns never knit. */
  startedAt?: string;
  /** Set when every row is done; cleared when frogging/edits reopen the pattern. */
  completedAt?: string;
  /** Bumped on every change to this pattern's content or progress. Sync LWW key. */
  updatedAt: string;
  /** Part B: user declined account import — never synced. Harmless in Part A. */
  localOnly?: boolean;
}
export type MetaMap = Record<string, PatternMeta>;

// adapter.ts — AppData and StorageAdapter gain (EXPLICIT AMENDMENT):
export interface AppData {
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
  meta: MetaMap; // {} when nothing stored
}
export interface StorageAdapter {
  // ...existing methods unchanged...
  saveMeta(m: MetaMap): Promise<void>;
}
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/storage/local.test.ts` (follow the file's existing envelope-test style):

```ts
describe('meta store', () => {
  it('load() returns {} when no meta stored', async () => {
    const data = await new LocalStorageAdapter().load();
    expect(data.meta).toEqual({});
  });
  it('round-trips meta through its own key', async () => {
    const a = new LocalStorageAdapter();
    await a.saveMeta({ p1: { startedAt: 'S', updatedAt: 'U' } });
    const raw = JSON.parse(localStorage.getItem('garnprjon.meta')!);
    expect(raw.v).toBe(1);
    const data = await a.load();
    expect(data.meta).toEqual({ p1: { startedAt: 'S', updatedAt: 'U' } });
  });
  it('corrupt meta degrades to {} without touching the library', async () => {
    const a = new LocalStorageAdapter();
    await a.saveLibrary({ patterns: [], activePatternId: null });
    localStorage.setItem('garnprjon.meta', 'not json');
    const data = await a.load();
    expect(data.meta).toEqual({});
    expect(data.library.patterns).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL (`saveMeta` not a function; `data.meta` undefined). Type errors in other tests constructing `AppData` are expected — fix them in Step 3 by adding `meta: {}`.

- [ ] **Step 3: Implement.** In `local.ts`: add `meta: []` to `MIGRATIONS`, `meta: 'garnprjon.meta'` to `KEYS`. In `load()`, read it like prefs (`const m = read('meta'); ... meta: m.kind === 'ok' ? (m.data as MetaMap) : {}`) and add:

```ts
async saveMeta(m: MetaMap): Promise<void> {
  write('meta', m);
}
```

Update every `AppData` construction site (`export.ts` `parseImport` is NOT changed — the export file format stays v3-agnostic; instead `Sidebar.svelte`'s `replaceAllData` call and `AppState.replaceAllData` get `meta: {}` — see Task A2.2 note). Fix compile errors by adding `meta: {}` where `AppData` literals are built in tests.

- [ ] **Step 4: Run to verify pass** — `pnpm test:run` → PASS, `pnpm check` → clean.

- [ ] **Step 5: Commit**

```bash
git add src/lib/model/types.ts src/lib/storage
git commit -m "feat(storage): per-pattern meta store (timestamps) behind the adapter"
```

### Task A2.2: `reconcileMeta` + AppState maintenance

**Files:**

- Create: `src/lib/model/meta.ts`
- Test: `src/lib/model/meta.test.ts`
- Modify: `src/lib/state/app.svelte.ts`
- Test: `src/lib/state/app.svelte.test.ts` (extend)

**Interfaces:**

- Produces (consumed by mutate/undo, sync engine, completion trigger):

```ts
// src/lib/model/meta.ts
import { totals } from './progress';
import type { Library, MetaMap, ProgressMap } from './types';

/** Pure. Returns a NEW MetaMap reflecting `after`, bumping updatedAt (to `now`)
 * only for patterns whose content or progress actually changed vs `before`.
 * Rules per pattern in `after`:
 *  - changed or new  -> updatedAt = now
 *  - progress nonempty and no startedAt -> startedAt = now
 *  - all rows done (total > 0)          -> completedAt = now (kept if already set)
 *  - not all done                       -> completedAt removed
 * Patterns absent from `after` are dropped. localOnly is preserved. */
export function reconcileMeta(
  before: { library: Library; progress: ProgressMap },
  after: { library: Library; progress: ProgressMap },
  meta: MetaMap,
  now: string,
): MetaMap;

/** Pure. Ids of patterns that just transitioned to complete (for the overlay). */
export function newlyCompleted(
  before: { library: Library; progress: ProgressMap },
  after: { library: Library; progress: ProgressMap },
): string[];
```

- [ ] **Step 1: Write the failing tests** — create `src/lib/model/meta.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { reconcileMeta, newlyCompleted } from './meta';
import type { Library, ProgressMap } from './types';

const lib = (rows: string[]): Library => ({
  patterns: [
    {
      id: 'p1',
      name: 'Sock',
      size: '',
      notes: '',
      sections: [{ id: 's1', name: 'Cuff', rows: rows.map((id) => ({ id, text: 'k' })) }],
    },
  ],
  activePatternId: 'p1',
});
const snap = (l: Library, prog: ProgressMap) => ({ library: l, progress: prog });

describe('reconcileMeta', () => {
  it('bumps updatedAt only for patterns that changed', () => {
    const l = lib(['a', 'b']);
    const before = snap(l, {});
    const after = snap(l, { p1: ['a'] });
    const m = reconcileMeta(before, after, { p1: { updatedAt: 'T0' } }, 'T1');
    expect(m.p1.updatedAt).toBe('T1');
    const unchanged = reconcileMeta(after, after, m, 'T2');
    expect(unchanged.p1.updatedAt).toBe('T1');
  });
  it('sets startedAt on first progress, keeps it afterwards', () => {
    const l = lib(['a', 'b']);
    const m1 = reconcileMeta(snap(l, {}), snap(l, { p1: ['a'] }), {}, 'T1');
    expect(m1.p1.startedAt).toBe('T1');
    const m2 = reconcileMeta(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }), m1, 'T2');
    expect(m2.p1.startedAt).toBe('T1');
  });
  it('sets completedAt when all rows done and clears it when reopened', () => {
    const l = lib(['a', 'b']);
    const done = reconcileMeta(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }), {}, 'T2');
    expect(done.p1.completedAt).toBe('T2');
    const frogged = reconcileMeta(snap(l, { p1: ['a', 'b'] }), snap(l, { p1: ['a'] }), done, 'T3');
    expect(frogged.p1.completedAt).toBeUndefined();
  });
  it('drops meta for deleted patterns and creates it for new ones', () => {
    const l = lib(['a']);
    const empty: Library = { patterns: [], activePatternId: null };
    const m = reconcileMeta(snap(empty, {}), snap(l, {}), { gone: { updatedAt: 'T0' } }, 'T1');
    expect(m.gone).toBeUndefined();
    expect(m.p1.updatedAt).toBe('T1');
  });
  it('preserves localOnly through changes', () => {
    const l = lib(['a']);
    const m = reconcileMeta(
      snap(l, {}),
      snap(l, { p1: ['a'] }),
      { p1: { updatedAt: 'T0', localOnly: true } },
      'T1',
    );
    expect(m.p1.localOnly).toBe(true);
  });
});

describe('newlyCompleted', () => {
  it('reports only the transition into complete', () => {
    const l = lib(['a', 'b']);
    expect(newlyCompleted(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }))).toEqual(['p1']);
    expect(newlyCompleted(snap(l, { p1: ['a', 'b'] }), snap(l, { p1: ['a', 'b'] }))).toEqual([]);
    expect(newlyCompleted(snap(l, {}), snap(l, { p1: ['a'] }))).toEqual([]);
  });
  it('ignores empty patterns (0 rows is not complete)', () => {
    const empty: Library = {
      patterns: [{ id: 'p1', name: 'X', size: '', notes: '', sections: [] }],
      activePatternId: 'p1',
    };
    expect(newlyCompleted(snap(empty, {}), snap(empty, {}))).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run src/lib/model/meta.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `src/lib/model/meta.ts`:**

```ts
import { totals } from './progress';
import type { Library, MetaMap, Pattern, ProgressMap } from './types';

interface Snap {
  library: Library;
  progress: ProgressMap;
}

const fingerprint = (p: Pattern, prog: ProgressMap) => JSON.stringify([p, prog[p.id] ?? []]);
const isComplete = (p: Pattern, prog: ProgressMap) => {
  const t = totals(p, new Set(prog[p.id] ?? []));
  return t.total > 0 && t.done === t.total;
};

export function reconcileMeta(before: Snap, after: Snap, meta: MetaMap, now: string): MetaMap {
  const prevById = new Map(before.library.patterns.map((p) => [p.id, p]));
  const next: MetaMap = {};
  for (const p of after.library.patterns) {
    const old = meta[p.id];
    const prev = prevById.get(p.id);
    const changed = !prev || fingerprint(prev, before.progress) !== fingerprint(p, after.progress);
    const m = { ...old, updatedAt: changed || !old ? now : old.updatedAt };
    if (!m.startedAt && (after.progress[p.id] ?? []).length > 0) m.startedAt = now;
    if (isComplete(p, after.progress)) {
      if (!m.completedAt) m.completedAt = now;
    } else {
      delete m.completedAt;
    }
    next[p.id] = m;
  }
  return next;
}

export function newlyCompleted(before: Snap, after: Snap): string[] {
  const prevById = new Map(before.library.patterns.map((p) => [p.id, p]));
  return after.library.patterns
    .filter((p) => {
      const prev = prevById.get(p.id);
      const wasComplete = prev ? isComplete(prev, before.progress) : false;
      return !wasComplete && isComplete(p, after.progress);
    })
    .map((p) => p.id);
}
```

- [ ] **Step 4: Run to verify pass** — `pnpm test:run src/lib/model/meta.test.ts` → PASS.

- [ ] **Step 5: Write the failing AppState tests** — append to `src/lib/state/app.svelte.test.ts` (the file already builds an `AppState` over a fake in-memory adapter; extend that fake with `saveMeta` recording writes and a `meta` field in `load()`):

```ts
describe('meta maintenance', () => {
  it('mutate() reconciles meta and persists it', async () => {
    // seed: one pattern, two rows, no progress (reuse the file's existing fixture helpers)
    const app = await makeApp(); // existing helper
    const pid = app.library.patterns[0].id;
    const rowId = app.library.patterns[0].sections[0].rows[0].id;
    app.mutate((lib, prog) => {
      prog[pid] = [rowId];
    });
    expect(app.meta[pid].startedAt).toBeTruthy();
    expect(app.meta[pid].updatedAt).toBeTruthy();
    expect(fakeAdapter.savedMeta).toEqual(app.meta); // adapter received the write
  });
  it('completing every row sets justCompleted and completedAt; undo clears both', async () => {
    const app = await makeApp();
    const p = app.library.patterns[0];
    const allIds = p.sections.flatMap((s) => s.rows.map((r) => r.id));
    app.mutate((lib, prog) => {
      prog[p.id] = allIds;
    });
    expect(app.justCompleted).toBe(p.id);
    expect(app.meta[p.id].completedAt).toBeTruthy();
    app.undo();
    expect(app.meta[p.id].completedAt).toBeUndefined();
  });
  it('deleting a pattern drops its meta', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    app.mutate((lib, prog) => {
      lib.patterns = [];
      delete prog[pid];
    });
    expect(app.meta[pid]).toBeUndefined();
  });
});
```

Adapt helper names to what the file actually uses — read it first; the assertions above are the contract.

- [ ] **Step 6: Run to verify failure**, then **implement in `src/lib/state/app.svelte.ts`:**

```ts
// new state fields
meta = $state<MetaMap>({});
justCompleted = $state<string | null>(null); // pattern id for the completion overlay

// init(): this.meta = data.meta;

// mutate(): after `if (fn(lib, prog) === false) return;` and the undo-stack push, add:
const before = { library: snapshot.library, progress: snapshot.progress };
const after = { library: lib, progress: prog };
const newMeta = reconcileMeta(
  before,
  after,
  $state.snapshot(this.meta) as MetaMap,
  new Date().toISOString(),
);
const completedNow = newlyCompleted(before, after);
if (completedNow.length > 0) this.justCompleted = completedNow[0];
this.meta = newMeta;
void this.#storage.saveMeta(newMeta);

// undo(): after restoring the snapshot, reconcile the same way (before = the
// pre-undo state, after = the restored snapshot), persist meta, and set
// this.justCompleted = null (an undo never celebrates).

// replaceAllData(): reset meta from scratch:
const now = new Date().toISOString();
this.meta = reconcileMeta(
  { library: { patterns: [], activePatternId: null }, progress: {} },
  { library: data.library, progress: data.progress },
  {},
  now,
);
void this.#storage.saveMeta(this.meta);
this.justCompleted = null;
```

`AppData` for `replaceAllData` callers stays `{library, progress, prefs}` sourced from import files; `AppState` rebuilds meta itself as above (imported data gets fresh timestamps — acceptable and simple).

- [ ] **Step 7: Run to verify pass** — `pnpm test:run` → all PASS (including pre-existing AppState tests, which now need `saveMeta` on their fake adapters).

- [ ] **Step 8: Commit**

```bash
git add src/lib/model/meta.ts src/lib/model/meta.test.ts src/lib/state src/lib/storage
git commit -m "feat(state): automatic per-pattern timestamp maintenance via reconcileMeta"
```

## Batch A3 — Frogging (TDD)

**Batch acceptance criteria:** tapping a done row in the tracker asks for confirmation and unmarks that row plus everything after it across sections; the action lands on the undo stack; frogging a finished pattern clears `completedAt` (via A2's reconcile); current-row tap behavior unchanged.

### Task A3.1: `frogBackTo` pure function

**Files:**

- Modify: `src/lib/model/progress.ts`
- Test: `src/lib/model/progress.test.ts` (extend)

**Interfaces:**

- Produces (consumed by TrackView):

```ts
/** Returns doneIds minus rowId and every row at-or-after it in pattern order
 * (across sections). Null when rowId isn't in the pattern or isn't done. */
export function frogBackTo(p: Pattern, doneIds: string[], rowId: string): string[] | null;
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/model/progress.test.ts` (reuse its existing pattern fixture; the fixture used below has section A rows a1,a2 and section B rows b1,b2 — adapt names to the file's fixture):

```ts
describe('frogBackTo', () => {
  it('unmarks the tapped row and everything after it, across sections', () => {
    const done = ['a1', 'a2', 'b1'];
    expect(frogBackTo(pat, done, 'a2')).toEqual(['a1']);
  });
  it('frogging the first done row empties progress', () => {
    expect(frogBackTo(pat, ['a1', 'a2'], 'a1')).toEqual([]);
  });
  it('keeps done rows before the tap even with gaps', () => {
    // b1 done, a2 not (edge state after edits): frog at b1 keeps a1
    expect(frogBackTo(pat, ['a1', 'b1'], 'b1')).toEqual(['a1']);
  });
  it('returns null for unknown or not-done rows', () => {
    expect(frogBackTo(pat, ['a1'], 'zz')).toBeNull();
    expect(frogBackTo(pat, ['a1'], 'a2')).toBeNull();
  });
  it('does not mutate its input', () => {
    const done = ['a1', 'a2'];
    frogBackTo(pat, done, 'a1');
    expect(done).toEqual(['a1', 'a2']);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run src/lib/model/progress.test.ts` → FAIL.

- [ ] **Step 3: Implement** in `src/lib/model/progress.ts`:

```ts
export function frogBackTo(p: Pattern, doneIds: string[], rowId: string): string[] | null {
  if (!doneIds.includes(rowId)) return null;
  const order = p.sections.flatMap((s) => s.rows.map((r) => r.id));
  const at = order.indexOf(rowId);
  if (at === -1) return null;
  const cut = new Set(order.slice(at));
  return doneIds.filter((id) => !cut.has(id));
}
```

- [ ] **Step 4: Run to verify pass**, then **commit**:

```bash
git add src/lib/model/progress.ts src/lib/model/progress.test.ts
git commit -m "feat(model): frogBackTo unmarks a row and everything after it"
```

### Task A3.2: Tracker UI — tap a done row to frog

**Files:**

- Modify: `src/lib/components/SectionCard.svelte`
- Modify: `src/lib/components/TrackView.svelte`
- Modify: `src/lib/i18n/strings.ts` (4 new keys ×3)
- Test: `src/lib/components/track.frog.test.ts` (new), `src/lib/i18n/strings.test.ts` (extend)

**Interfaces:**

- `SectionCard` gains a prop: `onFrog: (rowId: string) => void`. Done rows become buttons calling it; current-row tap keeps calling `onMarkDone`; future rows stay inert.
- i18n keys (copy verbatim):

```ts
// en
frogTitle: 'Frog back to here',
frogConfirm: 'Unmark this row and everything after it? {n} rows will be unmarked.',
frogBtn: 'Frog back',
frogged: 'Frogged back {n} rows',
// is
frogTitle: 'Rekja upp hingað',
frogConfirm: 'Afmerkja þessa umferð og allar á eftir? {n} umferðir verða afmerktar.',
frogBtn: 'Rekja upp',
frogged: 'Raktar upp {n} umferðir',
// pl
frogTitle: 'Spruć do tego miejsca',
frogConfirm: 'Odznaczyć ten rząd i wszystkie kolejne? Liczba rzędów do odznaczenia: {n}.',
frogBtn: 'Spruj',
frogged: 'Spruto {n} rzędów',
```

- [ ] **Step 1: Write the failing component test** — create `src/lib/components/track.frog.test.ts`, modeled on the existing `wizard.test.ts` harness (render `TrackView` inside a context provider with a real `AppState` over a fake adapter; seed one pattern, sections Cuff(a1,a2)/Leg(b1), progress `[a1, a2]`):

```ts
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
// ...reuse the context/provider helper pattern from wizard.test.ts...

describe('frogging', () => {
  it('tapping a done row confirms then unmarks it and everything after', async () => {
    const { app } = await renderTrack(); // helper: seeded app, TrackView rendered, done=[a1,a2]
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /1.*Row A1 text/i })); // the done row button
    // Dialog appears (Dialog.svelte is rendered by the harness):
    expect(screen.getByText(/2 rows will be unmarked/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Frog back' }));
    expect(app.progress[app.library.patterns[0].id]).toEqual([]);
    expect(app.canUndo).toBe(true);
  });
  it('cancelling the dialog changes nothing', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /2.*Row A2 text/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(app.progress[app.library.patterns[0].id]).toEqual(['a1', 'a2']);
  });
});
```

The harness must also render `<Dialog />` (see how `App.svelte` mounts it) so `app.confirm` has a UI. Match accessible names to the actual row markup (`{ri + 1}` + row text).

- [ ] **Step 2: Run to verify failure** — FAIL (done rows aren't clickable; keys missing).

- [ ] **Step 3: Add the i18n keys** (Step interface block above, all three languages) and extend the strings test's v3 spot-check:

```ts
it('includes v3 frogging keys', () => {
  expect(I18N.en.frogBtn).toBe('Frog back');
  expect(I18N.is.frogTitle).toBe('Rekja upp hingað');
  expect(I18N.pl.frogged).toContain('Spruto');
});
```

- [ ] **Step 4: Implement `SectionCard.svelte`:** add `onFrog` to the props interface; make done rows interactive:

```svelte
<button
  class="row"
  class:cur={isCur}
  class:frogable={isDone}
  onclick={isCur ? onMarkDone : isDone ? () => onFrog(row.id) : undefined}
>
```

Style: `.row.frogable { cursor: pointer; } .row.frogable:hover { background: var(--mantle); }` — subtle; done rows should not look like the current-row highlight.

- [ ] **Step 5: Implement the flow in `TrackView.svelte`:**

```ts
import { frogBackTo } from '../model/progress';
import { fmt } from '../i18n/strings';

async function frog(rowId: string) {
  if (!pat) return;
  const pid = pat.id;
  const next = frogBackTo($state.snapshot(pat), app.progress[pid] ?? [], rowId);
  if (next === null) return;
  const n = (app.progress[pid] ?? []).length - next.length;
  const ok = await app.confirm(fmt(t.frogConfirm, { n }), {
    title: t.frogTitle,
    confirmLabel: t.frogBtn,
    danger: true,
  });
  if (!ok) return;
  app.mutate((lib, prog) => {
    prog[pid] = next;
  });
  app.showToast(fmt(t.frogged, { n }), true);
}
```

Pass `onFrog={frog}` to each `<SectionCard>`. Note the `$state.snapshot(pat)` — `pat` is reactive state (see Global Constraints on the proxy pitfall; `frogBackTo` doesn't clone, but snapshot anyway for consistency and safety).

- [ ] **Step 6: Run to verify pass** — `pnpm test:run` → PASS. Manual check: frog mid-pattern, frog across sections, undo restores, frogging a finished pattern flips the header back from "Finished ✓" (completedAt cleared by A2's reconcile).

- [ ] **Step 7: Commit**

```bash
git add src/lib/components src/lib/i18n
git commit -m "feat(track): frog back to a tapped row with confirmation and undo"
```

## Batch A4 — Completion overlay + duplicate & start fresh

**Batch acceptance criteria:** marking the final row done shows the overlay once (tap-triggered, never on load) with stats and working Close / Duplicate-fresh buttons; duplicate-fresh also exists in the sidebar menu; copies are named "Name (2)"-style; reduced-motion users get no confetti; all strings ×3 languages.

### Task A4.1: `copyName` pure helper

**Files:**

- Modify: `src/lib/model/ops.ts`
- Test: `src/lib/model/ops.test.ts` (extend)

**Interfaces:**

- Produces (consumed by AppState.duplicateFresh):

```ts
/** "Name" -> "Name (2)"; "Name (2)" -> "Name (3)". Strips one trailing " (N)"
 * to find the base, then picks the smallest counter >= 2 not in `existing`. */
export function copyName(name: string, existing: string[]): string;
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/model/ops.test.ts`:

```ts
describe('copyName', () => {
  it('appends (2) to a plain name', () => {
    expect(copyName('Sock', ['Sock'])).toBe('Sock (2)');
  });
  it('increments an existing counter instead of nesting', () => {
    expect(copyName('Sock (2)', ['Sock', 'Sock (2)'])).toBe('Sock (3)');
  });
  it('skips taken counters', () => {
    expect(copyName('Sock', ['Sock', 'Sock (2)', 'Sock (3)'])).toBe('Sock (4)');
  });
  it('fills gaps with the smallest free counter', () => {
    expect(copyName('Sock', ['Sock', 'Sock (3)'])).toBe('Sock (2)');
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** in `ops.ts`:

```ts
export function copyName(name: string, existing: string[]): string {
  const m = name.match(/^(.*?)\s*\((\d+)\)$/);
  const base = m ? m[1] : name;
  const taken = new Set(existing);
  let n = 2;
  while (taken.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}
```

- [ ] **Step 3: Run to verify pass**, then **commit**:

```bash
git add src/lib/model/ops.ts src/lib/model/ops.test.ts
git commit -m "feat(model): copyName counter naming for fresh copies"
```

### Task A4.2: `AppState.duplicateFresh` + sidebar menu item

**Files:**

- Modify: `src/lib/state/app.svelte.ts`
- Modify: `src/lib/components/Sidebar.svelte`
- Modify: `src/lib/i18n/strings.ts` (2 keys ×3)
- Test: `src/lib/state/app.svelte.test.ts` (extend)

**Interfaces:**

- Produces (consumed by Sidebar and CompletionOverlay):

```ts
/** Copies pattern `id` with zeroed progress, names it via copyName, inserts it
 * after the source, makes it active, jumps to the tracker. Undoable. */
duplicateFresh(id: string): void;
```

- i18n keys:

```ts
// en
duplicateFresh: 'Duplicate & start fresh',
freshReady: 'Ready to cast on “{name}”',
// is
duplicateFresh: 'Afrita og byrja upp á nýtt',
freshReady: '„{name}“ tilbúin — fitjaðu upp!',
// pl
duplicateFresh: 'Duplikuj i zacznij od nowa',
freshReady: '„{name}” gotowy — nabierz oczka!',
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/state/app.svelte.test.ts`:

```ts
describe('duplicateFresh', () => {
  it('creates a zero-progress copy named with a counter, active, in track view', async () => {
    const app = await makeApp(); // one pattern "Sock" with some progress
    const src = app.library.patterns[0];
    app.mutate((lib, prog) => {
      prog[src.id] = [src.sections[0].rows[0].id];
    });
    app.duplicateFresh(src.id);
    expect(app.library.patterns).toHaveLength(2);
    const copy = app.library.patterns[1];
    expect(copy.name).toBe(`${src.name} (2)`);
    expect(app.progress[copy.id] ?? []).toEqual([]);
    expect(app.library.activePatternId).toBe(copy.id);
    expect(app.view).toBe('track');
    expect(copy.sections[0].rows[0].id).not.toBe(src.sections[0].rows[0].id); // fresh ids
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** in `app.svelte.ts`:

```ts
duplicateFresh(id: string): void {
  let copyNm = '';
  this.mutate((lib, prog) => {
    const src = lib.patterns.find((x) => x.id === id);
    if (!src) return false;
    const { pattern } = duplicatePattern(src, [], '');
    pattern.name = copyName(src.name, lib.patterns.map((x) => x.name));
    copyNm = pattern.name;
    lib.patterns.splice(lib.patterns.indexOf(src) + 1, 0, pattern);
    lib.activePatternId = pattern.id;
  });
  this.view = 'track';
  this.expanded = {};
  this.justCompleted = null;
  this.showToast(fmt(this.t.freshReady, { name: copyNm }), true);
}
```

(Imports: `duplicatePattern`, `copyName` from `../model/ops`, `fmt` from `../i18n/strings`.)

- [ ] **Step 3: Sidebar menu item** — in `Sidebar.svelte`'s per-pattern menu, after the existing Duplicate item:

```svelte
<button
  class="menuitem"
  onclick={(e) => (e.stopPropagation(), (app.menuFor = null), app.duplicateFresh(p.id))}
  >{t.duplicateFresh}</button
>
```

- [ ] **Step 4: Add i18n keys ×3, run to verify pass** (`pnpm test:run`, strings key-set test enforces all languages), **commit**:

```bash
git add src/lib/state src/lib/components/Sidebar.svelte src/lib/i18n
git commit -m "feat(ui): duplicate & start fresh with counter naming"
```

### Task A4.3: CompletionOverlay component

**Files:**

- Create: `src/lib/components/CompletionOverlay.svelte`
- Modify: `src/lib/components/TrackView.svelte` (mount)
- Modify: `src/lib/i18n/strings.ts` (5 keys ×3)
- Test: `src/lib/components/completion.test.ts` (new)

**Interfaces:**

- Renders when `app.justCompleted === app.activePattern?.id`. Reads stats from `totals()` and `app.meta`. Buttons: `t.duplicateFresh` → `app.duplicateFresh(id)`; `t.close` → `app.justCompleted = null`. Clicking the scrim also closes.
- i18n keys:

```ts
// en
finishedTitle: 'Pattern finished!',
finishedBody: 'Beautifully done. Time to cast off and weave in the ends.',
statRows: '{n} rows knit',
statStarted: 'Started {d}',
statFinished: 'Finished {d}',
close: 'Close',
// is
finishedTitle: 'Uppskrift lokið!',
finishedBody: 'Glæsilegt! Nú er bara að fella af og ganga frá endum.',
statRows: '{n} umferðir prjónaðar',
statStarted: 'Byrjað {d}',
statFinished: 'Lokið {d}',
close: 'Loka',
// pl
finishedTitle: 'Wzór ukończony!',
finishedBody: 'Pięknie! Czas zakończyć robótkę i schować końcówki.',
statRows: 'Przerobione rzędy: {n}',
statStarted: 'Rozpoczęto {d}',
statFinished: 'Ukończono {d}',
close: 'Zamknij',
```

- [ ] **Step 1: Write the failing component test** — create `src/lib/components/completion.test.ts` (same harness style as track.frog.test.ts):

```ts
describe('completion overlay', () => {
  it('appears when the last row is marked done via a tap', async () => {
    const { app } = await renderTrack(); // done = all rows except the last
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Row .* done/i })); // the FAB
    expect(screen.getByText('Pattern finished!')).toBeInTheDocument();
    expect(screen.getByText(/3 rows knit/)).toBeInTheDocument();
  });
  it('does not appear for an already-complete pattern on render', async () => {
    const { app } = await renderTrack({ allDone: true }); // seeded complete, no tap
    expect(screen.queryByText('Pattern finished!')).not.toBeInTheDocument();
  });
  it('Close dismisses; Duplicate & start fresh creates the copy and dismisses', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Row .* done/i }));
    await user.click(screen.getByRole('button', { name: 'Duplicate & start fresh' }));
    expect(app.library.patterns).toHaveLength(2);
    expect(screen.queryByText('Pattern finished!')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** `CompletionOverlay.svelte`:

```svelte
<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { totals } from '../model/progress';
  import { fmt } from '../i18n/strings';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const pat = $derived(app.activePattern);
  const tot = $derived(pat ? totals(pat, app.activeDone) : { done: 0, total: 0, pct: 0 });
  const m = $derived(pat ? app.meta[pat.id] : undefined);
  const df = $derived(new Intl.DateTimeFormat(app.prefs.lang, { dateStyle: 'medium' }));
  const fmtDate = (iso: string) => df.format(new Date(iso));
  // 14 gentle strands falling once; colors from the existing palette only.
  const strands = Array.from({ length: 14 }, (_, i) => ({
    left: 4 + ((i * 37) % 92),
    delay: (i % 7) * 0.18,
    hue: ['var(--accent)', 'var(--green)', 'var(--faint)'][i % 3],
  }));
  function close() {
    app.justCompleted = null;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={close}>
  <div class="confetti" aria-hidden="true">
    {#each strands as s, i (i)}
      <span
        class="strand"
        style:left="{s.left}%"
        style:animation-delay="{s.delay}s"
        style:background={s.hue}
      ></span>
    {/each}
  </div>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card" role="dialog" aria-label={t.finishedTitle} onclick={(e) => e.stopPropagation()}>
    <div class="bigcheck">✓</div>
    <div class="title">{t.finishedTitle}</div>
    <div class="body">{t.finishedBody}</div>
    <div class="stats">
      <div class="stat">{fmt(t.statRows, { n: tot.total })}</div>
      {#if m?.startedAt}<div class="stat">
          {fmt(t.statStarted, { d: fmtDate(m.startedAt) })}
        </div>{/if}
      {#if m?.completedAt}<div class="stat">
          {fmt(t.statFinished, { d: fmtDate(m.completedAt) })}
        </div>{/if}
    </div>
    <button class="primary full" onclick={() => pat && app.duplicateFresh(pat.id)}
      >{t.duplicateFresh}</button
    >
    <button class="bordered full" onclick={close}>{t.close}</button>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(35, 38, 52, 0.55);
    z-index: 80;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    animation: fadeIn 0.15s;
    overflow: hidden;
  }
  .confetti {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .strand {
    position: absolute;
    top: -24px;
    width: 5px;
    height: 18px;
    border-radius: 9999px;
    opacity: 0;
    animation: fall 2.6s ease-in forwards;
  }
  @keyframes fall {
    0% {
      transform: translateY(0) rotate(0deg);
      opacity: 0.9;
    }
    100% {
      transform: translateY(105vh) rotate(240deg);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .strand {
      display: none;
    }
  }
  .card {
    position: relative;
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    width: 100%;
    max-width: 420px;
    padding: 28px 24px 20px;
    box-shadow: var(--lift);
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: center;
  }
  .bigcheck {
    width: 56px;
    height: 56px;
    margin: 0 auto;
    border-radius: 9999px;
    background: var(--green);
    color: var(--ongreen);
    font-size: 28px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .title {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 24px;
    color: var(--ink);
  }
  .body {
    font-size: 15.5px;
    color: var(--mut);
    line-height: 1.5;
  }
  .stats {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 0;
    border-top: 1px solid var(--line2);
    border-bottom: 1px solid var(--line2);
  }
  .stat {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--mut);
    font-variant-numeric: tabular-nums;
  }
  .primary {
    border: none;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 12px;
    padding: 14px 18px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    box-shadow: 0 3px 12px var(--accent-shadow);
  }
  .bordered {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    padding: 12px 18px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .full {
    width: 100%;
  }
</style>
```

- [ ] **Step 3: Mount in `TrackView.svelte`** (import it; after the FAB block):

```svelte
{#if pat && app.justCompleted === pat.id}
  <CompletionOverlay />
{/if}
```

- [ ] **Step 4: Add the i18n keys ×3** and a strings spot-check (`I18N.is.finishedTitle` etc.). Run `pnpm test:run` → PASS.

- [ ] **Step 5: Manual QA** — finish a pattern by tapping: overlay + confetti; close; frog back one row; re-finish → overlay again; reload on a finished pattern → no overlay; dark mode + 360px look right; reduced-motion (devtools emulation) → no strands.

- [ ] **Step 6: Commit**

```bash
git add src/lib/components src/lib/i18n
git commit -m "feat(track): completion overlay with stats, confetti, duplicate-fresh"
```

**PART A RELEASE CHECKPOINT** — Part A is complete and releasable here: `pnpm format:check && pnpm check && pnpm test:run && pnpm build` all green, push to main, verify the deployed site. Do this before starting Part B.

---

# PART B — Accounts & server-side sync (Supabase)

## Batch B1 — Supabase scaffolding, schema, and ops chores

**Batch acceptance criteria:** `supabase/migrations/0001_init.sql` applies cleanly to a fresh Supabase project; RLS blocks cross-user access; the limit trigger rejects a 21st free-tier insert; CI builds with env vars; keepalive workflow exists; `docs/OPS.md` walks through every manual dashboard step. (No app code in this batch.)

### Task B1.1: SQL migration

**Files:**

- Create: `supabase/migrations/0001_init.sql`

**Interfaces:**

- Produces the server contract every later task assumes: tables `public.profiles`, `public.patterns`; function `public.pattern_limit(text)`; trigger error message `pattern_limit_exceeded`.

- [ ] **Step 1: Write the migration** — create `supabase/migrations/0001_init.sql`:

```sql
-- Garnprjón v3 — initial server schema. Applied via the SQL editor (docs/OPS.md).

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'paid')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles
  for select using ((select auth.uid()) = user_id);
-- No insert/update/delete policies: rows are created by trigger below and the
-- tier column is only ever changed with the service role (v4 payments).

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.patterns (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,               -- client-generated id; unique per user
  data jsonb not null,            -- the Pattern object
  progress jsonb not null default '[]'::jsonb,  -- done row ids
  meta jsonb not null default '{}'::jsonb,      -- { startedAt?, completedAt? }
  updated_at timestamptz not null,              -- client clock; LWW key
  deleted_at timestamptz,                        -- tombstone
  primary key (user_id, id)
);
alter table public.patterns enable row level security;
create policy "own patterns" on public.patterns
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ENTITLEMENTS — the single server-side definition. v4 edits ONLY this
-- function (and src/lib/entitlements.ts client-side). null = unlimited.
create function public.pattern_limit(t text)
returns int
language sql immutable
as $$ select case t when 'free' then 20 else null end $$;

create function public.enforce_pattern_limit()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  lim int;
  cnt int;
begin
  select public.pattern_limit(tier) into lim from public.profiles where user_id = new.user_id;
  if lim is null then return new; end if;
  select count(*) into cnt from public.patterns
    where user_id = new.user_id and deleted_at is null;
  if cnt >= lim then
    raise exception 'pattern_limit_exceeded';
  end if;
  return new;
end;
$$;
create trigger patterns_limit
  before insert on public.patterns
  for each row execute function public.enforce_pattern_limit();

-- Tombstone purge after 30 days. Requires the pg_cron extension
-- (Dashboard -> Database -> Extensions -> enable pg_cron). If unavailable,
-- run the DELETE manually now and then — it is an optimization, not correctness.
create extension if not exists pg_cron;
select cron.schedule(
  'purge-pattern-tombstones',
  '0 4 * * *',
  $$ delete from public.patterns where deleted_at is not null and deleted_at < now() - interval '30 days' $$
);
```

- [ ] **Step 2: Verify manually** (needs the Supabase project from Task B1.3): paste into the SQL editor, run; then in the table editor confirm both tables exist with RLS enabled. Using the API docs' curl with the anon key and no JWT, `GET /rest/v1/patterns` must return `[]`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0001_init.sql
git commit -m "feat(server): initial Supabase schema — profiles, patterns, RLS, limit trigger"
```

### Task B1.2: `delete-account` Edge Function

**Files:**

- Create: `supabase/functions/delete-account/index.ts`

**Interfaces:**

- Produces: `POST {SUPABASE_URL}/functions/v1/delete-account` with the user's `Authorization: Bearer <jwt>` header → hard-deletes patterns, profile, and auth user; returns `{ ok: true }`. Consumed by Task B6.3.

- [ ] **Step 1: Write the function** — create `supabase/functions/delete-account/index.ts`:

```ts
// Deno Edge Function. Deployed via `npx supabase functions deploy delete-account`
// (see docs/OPS.md). Deleting an auth user requires the service role, which
// must never ship in the browser bundle — hence this function.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST')
    return new Response('method not allowed', { status: 405, headers: cors });

  const url = Deno.env.get('SUPABASE_URL')!;
  const authed = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const {
    data: { user },
  } = await authed.auth.getUser();
  if (!user) return new Response('unauthorized', { status: 401, headers: cors });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  await admin.from('patterns').delete().eq('user_id', user.id);
  await admin.from('profiles').delete().eq('user_id', user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return new Response('delete failed', { status: 500, headers: cors });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
});
```

- [ ] **Step 2: Deploy + verify manually** (after B1.3): `npx supabase functions deploy delete-account --project-ref <ref>`; then with a throwaway test account, call it with the session JWT and confirm the user disappears from Authentication and both tables.

- [ ] **Step 3: Commit**

```bash
git add supabase/functions
git commit -m "feat(server): delete-account edge function for GDPR hard deletion"
```

### Task B1.3: Project setup docs, CI env, keepalive workflow

**Files:**

- Create: `docs/OPS.md`
- Create: `.env.example`
- Modify: `.github/workflows/ci.yml` (build env)
- Create: `.github/workflows/keepalive.yml`

- [ ] **Step 1: Write `docs/OPS.md`** — the complete manual checklist (perform these while writing it; check off in the doc):

```markdown
# Garnprjón operations notes

## One-time Supabase setup

1. Create project at supabase.com → New project → region **eu-central-1 (Frankfurt)**.
   Record: Project URL, anon key (Settings → API). NEVER put the service_role key in the app or repo.
2. SQL editor → run `supabase/migrations/0001_init.sql`.
3. Authentication → Providers:
   - **Email**: enabled, "Confirm email" OFF (magic link IS the confirmation). Passwords are never used.
   - **Google**: create an OAuth client (Google Cloud console → APIs & Services → Credentials →
     OAuth client ID, type Web). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
     Paste client ID + secret into the Supabase Google provider form.
4. Authentication → URL Configuration:
   - Site URL: `https://<username>.github.io/garnprjon/`
   - Additional redirect URLs: `http://localhost:5173/garnprjon/` (dev).
5. Authentication → Emails → SMTP: configure **Brevo** (free tier, EU) — host
   `smtp-relay.brevo.com`, port 587, the Brevo SMTP login + key, sender = your address.
   Without this, magic links are limited to a couple of internal emails per hour.
6. Edge Function: `npx supabase functions deploy delete-account --project-ref <ref>`.
7. GitHub repo settings:
   - Variables (Settings → Secrets and variables → Actions → Variables):
     `SUPABASE_URL`, `SUPABASE_ANON_KEY` (used at build time; the anon key is public by design).
8. Free-tier note: the project pauses after ~7 days without API activity; the
   keepalive workflow pings it weekly. If it ever pauses anyway, unpause from the dashboard.

## Local development

Copy `.env.example` to `.env.local` and fill in the two values. Without them the
app builds and runs in anonymous-only mode (account corner shows no sign-in).
```

- [ ] **Step 2: `.env.example`:**

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

- [ ] **Step 3: CI build env** — in `.github/workflows/ci.yml`, replace the bare `- run: pnpm build` with:

```yaml
- run: pnpm build
  env:
    VITE_SUPABASE_URL: ${{ vars.SUPABASE_URL }}
    VITE_SUPABASE_ANON_KEY: ${{ vars.SUPABASE_ANON_KEY }}
```

(Tests keep running without env — required by Global Constraints.)

- [ ] **Step 4: Keepalive workflow** — create `.github/workflows/keepalive.yml`:

```yaml
name: Keepalive
on:
  schedule:
    - cron: '0 6 * * 1' # Mondays 06:00 UTC — prevents free-tier pause
  workflow_dispatch:
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -sf "${{ vars.SUPABASE_URL }}/rest/v1/patterns?select=id&limit=1" \
            -H "apikey: ${{ vars.SUPABASE_ANON_KEY }}" \
            -H "Authorization: Bearer ${{ vars.SUPABASE_ANON_KEY }}" > /dev/null
```

(RLS returns `[]` — the request still counts as activity.)

- [ ] **Step 5: Commit**

```bash
git add docs/OPS.md .env.example .github/workflows
git commit -m "chore(ops): supabase setup docs, CI env, weekly keepalive"
```

## Batch B2 — Entitlements module (TDD)

**Batch acceptance criteria:** `entitlements(tier)` is the only client-side source of limits; tests pin the free cap at 20.

### Task B2.1: `src/lib/entitlements.ts`

**Files:**

- Create: `src/lib/entitlements.ts`
- Test: `src/lib/entitlements.test.ts`

**Interfaces:**

- Produces (consumed by sync engine planPush and account UI):

```ts
export type Tier = 'anonymous' | 'free' | 'paid';
export interface Entitlements {
  /** Max patterns stored server-side. null = unlimited. 0 = no sync at all. */
  maxSyncedPatterns: number | null;
}
export function entitlements(tier: Tier): Entitlements;
```

- [ ] **Step 1: Write the failing tests** — `src/lib/entitlements.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { entitlements } from './entitlements';

describe('entitlements', () => {
  it('anonymous users have no sync', () => {
    expect(entitlements('anonymous')).toEqual({ maxSyncedPatterns: 0 });
  });
  it('free accounts sync up to 20 patterns', () => {
    expect(entitlements('free')).toEqual({ maxSyncedPatterns: 20 });
  });
  it('paid accounts are unlimited (v4 scaffold)', () => {
    expect(entitlements('paid')).toEqual({ maxSyncedPatterns: null });
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement**:

```ts
// src/lib/entitlements.ts — THE client-side tier definition. Mirrors
// public.pattern_limit() in supabase/migrations/0001_init.sql. v4 (payments)
// edits only these two places.
export type Tier = 'anonymous' | 'free' | 'paid';

export interface Entitlements {
  /** Max patterns stored server-side. null = unlimited. 0 = no sync at all. */
  maxSyncedPatterns: number | null;
}

export function entitlements(tier: Tier): Entitlements {
  switch (tier) {
    case 'anonymous':
      return { maxSyncedPatterns: 0 };
    case 'free':
      return { maxSyncedPatterns: 20 };
    case 'paid':
      return { maxSyncedPatterns: null };
  }
}
```

- [ ] **Step 3: Run to verify pass**, then **commit**:

```bash
git add src/lib/entitlements.ts src/lib/entitlements.test.ts
git commit -m "feat(entitlements): tier limits module — free cap 20, paid scaffold"
```

## Batch B3 — Sync engine (TDD; the core of Part B)

**Batch acceptance criteria:** pure planning/apply functions plus a transport-injected `runSync` pass tests covering: first push, idempotent re-sync, remote-newer wins, local-newer wins, tombstones both directions, `localOnly` exclusion, free-cap handling with recovery, and re-sign-in dedup. No Svelte imports anywhere in `src/lib/sync/`.

### Task B3.1: Sync types + per-user sync-state store

**Files:**

- Create: `src/lib/sync/types.ts`
- Create: `src/lib/sync/store.ts`
- Test: `src/lib/sync/store.test.ts`

**Interfaces:**

- Produces (consumed by engine, transport, AccountState):

```ts
// src/lib/sync/types.ts — copy exactly
import type { MetaMap, Library, Pattern, ProgressMap } from '../model/types';

export interface RemoteMeta {
  startedAt?: string;
  completedAt?: string;
}

/** Wire format of one server row (camelCase; the transport maps snake_case). */
export interface RemotePattern {
  id: string;
  data: Pattern;
  progress: string[];
  meta: RemoteMeta;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SyncTransport {
  /** All rows (incl. tombstones) with updated_at > since; everything when null. */
  pull(since: string | null): Promise<RemotePattern[]>;
  /** Upserts one row. 'limit' when the server free-cap trigger rejects it. */
  push(row: RemotePattern): Promise<'ok' | 'limit'>;
  /** Tombstones one row (sets deleted_at, bumps updated_at to deletedAt). */
  remove(id: string, deletedAt: string): Promise<void>;
}

/** Per-user, per-device sync bookkeeping. Persisted in garnprjon.sync.<userId>. */
export interface SyncState {
  /** Highest remote updatedAt seen in a completed pull. */
  lastPulledAt: string | null;
  /** patternId -> local meta.updatedAt at last successful push.
   *  Doubles as "exists on server": ids here but missing locally were deleted
   *  locally and need a remote tombstone. */
  pushed: Record<string, string>;
  /** Ids skipped because the free cap was hit; retried each sync. */
  overLimit: string[];
}

export const emptySyncState = (): SyncState => ({
  lastPulledAt: null,
  pushed: {},
  overLimit: [],
});

export interface LocalData {
  library: Library;
  progress: ProgressMap;
  meta: MetaMap;
}
```

```ts
// src/lib/sync/store.ts
export function loadSyncState(userId: string): SyncState | null; // null = never synced on this device
export function saveSyncState(userId: string, s: SyncState): void;
export function clearSyncState(userId: string): void;
```

- [ ] **Step 1: Write the failing tests** — `src/lib/sync/store.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { loadSyncState, saveSyncState, clearSyncState } from './store';
import { emptySyncState } from './types';

beforeEach(() => localStorage.clear());

describe('sync state store', () => {
  it('returns null for a user that never synced here', () => {
    expect(loadSyncState('u1')).toBeNull();
  });
  it('round-trips per user under its own key', () => {
    const s = { ...emptySyncState(), lastPulledAt: 'T1', pushed: { p1: 'T0' } };
    saveSyncState('u1', s);
    expect(loadSyncState('u1')).toEqual(s);
    expect(loadSyncState('u2')).toBeNull();
    expect(localStorage.getItem('garnprjon.sync.u1')).toBeTruthy();
  });
  it('clearSyncState removes only that user', () => {
    saveSyncState('u1', emptySyncState());
    saveSyncState('u2', emptySyncState());
    clearSyncState('u1');
    expect(loadSyncState('u1')).toBeNull();
    expect(loadSyncState('u2')).not.toBeNull();
  });
  it('corrupt state degrades to null (forces a clean re-offer/full pull)', () => {
    localStorage.setItem('garnprjon.sync.u1', '{broken');
    expect(loadSyncState('u1')).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement `store.ts`** (envelope `{ v: 1, data }` like `local.ts`, but corrupt entries are simply dropped — sync state is regenerable bookkeeping, like the wizard draft):

```ts
import { emptySyncState, type SyncState } from './types';

const key = (userId: string) => `garnprjon.sync.${userId}`;

export function loadSyncState(userId: string): SyncState | null {
  const raw = localStorage.getItem(key(userId));
  if (raw === null) return null;
  try {
    const env = JSON.parse(raw) as { v: number; data: SyncState };
    if (env.v !== 1 || typeof env.data !== 'object' || env.data === null) throw new Error();
    return { ...emptySyncState(), ...env.data };
  } catch {
    localStorage.removeItem(key(userId));
    return null;
  }
}

export function saveSyncState(userId: string, s: SyncState): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify({ v: 1, data: s }));
  } catch {
    // quota — sync state is regenerable
  }
}

export function clearSyncState(userId: string): void {
  localStorage.removeItem(key(userId));
}
```

- [ ] **Step 3: Run to verify pass**, then **commit**:

```bash
git add src/lib/sync
git commit -m "feat(sync): types and per-user sync-state store"
```

### Task B3.2: `planPush` + `applyRemote` (pure)

**Files:**

- Create: `src/lib/sync/engine.ts`
- Test: `src/lib/sync/engine.test.ts`

**Interfaces:**

- Produces (consumed by runSync in B3.3):

```ts
/** Pure. What must go up: dirty patterns (updatedAt != pushed[id]) excluding
 * localOnly; deletes = pushed ids no longer in the library. */
export function planPush(
  local: LocalData,
  state: SyncState,
): { upserts: RemotePattern[]; deletes: string[] };

/** Pure. Folds pulled rows into local data with per-pattern LWW:
 * remote wins when row.updatedAt >= local meta.updatedAt (equal = already
 * identical; recording pushed[id] prevents a useless re-push). localOnly
 * patterns are never touched. Tombstones delete unless local is strictly
 * newer. Returns new objects; advances lastPulledAt to the max timestamp seen. */
export function applyRemote(
  local: LocalData,
  rows: RemotePattern[],
  state: SyncState,
): { data: LocalData; state: SyncState };
```

- [ ] **Step 1: Write the failing tests** — `src/lib/sync/engine.test.ts` (fixture helpers at top, reused by B3.3):

```ts
import { describe, it, expect } from 'vitest';
import { planPush, applyRemote } from './engine';
import { emptySyncState, type LocalData, type RemotePattern } from './types';
import type { Pattern } from '../model/types';

const mkPattern = (id: string, name = 'Sock'): Pattern => ({
  id,
  name,
  size: '',
  notes: '',
  sections: [{ id: `${id}-s`, name: 'Cuff', rows: [{ id: `${id}-r1`, text: 'k' }] }],
});
const mkLocal = (
  ...ps: { p: Pattern; done?: string[]; updatedAt: string; localOnly?: boolean }[]
): LocalData => ({
  library: { patterns: ps.map((x) => x.p), activePatternId: ps[0]?.p.id ?? null },
  progress: Object.fromEntries(ps.filter((x) => x.done).map((x) => [x.p.id, x.done!])),
  meta: Object.fromEntries(
    ps.map((x) => [
      x.p.id,
      { updatedAt: x.updatedAt, ...(x.localOnly ? { localOnly: true } : {}) },
    ]),
  ),
});
const mkRemote = (
  p: Pattern,
  updatedAt: string,
  deletedAt: string | null = null,
): RemotePattern => ({
  id: p.id,
  data: p,
  progress: [],
  meta: {},
  updatedAt,
  deletedAt,
});

describe('planPush', () => {
  it('pushes new and changed patterns, skips clean and localOnly ones', () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T2' }, // dirty (pushed at T1)
      { p: mkPattern('b'), updatedAt: 'T1' }, // clean
      { p: mkPattern('c'), updatedAt: 'T2', localOnly: true }, // excluded
      { p: mkPattern('d'), updatedAt: 'T2' }, // new
    );
    const state = { ...emptySyncState(), pushed: { a: 'T1', b: 'T1' } };
    const { upserts, deletes } = planPush(local, state);
    expect(upserts.map((u) => u.id).sort()).toEqual(['a', 'd']);
    expect(deletes).toEqual([]);
  });
  it('locally deleted patterns (pushed but gone) become deletes', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const state = { ...emptySyncState(), pushed: { a: 'T1', gone: 'T1' } };
    expect(planPush(local, state).deletes).toEqual(['gone']);
  });
  it('carries progress and meta timestamps onto the wire row', () => {
    const local = mkLocal({ p: mkPattern('a'), done: ['a-r1'], updatedAt: 'T1' });
    local.meta.a.startedAt = 'S';
    const [row] = planPush(local, emptySyncState()).upserts;
    expect(row.progress).toEqual(['a-r1']);
    expect(row.meta).toEqual({ startedAt: 'S' });
    expect(row.updatedAt).toBe('T1');
    expect(row.deletedAt).toBeNull();
  });
});

describe('applyRemote', () => {
  it('inserts unknown remote patterns and records them as pushed', () => {
    const local = mkLocal();
    const rows = [mkRemote(mkPattern('a'), 'T1')];
    const { data, state } = applyRemote(local, rows, emptySyncState());
    expect(data.library.patterns.map((p) => p.id)).toEqual(['a']);
    expect(data.meta.a.updatedAt).toBe('T1');
    expect(state.pushed.a).toBe('T1');
    expect(state.lastPulledAt).toBe('T1');
  });
  it('remote newer replaces local content and progress', () => {
    const local = mkLocal({ p: mkPattern('a', 'Old'), done: ['a-r1'], updatedAt: 'T1' });
    const newer = { ...mkRemote(mkPattern('a', 'New'), 'T2'), progress: [] as string[] };
    const { data } = applyRemote(local, [newer], emptySyncState());
    expect(data.library.patterns[0].name).toBe('New');
    expect(data.progress.a ?? []).toEqual([]);
  });
  it('local newer is kept (stays dirty for the next push)', () => {
    const local = mkLocal({ p: mkPattern('a', 'Mine'), updatedAt: 'T3' });
    const { data, state } = applyRemote(
      local,
      [mkRemote(mkPattern('a', 'Theirs'), 'T2')],
      emptySyncState(),
    );
    expect(data.library.patterns[0].name).toBe('Mine');
    expect(state.pushed.a).toBeUndefined();
  });
  it('equal timestamps take remote and record pushed (re-sign-in dedup)', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const { data, state } = applyRemote(local, [mkRemote(mkPattern('a'), 'T1')], emptySyncState());
    expect(data.library.patterns).toHaveLength(1);
    expect(state.pushed.a).toBe('T1');
  });
  it('tombstones delete local pattern, progress, and meta', () => {
    const local = mkLocal({ p: mkPattern('a'), done: ['a-r1'], updatedAt: 'T1' });
    const state = { ...emptySyncState(), pushed: { a: 'T1' } };
    const { data, state: s2 } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], state);
    expect(data.library.patterns).toEqual([]);
    expect(data.progress.a).toBeUndefined();
    expect(data.meta.a).toBeUndefined();
    expect(s2.pushed.a).toBeUndefined();
  });
  it('a tombstone loses to strictly newer local edits', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T3' });
    const { data } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], emptySyncState());
    expect(data.library.patterns).toHaveLength(1);
  });
  it('never touches localOnly patterns', () => {
    const local = mkLocal({ p: mkPattern('a', 'Mine'), updatedAt: 'T1', localOnly: true });
    const { data } = applyRemote(
      local,
      [mkRemote(mkPattern('a', 'Theirs'), 'T9')],
      emptySyncState(),
    );
    expect(data.library.patterns[0].name).toBe('Mine');
    expect(data.meta.a.localOnly).toBe(true);
  });
  it('fixes activePatternId when the active pattern is tombstoned', () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    local.library.activePatternId = 'a';
    const { data } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], emptySyncState());
    expect(data.library.activePatternId).toBe('b');
  });
});
```

- [ ] **Step 2: Run to verify failure** — module missing.

- [ ] **Step 3: Implement** `src/lib/sync/engine.ts`:

```ts
import type { LocalData, RemotePattern, SyncState } from './types';

export function planPush(
  local: LocalData,
  state: SyncState,
): { upserts: RemotePattern[]; deletes: string[] } {
  const upserts: RemotePattern[] = [];
  for (const p of local.library.patterns) {
    const m = local.meta[p.id];
    if (!m || m.localOnly) continue;
    if (state.pushed[p.id] === m.updatedAt) continue;
    upserts.push({
      id: p.id,
      data: p,
      progress: local.progress[p.id] ?? [],
      meta: {
        ...(m.startedAt ? { startedAt: m.startedAt } : {}),
        ...(m.completedAt ? { completedAt: m.completedAt } : {}),
      },
      updatedAt: m.updatedAt,
      deletedAt: null,
    });
  }
  const present = new Set(local.library.patterns.map((p) => p.id));
  const deletes = Object.keys(state.pushed).filter((id) => !present.has(id));
  return { upserts, deletes };
}

export function applyRemote(
  local: LocalData,
  rows: RemotePattern[],
  state: SyncState,
): { data: LocalData; state: SyncState } {
  const data: LocalData = structuredClone(local);
  const next: SyncState = structuredClone(state);
  for (const row of rows) {
    const ts = row.deletedAt ?? row.updatedAt;
    if (next.lastPulledAt === null || ts > next.lastPulledAt) next.lastPulledAt = ts;
    const localMeta = data.meta[row.id];
    if (localMeta?.localOnly) continue;
    const idx = data.library.patterns.findIndex((p) => p.id === row.id);
    if (row.deletedAt) {
      // Tombstone: delete unless local edits are strictly newer than the deletion.
      if (idx !== -1 && (!localMeta || localMeta.updatedAt <= row.updatedAt)) {
        data.library.patterns.splice(idx, 1);
        delete data.progress[row.id];
        delete data.meta[row.id];
        if (data.library.activePatternId === row.id) {
          data.library.activePatternId = data.library.patterns[0]?.id ?? null;
        }
      }
      delete next.pushed[row.id];
      continue;
    }
    const remoteWins = idx === -1 || !localMeta || row.updatedAt >= localMeta.updatedAt;
    if (!remoteWins) continue; // local dirty — planPush handles it
    const meta = { ...row.meta, updatedAt: row.updatedAt };
    if (idx === -1) data.library.patterns.push(row.data);
    else data.library.patterns[idx] = row.data;
    data.progress[row.id] = row.progress;
    data.meta[row.id] = meta;
    next.pushed[row.id] = row.updatedAt;
  }
  return { data, state: next };
}
```

- [ ] **Step 4: Run to verify pass**, then **commit**:

```bash
git add src/lib/sync
git commit -m "feat(sync): pure planPush/applyRemote with LWW and tombstones"
```

### Task B3.3: `runSync` orchestrator with cap handling

**Files:**

- Modify: `src/lib/sync/engine.ts`
- Test: `src/lib/sync/engine.test.ts` (extend)

**Interfaces:**

- Produces (consumed by AccountState):

```ts
export interface SyncResult {
  data: LocalData;
  state: SyncState;
  status: 'ok' | 'error';
}
/** Pull -> apply -> push deletes -> push upserts (cap-aware). Transport errors
 * yield status 'error' with whatever progress was durably made. `max` is
 * entitlements(tier).maxSyncedPatterns. `now` supplies tombstone timestamps. */
export async function runSync(
  local: LocalData,
  state: SyncState,
  transport: SyncTransport,
  max: number | null,
  now: () => string,
): Promise<SyncResult>;
```

- [ ] **Step 1: Write the failing tests** — append to `engine.test.ts` a fake transport:

```ts
function fakeTransport(seed: RemotePattern[] = [], opts: { failPull?: boolean } = {}) {
  const rows = new Map(seed.map((r) => [r.id, r]));
  return {
    rows,
    async pull(since: string | null) {
      if (opts.failPull) throw new Error('network');
      return [...rows.values()].filter(
        (r) => since === null || (r.deletedAt ?? r.updatedAt) > since,
      );
    },
    async push(row: RemotePattern) {
      const isNew = !rows.has(row.id) || rows.get(row.id)!.deletedAt !== null;
      const live = [...rows.values()].filter((r) => r.deletedAt === null).length;
      if (isNew && this.capAt !== null && live >= this.capAt) return 'limit' as const;
      rows.set(row.id, row);
      return 'ok' as const;
    },
    capAt: null as number | null, // server-side trigger simulation
    async remove(id: string, deletedAt: string) {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, deletedAt, updatedAt: deletedAt });
    },
  };
}

describe('runSync', () => {
  it('first sync pushes everything and records state', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.status).toBe('ok');
    expect([...tr.rows.keys()].sort()).toEqual(['a', 'b']);
    expect(r.state.pushed).toEqual({ a: 'T1', b: 'T1' });
  });
  it('second sync with no changes is a no-op', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport();
    const r1 = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    const pushCalls = tr.rows.size;
    const r2 = await runSync(r1.data, r1.state, tr, 20, () => 'NOW2');
    expect(r2.status).toBe('ok');
    expect(tr.rows.size).toBe(pushCalls);
  });
  it('local deletions tombstone the server row', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport();
    const r1 = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    const afterDelete: LocalData = {
      library: { patterns: [], activePatternId: null },
      progress: {},
      meta: {},
    };
    const r2 = await runSync(afterDelete, r1.state, tr, 20, () => 'DEL-TS');
    expect(tr.rows.get('a')!.deletedAt).toBe('DEL-TS');
    expect(r2.state.pushed.a).toBeUndefined();
  });
  it('over-cap patterns are skipped, flagged, and recover when room appears', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    tr.capAt = 1;
    const r1 = await runSync(local, emptySyncState(), tr, 1, () => 'NOW');
    expect(r1.status).toBe('ok');
    expect(r1.state.overLimit).toHaveLength(1);
    tr.capAt = 20;
    const r2 = await runSync(r1.data, r1.state, tr, 20, () => 'NOW2');
    expect(r2.state.overLimit).toEqual([]);
    expect(tr.rows.size).toBe(2);
  });
  it('a client-side cap check avoids even attempting pushes past the limit', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    const r = await runSync(local, emptySyncState(), tr, 1, () => 'NOW');
    expect(r.state.overLimit).toHaveLength(1);
    expect(tr.rows.size).toBe(1);
  });
  it('pull failure returns status error and leaves state usable', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport([], { failPull: true });
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.status).toBe('error');
    expect(r.state).toEqual(emptySyncState());
  });
  it('pull + push in one run merges both directions', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T2' });
    const tr = fakeTransport([mkRemote(mkPattern('z'), 'T1')]);
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.data.library.patterns.map((p) => p.id).sort()).toEqual(['a', 'z']);
    expect([...tr.rows.keys()].sort()).toEqual(['a', 'z']);
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** in `engine.ts`:

```ts
export interface SyncResult {
  data: LocalData;
  state: SyncState;
  status: 'ok' | 'error';
}

export async function runSync(
  local: LocalData,
  state: SyncState,
  transport: SyncTransport,
  max: number | null,
  now: () => string,
): Promise<SyncResult> {
  let data = local;
  let s = state;
  try {
    const rows = await transport.pull(s.lastPulledAt);
    ({ data, state: s } = applyRemote(data, rows, s));

    const { upserts, deletes } = planPush(data, s);
    s = structuredClone(s);
    for (const id of deletes) {
      await transport.remove(id, now());
      delete s.pushed[id];
      s.overLimit = s.overLimit.filter((x) => x !== id);
    }
    let serverCount = Object.keys(s.pushed).length;
    const overLimit: string[] = [];
    for (const row of upserts) {
      const isNew = !(row.id in s.pushed);
      if (isNew && max !== null && serverCount >= max) {
        overLimit.push(row.id);
        continue;
      }
      const res = await transport.push(row);
      if (res === 'limit') {
        overLimit.push(row.id);
        continue;
      }
      s.pushed[row.id] = row.updatedAt;
      if (isNew) serverCount++;
    }
    s.overLimit = overLimit;
    return { data, state: s, status: 'ok' };
  } catch {
    return { data, state: s, status: 'error' };
  }
}
```

- [ ] **Step 3: Run to verify pass** — `pnpm test:run src/lib/sync` → PASS; full `pnpm test:run` → PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/sync
git commit -m "feat(sync): runSync orchestrator with cap handling and error resilience"
```

## Batch B4 — Auth glue + AccountState sync orchestration (TDD)

**Batch acceptance criteria:** with env vars absent, `authAvailable` is false and nothing changes; with a (faked) session, AccountState fetches the tier, restores per-user sync state, runs debounced syncs after mutations, surfaces status and over-limit ids; **first sign-in with existing local patterns does NOT auto-push** (it parks on `importOfferPending` until Batch B6 resolves it).

### Task B4.1: Supabase client + auth wrapper

**Files:**

- Create: `src/lib/auth/client.ts`
- Create: `src/lib/auth/auth.ts`
- Modify: `src/vite-env.d.ts`
- Modify: `package.json` (dependency)

**Interfaces:**

- Produces (consumed by AccountState wiring in B7 and AuthSheet in B5):

```ts
// client.ts
export const supabase: SupabaseClient | null; // null when env vars are absent
export const authAvailable: boolean;

// auth.ts
export interface SessionInfo {
  userId: string;
  email: string | null;
}
export function signInWithGoogle(): Promise<void>; // redirects away
export function sendMagicLink(email: string): Promise<void>; // throws on failure
export function signOut(): Promise<void>;
/** Fires immediately with the current session, then on every change. Returns unsubscribe. */
export function onSession(cb: (s: SessionInfo | null) => void): () => void;
```

- [ ] **Step 1: Install the dependency** — `pnpm add @supabase/supabase-js` (the project's first and only runtime dependency; sanctioned by Global Constraints).

- [ ] **Step 2: Implement `src/lib/auth/client.ts`:**

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** null when the build has no Supabase config — the app then runs anonymous-only. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const authAvailable = supabase !== null;
```

And `src/vite-env.d.ts` gains:

```ts
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

- [ ] **Step 3: Implement `src/lib/auth/auth.ts`:**

```ts
import { supabase } from './client';

export interface SessionInfo {
  userId: string;
  email: string | null;
}

/** Where OAuth/magic-link redirects land — the deployed app (or dev server). */
const redirectTo = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function sendMagicLink(email: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export function onSession(cb: (s: SessionInfo | null) => void): () => void {
  if (!supabase) {
    cb(null);
    return () => {};
  }
  const toInfo = (u: { id: string; email?: string } | null | undefined): SessionInfo | null =>
    u ? { userId: u.id, email: u.email ?? null } : null;
  void supabase.auth.getSession().then(({ data }) => cb(toInfo(data.session?.user)));
  const { data } = supabase.auth.onAuthStateChange((_ev, session) => cb(toInfo(session?.user)));
  return () => data.subscription.unsubscribe();
}
```

- [ ] **Step 4: Verify** — `pnpm check && pnpm test:run` still green with no env vars set (nothing imports these modules yet). **Commit:**

```bash
git add package.json pnpm-lock.yaml src/lib/auth src/vite-env.d.ts
git commit -m "feat(auth): supabase client guarded by env, google + magic-link wrappers"
```

### Task B4.2: AccountState — session, tier, debounced sync

**Files:**

- Create: `src/lib/state/account.svelte.ts`
- Modify: `src/lib/state/app.svelte.ts` (two small hooks)
- Test: `src/lib/state/account.svelte.test.ts`

**Interfaces:**

- `AppState` gains (consumed by AccountState):

```ts
/** Invoked (if set) after every mutate() and undo() commit. */
afterMutate: (() => void) | null = null;
/** Sync pull results: replace data + persist WITHOUT clearing the undo stack
 * (an undo after a pull is just another local edit; LWW reconciles it). */
applySyncResult(data: { library: Library; progress: ProgressMap; meta: MetaMap }): void;
```

- Produces (consumed by Sidebar/AuthSheet in B5, flows in B6, wiring in B7):

```ts
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface AccountDeps {
  auth: {
    onSession(cb: (s: SessionInfo | null) => void): () => void;
    signOut(): Promise<void>;
  };
  transportFor(userId: string): SyncTransport;
  fetchTier(userId: string): Promise<Tier>;
  deleteAccount(): Promise<void>; // calls the edge function (B7)
  online(): boolean; // () => navigator.onLine in prod
  now(): string; // () => new Date().toISOString()
  debounceMs?: number; // default 2000; tests pass 0
}

export class AccountState {
  session: SessionInfo | null; // $state
  tier: Tier; // $state, 'anonymous' when signed out
  syncStatus: SyncStatus; // $state
  overLimit: string[]; // $state — pattern ids not synced due to the cap
  sheetOpen: boolean; // $state — auth sheet visibility (B5)
  importOfferPending: boolean; // $state — B6 resolves this
  constructor(app: AppState, deps: AccountDeps);
  start(): void; // subscribe to sessions; call once at boot
  requestSync(): void; // debounced syncNow
  syncNow(): Promise<void>;
}
```

- [ ] **Step 1: Write the failing tests** — `src/lib/state/account.svelte.test.ts`. Build: a real `AppState` over the fake adapter (reuse the app test helpers), a `fakeTransport` (copy the one from `engine.test.ts`), and manual session emission:

```ts
function makeAccount(
  app: AppState,
  opts: { tier?: Tier; online?: boolean; seeded?: RemotePattern[] } = {},
) {
  let emit: (s: SessionInfo | null) => void = () => {};
  const tr = fakeTransport(opts.seeded ?? []);
  const acct = new AccountState(app, {
    auth: { onSession: (cb) => ((emit = cb), () => {}), signOut: async () => emit(null) },
    transportFor: () => tr,
    fetchTier: async () => opts.tier ?? 'free',
    deleteAccount: async () => {},
    online: () => opts.online ?? true,
    now: () => new Date().toISOString(),
    debounceMs: 0,
  });
  acct.start();
  return { acct, tr, signIn: (u = 'u1') => emit({ userId: u, email: 'a@b.c' }) };
}

describe('AccountState', () => {
  it('anonymous by default; tier fetched on sign-in', async () => {
    const app = await makeApp({ empty: true }); // helper: no patterns
    const { acct, signIn } = makeAccount(app);
    expect(acct.tier).toBe('anonymous');
    signIn();
    await vi.waitFor(() => expect(acct.tier).toBe('free'));
  });
  it('empty device: sign-in creates sync state and pulls account patterns', async () => {
    const app = await makeApp({ empty: true });
    const { acct, signIn } = makeAccount(app, { seeded: [mkRemote(mkPattern('z'), 'T1')] });
    signIn();
    await vi.waitFor(() => expect(app.library.patterns.map((p) => p.id)).toEqual(['z']));
    expect(loadSyncState('u1')).not.toBeNull();
    expect(acct.syncStatus).toBe('idle');
  });
  it('device WITH local patterns and no sync state parks on importOfferPending — no push', async () => {
    const app = await makeApp(); // helper seeds one local pattern
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(acct.importOfferPending).toBe(true));
    expect(tr.rows.size).toBe(0); // nothing pushed without consent
  });
  it('mutations trigger a debounced sync for signed-in users', async () => {
    const app = await makeApp({ empty: true });
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    app.addPattern(mkPattern('n1'));
    await vi.waitFor(() => expect(tr.rows.has('n1')).toBe(true));
  });
  it('offline mutations mark status offline and sync succeeds when retried online', async () => {
    const app = await makeApp({ empty: true });
    const online = { value: true };
    const { acct, tr, signIn } = makeAccount(app, { online: () => online.value } as never);
    // adapt makeAccount to accept a function for online in the implementation of the helper
    signIn();
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    online.value = false;
    app.addPattern(mkPattern('n1'));
    await vi.waitFor(() => expect(acct.syncStatus).toBe('offline'));
    online.value = true;
    await acct.syncNow();
    expect(tr.rows.has('n1')).toBe(true);
    expect(acct.syncStatus).toBe('idle');
  });
  it('over-cap ids surface on acct.overLimit', async () => {
    const app = await makeApp({ empty: true });
    const { acct, signIn } = makeAccount(app, { tier: 'free' });
    signIn();
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    for (let i = 0; i < 21; i++) app.addPattern(mkPattern(`p${i}`));
    await acct.syncNow();
    expect(acct.overLimit).toHaveLength(1);
  });
});
```

(Adjust `makeApp` / `mkPattern` / `mkRemote` helper names to the actual test files; keep the assertions. `vi.waitFor` handles the async session → tier → sync chain.)

- [ ] **Step 2: Run to verify failure**, then **implement.** First the two `AppState` hooks in `app.svelte.ts`:

```ts
afterMutate: (() => void) | null = null;
// at the very end of mutate() and undo():  this.afterMutate?.();

applySyncResult(data: { library: Library; progress: ProgressMap; meta: MetaMap }): void {
  this.library = data.library;
  this.progress = data.progress;
  this.meta = data.meta;
  void this.#storage.saveLibrary(data.library);
  void this.#storage.saveProgress(data.progress);
  void this.#storage.saveMeta(data.meta);
}
```

Then `src/lib/state/account.svelte.ts`:

```ts
import { entitlements, type Tier } from '../entitlements';
import { runSync } from '../sync/engine';
import { clearSyncState, loadSyncState, saveSyncState } from '../sync/store';
import { emptySyncState, type LocalData, type SyncState, type SyncTransport } from '../sync/types';
import type { MetaMap } from '../model/types';
import type { SessionInfo } from '../auth/auth';
import type { AppState } from './app.svelte';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface AccountDeps {
  auth: {
    onSession(cb: (s: SessionInfo | null) => void): () => void;
    signOut(): Promise<void>;
  };
  transportFor(userId: string): SyncTransport;
  fetchTier(userId: string): Promise<Tier>;
  deleteAccount(): Promise<void>;
  online(): boolean;
  now(): string;
  debounceMs?: number;
}

export class AccountState {
  session = $state<SessionInfo | null>(null);
  tier = $state<Tier>('anonymous');
  syncStatus = $state<SyncStatus>('idle');
  overLimit = $state<string[]>([]);
  sheetOpen = $state(false);
  importOfferPending = $state(false);

  #app: AppState;
  #deps: AccountDeps;
  #syncState: SyncState = emptySyncState();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running = false;

  constructor(app: AppState, deps: AccountDeps) {
    this.#app = app;
    this.#deps = deps;
    app.afterMutate = () => this.requestSync();
  }

  start(): void {
    this.#deps.auth.onSession((s) => void this.#onSession(s));
  }

  async #onSession(s: SessionInfo | null): Promise<void> {
    this.session = s;
    this.importOfferPending = false;
    if (!s) {
      this.tier = 'anonymous';
      this.syncStatus = 'idle';
      this.overLimit = [];
      return;
    }
    this.tier = await this.#deps.fetchTier(s.userId);
    const stored = loadSyncState(s.userId);
    if (stored === null && this.#app.library.patterns.length > 0) {
      // First sign-in on a device that has local data: NEVER push without
      // consent. Batch B6's import flow resolves this.
      this.importOfferPending = true;
      return;
    }
    this.#syncState = stored ?? emptySyncState();
    if (stored === null) saveSyncState(s.userId, this.#syncState);
    await this.syncNow();
  }

  requestSync(): void {
    if (!this.session || this.importOfferPending) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.syncNow(), this.#deps.debounceMs ?? 2000);
  }

  async syncNow(): Promise<void> {
    const s = this.session;
    if (!s || this.importOfferPending || this.#running) return;
    if (!this.#deps.online()) {
      this.syncStatus = 'offline';
      return;
    }
    this.#running = true;
    this.syncStatus = 'syncing';
    try {
      const local: LocalData = {
        library: structuredClone($state.snapshot(this.#app.library)),
        progress: structuredClone($state.snapshot(this.#app.progress)),
        meta: structuredClone($state.snapshot(this.#app.meta)) as MetaMap,
      };
      const result = await runSync(
        local,
        this.#syncState,
        this.#deps.transportFor(s.userId),
        entitlements(this.tier).maxSyncedPatterns,
        this.#deps.now,
      );
      this.#syncState = result.state;
      saveSyncState(s.userId, result.state);
      this.overLimit = result.state.overLimit;
      // Only apply if remote actually changed something (cheap deep compare).
      if (JSON.stringify(result.data) !== JSON.stringify(local)) {
        this.#app.applySyncResult(result.data);
      }
      this.syncStatus = result.status === 'ok' ? 'idle' : 'error';
    } finally {
      this.#running = false;
    }
  }
}
```

- [ ] **Step 3: Run to verify pass** — `pnpm test:run` → PASS (existing AppState tests unaffected: `afterMutate` defaults to null).

- [ ] **Step 4: Commit**

```bash
git add src/lib/state
git commit -m "feat(state): AccountState — session, tier, debounced background sync"
```

## Batch B5 — Account UI: strings, three-way dialog, auth sheet, real account corner

**Batch acceptance criteria:** every Part B string exists ×3 languages; `app.choose()` renders a three-button dialog; the sidebar account corner has signed-out/signed-in states (mock "Astrid Vala" gone); the auth sheet sends magic links and starts Google OAuth; anonymous messaging appears only in the account menu + one dismissible hint card; device-only and over-cap badges render.

### Task B5.1: All Part B i18n keys

**Files:**

- Modify: `src/lib/i18n/strings.ts`
- Modify: `src/lib/components/Sidebar.svelte` (only to keep it compiling: the `signedInAs`/`mockSignin` uses are replaced in B5.4 — for now leave Sidebar untouched and keep the two old keys; they are deleted in B5.4)
- Test: `src/lib/i18n/strings.test.ts` (extend)

- [ ] **Step 1: Write the failing test:**

```ts
it('includes v3 account keys', () => {
  expect(I18N.en.googleBtn).toBe('Continue with Google');
  expect(I18N.is.signIn).toBe('Skrá inn');
  expect(I18N.pl.signOutRemove).toBe('Usuń i wyloguj');
  expect(I18N.en.limitBody).toContain('{n}');
});
```

- [ ] **Step 2: Add ALL of the following keys to each language table** (copy verbatim; `{...}` placeholders go through `fmt`):

```ts
// ---- en ----
signIn: 'Sign in',
notSignedIn: 'Not signed in',
localData: 'Data stays on this device',
signInTitle: 'Sign in to Garnprjón',
signInSub: 'Free account — your patterns follow you across devices.',
googleBtn: 'Continue with Google',
emailLabel: 'Or get a sign-in link by email — no password needed',
phEmail: 'you@example.com',
sendLink: 'Send sign-in link',
linkSent: 'Link sent — check your inbox at {email}.',
authFailed: 'Sign-in failed. Please try again.',
localNote: 'Your patterns live only in this browser. Clearing browser data removes them — an account keeps them safe.',
hintTitle: 'Knitting on more than one device?',
hintBody: 'A free account keeps your patterns backed up and in sync.',
dismiss: 'Dismiss',
syncedOk: 'Synced ✓',
syncing: 'Syncing…',
syncOffline: 'Offline — changes saved on this device',
syncError: 'Sync hiccup — will retry',
deviceOnly: 'Device only',
notSyncedCap: 'Not synced — free limit',
importDevice: 'Import device patterns…',
signedInAsEmail: 'Signed in as {email}',
paidPlan: 'Paid plan',
privacyPolicy: 'Privacy policy',
importOfferTitle: 'Bring your patterns?',
importOfferMsg: 'Import {n} patterns from this device into your account?',
importAllBtn: 'Import all',
keepLocalBtn: 'Keep them device-only',
signOutTitle: 'Sign out',
signOutMsg: 'Remove your patterns from this device? They stay safe in your account.',
signOutRemove: 'Remove & sign out',
signOutKeep: 'Keep a local copy',
unsyncedWarn: 'Some changes haven’t synced yet. Sign out anyway and lose them?',
signOutAnyway: 'Sign out anyway',
deleteAccount: 'Delete account',
deleteConfirm1: 'Delete your account and every pattern stored in it? This cannot be undone.',
deleteConfirm2: 'Really delete everything? Your data is erased from the server immediately.',
accountDeleted: 'Account deleted',
deleteFailed: 'Could not delete the account. Please try again.',
limitTitle: 'Sync limit reached',
limitBody: 'Free accounts sync up to {n} patterns. Extra patterns stay on this device only.',

// ---- is ----
signIn: 'Skrá inn',
notSignedIn: 'Ekki innskráð',
localData: 'Gögn geymast aðeins á þessu tæki',
signInTitle: 'Skráðu þig inn í Garnprjón',
signInSub: 'Ókeypis aðgangur — uppskriftirnar fylgja þér á milli tækja.',
googleBtn: 'Halda áfram með Google',
emailLabel: 'Eða fáðu innskráningarhlekk í tölvupósti — ekkert lykilorð',
phEmail: 'thu@daemi.is',
sendLink: 'Senda innskráningarhlekk',
linkSent: 'Hlekkur sendur — athugaðu pósthólfið {email}.',
authFailed: 'Innskráning mistókst. Reyndu aftur.',
localNote: 'Uppskriftirnar þínar eru aðeins geymdar í þessum vafra. Ef vafragögn eru hreinsuð hverfa þær — aðgangur geymir þær örugglega.',
hintTitle: 'Prjónarðu á fleiri en einu tæki?',
hintBody: 'Ókeypis aðgangur geymir uppskriftirnar og samstillir þær.',
dismiss: 'Sleppa',
syncedOk: 'Samstillt ✓',
syncing: 'Samstilli…',
syncOffline: 'Ónettengt — breytingar vistaðar á tækinu',
syncError: 'Samstilling mistókst — reyni aftur',
deviceOnly: 'Aðeins á tækinu',
notSyncedCap: 'Ekki samstillt — hámarki náð',
importDevice: 'Flytja inn uppskriftir af tækinu…',
signedInAsEmail: 'Innskráð sem {email}',
paidPlan: 'Greidd áskrift',
privacyPolicy: 'Persónuverndarstefna',
importOfferTitle: 'Taka uppskriftirnar með?',
importOfferMsg: 'Flytja {n} uppskriftir af þessu tæki inn á aðganginn þinn?',
importAllBtn: 'Flytja allar inn',
keepLocalBtn: 'Geyma aðeins á tækinu',
signOutTitle: 'Skrá út',
signOutMsg: 'Fjarlægja uppskriftirnar af þessu tæki? Þær eru áfram öruggar á aðganginum.',
signOutRemove: 'Fjarlægja og skrá út',
signOutKeep: 'Halda afriti á tækinu',
unsyncedWarn: 'Sumar breytingar hafa ekki samstillst. Skrá út samt og tapa þeim?',
signOutAnyway: 'Skrá út samt',
deleteAccount: 'Eyða aðgangi',
deleteConfirm1: 'Eyða aðganginum og öllum uppskriftum á honum? Þetta er ekki hægt að afturkalla.',
deleteConfirm2: 'Alveg viss? Gögnunum er eytt af netþjóninum samstundis.',
accountDeleted: 'Aðgangi eytt',
deleteFailed: 'Ekki tókst að eyða aðganginum. Reyndu aftur.',
limitTitle: 'Samstillingarhámarki náð',
limitBody: 'Ókeypis aðgangur samstillir allt að {n} uppskriftir. Umframuppskriftir geymast aðeins á tækinu.',

// ---- pl ----
signIn: 'Zaloguj się',
notSignedIn: 'Niezalogowano',
localData: 'Dane tylko na tym urządzeniu',
signInTitle: 'Zaloguj się do Garnprjón',
signInSub: 'Darmowe konto — wzory podążają za tobą między urządzeniami.',
googleBtn: 'Kontynuuj przez Google',
emailLabel: 'Albo otrzymaj link do logowania e-mailem — bez hasła',
phEmail: 'ty@przyklad.pl',
sendLink: 'Wyślij link do logowania',
linkSent: 'Link wysłany — sprawdź skrzynkę {email}.',
authFailed: 'Logowanie nie powiodło się. Spróbuj ponownie.',
localNote: 'Twoje wzory są zapisane tylko w tej przeglądarce. Wyczyszczenie danych przeglądarki je usunie — konto trzyma je bezpiecznie.',
hintTitle: 'Robisz na drutach na kilku urządzeniach?',
hintBody: 'Darmowe konto tworzy kopię zapasową wzorów i je synchronizuje.',
dismiss: 'Odrzuć',
syncedOk: 'Zsynchronizowano ✓',
syncing: 'Synchronizowanie…',
syncOffline: 'Offline — zmiany zapisane na urządzeniu',
syncError: 'Błąd synchronizacji — spróbuję ponownie',
deviceOnly: 'Tylko na urządzeniu',
notSyncedCap: 'Niezsynchronizowane — limit darmowy',
importDevice: 'Importuj wzory z urządzenia…',
signedInAsEmail: 'Zalogowano jako {email}',
paidPlan: 'Plan płatny',
privacyPolicy: 'Polityka prywatności',
importOfferTitle: 'Zabrać wzory ze sobą?',
importOfferMsg: 'Zaimportować {n} wzorów z tego urządzenia na twoje konto?',
importAllBtn: 'Importuj wszystkie',
keepLocalBtn: 'Zostaw tylko na urządzeniu',
signOutTitle: 'Wyloguj się',
signOutMsg: 'Usunąć wzory z tego urządzenia? Pozostaną bezpieczne na koncie.',
signOutRemove: 'Usuń i wyloguj',
signOutKeep: 'Zachowaj lokalną kopię',
unsyncedWarn: 'Część zmian nie została zsynchronizowana. Wylogować mimo to i je utracić?',
signOutAnyway: 'Wyloguj mimo to',
deleteAccount: 'Usuń konto',
deleteConfirm1: 'Usunąć konto i wszystkie zapisane na nim wzory? Tego nie można cofnąć.',
deleteConfirm2: 'Na pewno usunąć wszystko? Dane zostaną natychmiast wymazane z serwera.',
accountDeleted: 'Konto usunięte',
deleteFailed: 'Nie udało się usunąć konta. Spróbuj ponownie.',
limitTitle: 'Osiągnięto limit synchronizacji',
limitBody: 'Darmowe konta synchronizują do {n} wzorów. Nadmiarowe wzory pozostają tylko na tym urządzeniu.',
```

- [ ] **Step 3: Run to verify pass** (`pnpm test:run` — the key-set test enforces all three languages), **commit**:

```bash
git add src/lib/i18n
git commit -m "feat(i18n): all v3 account/sync strings in EN/IS/PL"
```

### Task B5.2: `app.choose()` — three-way dialog

**Files:**

- Modify: `src/lib/state/app.svelte.ts` (DialogState + method)
- Modify: `src/lib/components/Dialog.svelte`
- Test: `src/lib/state/app.svelte.test.ts` (extend)

**Interfaces:**

- Produces (consumed by B6 flows):

```ts
// DialogState gains: altLabel: string; // '' = no third button (existing dialogs)
// closeDialog(value: boolean | string | null | 'alt')
/** Confirm-style dialog with an extra middle button. Resolves which was chosen;
 * null on cancel/dismiss. */
choose(
  message: string,
  opts: { title: string; confirmLabel: string; altLabel: string; danger?: boolean },
): Promise<'confirm' | 'alt' | null>;
```

- [ ] **Step 1: Write the failing tests:**

```ts
describe('choose dialog', () => {
  it('resolves confirm / alt / null according to closeDialog', async () => {
    const app = await makeApp();
    const p1 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog(true);
    expect(await p1).toBe('confirm');
    const p2 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog('alt');
    expect(await p2).toBe('alt');
    const p3 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog(null);
    expect(await p3).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement**: add `altLabel: string` to `DialogState` (existing `confirm`/`prompt` pass `altLabel: ''`); widen `closeDialog`'s parameter and each `resolve` signature to include `'alt'`; add:

```ts
choose(
  message: string,
  opts: { title: string; confirmLabel: string; altLabel: string; danger?: boolean },
): Promise<'confirm' | 'alt' | null> {
  this.dialog?.resolve(this.dialog.kind === 'confirm' ? false : null);
  return new Promise((resolve) => {
    this.dialog = {
      kind: 'confirm',
      title: opts.title,
      message,
      confirmLabel: opts.confirmLabel,
      altLabel: opts.altLabel,
      danger: opts.danger ?? false,
      initial: '',
      placeholder: '',
      resolve: (v) => resolve(v === true ? 'confirm' : v === 'alt' ? 'alt' : null),
    };
  });
}
```

In `Dialog.svelte`, render the extra button between Cancel and Confirm when `app.dialog.altLabel` is non-empty (copy the cancel button's styling, `onclick={() => app.closeDialog('alt')}`, label `{app.dialog.altLabel}`).

- [ ] **Step 3: Run to verify pass**, then **commit**:

```bash
git add src/lib/state src/lib/components/Dialog.svelte
git commit -m "feat(ui): three-way choose() dialog"
```

### Task B5.3: AuthSheet component

**Files:**

- Create: `src/lib/components/AuthSheet.svelte`
- Test: `src/lib/components/authsheet.test.ts` (new)

**Interfaces:**

- Props: `{ onGoogle: () => Promise<void>; onEmail: (email: string) => Promise<void>; onClose: () => void }` — pure presentation; the caller (Sidebar, B5.4) wires the real auth functions so tests inject fakes.

- [ ] **Step 1: Write the failing tests:**

```ts
describe('AuthSheet', () => {
  it('sends a magic link and shows the sent state', async () => {
    const onEmail = vi.fn(async () => {});
    render(AuthSheet, { props: { onGoogle: vi.fn(), onEmail, onClose: vi.fn() } }); // inside i18n/app context harness
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('you@example.com'), 'a@b.is');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));
    expect(onEmail).toHaveBeenCalledWith('a@b.is');
    expect(screen.getByText(/check your inbox at a@b\.is/)).toBeInTheDocument();
  });
  it('shows an error toast message on failure and stays open', async () => {
    const onEmail = vi.fn(async () => {
      throw new Error('nope');
    });
    const { app } = renderSheet({ onEmail }); // harness variant returning app
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('you@example.com'), 'a@b.is');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));
    expect(app.toast?.msg).toBe('Sign-in failed. Please try again.');
  });
  it('has a Google button and a privacy link', () => {
    renderSheet({});
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** `AuthSheet.svelte` — overlay + card exactly in `PasteModal.svelte`'s vocabulary:

```svelte
<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { fmt } from '../i18n/strings';

  let {
    onGoogle,
    onEmail,
    onClose,
  }: {
    onGoogle: () => Promise<void>;
    onEmail: (email: string) => Promise<void>;
    onClose: () => void;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  let email = $state('');
  let sentTo = $state<string | null>(null);
  let busy = $state(false);

  async function google() {
    try {
      await onGoogle(); // redirects away on success
    } catch {
      app.showToast(t.authFailed, false);
    }
  }
  async function send(e: Event) {
    e.preventDefault();
    const addr = email.trim();
    if (!addr || busy) return;
    busy = true;
    try {
      await onEmail(addr);
      sentTo = addr;
    } catch {
      app.showToast(t.authFailed, false);
    } finally {
      busy = false;
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={onClose}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card" onclick={(e) => e.stopPropagation()}>
    <div class="title">{t.signInTitle}</div>
    <div class="hint">{t.signInSub}</div>
    {#if sentTo}
      <div class="sent">{fmt(t.linkSent, { email: sentTo })}</div>
      <div class="buttons"><button class="cancel" onclick={onClose}>{t.close}</button></div>
    {:else}
      <button class="primary full" onclick={google}>{t.googleBtn}</button>
      <div class="hint sep">{t.emailLabel}</div>
      <form onsubmit={send}>
        <input type="email" bind:value={email} placeholder={t.phEmail} required />
        <div class="buttons">
          <button type="button" class="cancel" onclick={onClose}>{t.cancel}</button>
          <button type="submit" class="primary" disabled={busy}>{t.sendLink}</button>
        </div>
      </form>
    {/if}
    <a class="privacy" href="privacy.html" target="_blank" rel="noreferrer">{t.privacyPolicy}</a>
  </div>
</div>
```

Styles: copy `.overlay`, `.card`, `.title`, `.hint`, `.buttons`, `.cancel`, `.primary` from `PasteModal.svelte` verbatim; add `.full { width: 100%; }`, `.sep { margin-top: 14px; }`, `.sent { font-size: 15.5px; color: var(--ink); padding: 12px 0; }`, `input[type='email'] { width: 100%; font-size: 15.5px; padding: 10px 12px; border: 2px solid var(--line); border-radius: 12px; background: var(--inputbg); color: var(--ink); font-family: inherit; }`, `.privacy { display: block; margin-top: 12px; font-size: 13px; color: var(--mut); text-align: center; }`.

- [ ] **Step 3: Run to verify pass**, then **commit**:

```bash
git add src/lib/components
git commit -m "feat(ui): auth sheet — google oauth and magic-link entry"
```

### Task B5.4: Real account corner, hint card, badges

**Files:**

- Modify: `src/lib/components/Sidebar.svelte`
- Modify: `src/lib/components/App.svelte` (provide 'account' context — see wiring note)
- Modify: `src/lib/model/types.ts` + `src/lib/storage/adapter.ts` (`Prefs` gains `hintAccountDismissed?: boolean`; `DEFAULT_PREFS` unchanged — optional field, spread-over-defaults keeps old prefs valid)
- Modify: `src/lib/state/app.svelte.ts` (`dismissAccountHint()`)
- Modify: `src/lib/i18n/strings.ts` (DELETE `mockSignin` and `signedInAs` from all three tables now that their uses go)
- Test: `src/lib/components/sidebar.account.test.ts` (new)

**Wiring note:** `AccountState` is provided via Svelte context key `'account'` with type `AccountState | null` — `null` when `authAvailable` is false. `App.svelte` receives it as an optional prop (`let { app, account = null } = $props()`) and calls `setContext('account', account)`. Real construction happens in `main.ts` in Task B7.2; component tests build their own.

- [ ] **Step 1: Write the failing tests** — `sidebar.account.test.ts` (harness: render Sidebar with app + account contexts):

```ts
describe('account corner', () => {
  it('signed out with auth available: shows Sign in row; menu has local-storage note', async () => {
    const { user } = await renderSidebar({ account: makeFakeAccount({ session: null }) });
    expect(screen.getByText('Not signed in')).toBeInTheDocument();
    await user.click(screen.getByText('Not signed in'));
    expect(screen.getByText(/live only in this browser/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
  it('auth unavailable (no env): no sign-in button, note still present', async () => {
    const { user } = await renderSidebar({ account: null });
    await user.click(screen.getByText('Not signed in'));
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export data' })).toBeInTheDocument();
  });
  it('signed in: email, plan, sync status, sign out and delete entries', async () => {
    const { user } = await renderSidebar({
      account: makeFakeAccount({
        session: { userId: 'u1', email: 'a@b.is' },
        tier: 'free',
        syncStatus: 'idle',
      }),
    });
    await user.click(screen.getByText('a@b.is'));
    expect(screen.getByText('Synced ✓')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument();
  });
  it('hint card shows for anonymous users with 2+ patterns and dismisses into prefs', async () => {
    const { app, user } = await renderSidebar({ account: null, patterns: 2 });
    expect(screen.getByText('Knitting on more than one device?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(app.prefs.hintAccountDismissed).toBe(true);
    expect(screen.queryByText('Knitting on more than one device?')).not.toBeInTheDocument();
  });
  it('device-only badge renders for localOnly patterns', async () => {
    const { app } = await renderSidebar({ account: null, patterns: 1 });
    // seed meta localOnly for the pattern before render (harness option)
    expect(screen.getByText('Device only')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement Sidebar changes:**

Replace the whole `.account` block's script + markup:

```ts
import type { AccountState } from '../state/account.svelte';
const account = getContext<AccountState | null>('account');

const syncLabel = $derived(
  !account || !account.session
    ? ''
    : account.syncStatus === 'syncing'
      ? t.syncing
      : account.syncStatus === 'offline'
        ? t.syncOffline
        : account.syncStatus === 'error'
          ? t.syncError
          : t.syncedOk,
);
const hasLocalOnly = $derived(app.library.patterns.some((p) => app.meta[p.id]?.localOnly));
const showHint = $derived(
  (!account || !account.session) &&
    app.library.patterns.length >= 2 &&
    !app.prefs.hintAccountDismissed,
);
```

Account row markup (replaces the Astrid Vala mock):

```svelte
<div class="account">
  {#if app.accountMenu}
    <div class="accmenu">
      {#if account?.session}
        <div class="signedin">{fmt(t.signedInAsEmail, { email: account.session.email ?? '' })}</div>
        <div class="signedin">{syncLabel}</div>
        {#if hasLocalOnly}
          <button
            class="menuitem"
            onclick={(e) => (e.stopPropagation(), account.importDevicePatterns())}
            >{t.importDevice}</button
          >
        {/if}
        <button class="menuitem" onclick={exportData}>{t.exportData}</button>
        <button class="menuitem" onclick={pickImportFile}>{t.importData}</button>
        <button
          class="menuitem"
          onclick={(e) => (e.stopPropagation(), (app.accountMenu = false), account.signOutFlow())}
          >{t.signOut}</button
        >
        <button
          class="menuitem danger"
          onclick={(e) => (
            e.stopPropagation(),
            (app.accountMenu = false),
            account.deleteAccountFlow()
          )}>{t.deleteAccount}</button
        >
      {:else}
        <div class="signedin">{t.localNote}</div>
        {#if account}
          <button
            class="menuitem"
            onclick={(e) => (
              e.stopPropagation(),
              (app.accountMenu = false),
              (account.sheetOpen = true)
            )}>{t.signIn}</button
          >
        {/if}
        <button class="menuitem" onclick={exportData}>{t.exportData}</button>
        <button class="menuitem" onclick={pickImportFile}>{t.importData}</button>
      {/if}
      <a class="menuitem plain" href="privacy.html" target="_blank" rel="noreferrer"
        >{t.privacyPolicy}</a
      >
    </div>
  {/if}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="accrow" onclick={toggleAccount}>
    <div class="avatar">{account?.session?.email?.[0]?.toUpperCase() ?? '🧶'}</div>
    <div class="accinfo">
      <div class="accname">{account?.session ? (account.session.email ?? '') : t.notSignedIn}</div>
      <div class="accplan">
        {account?.session ? (account.tier === 'paid' ? t.paidPlan : t.freePlan) : t.localData}
      </div>
    </div>
    <div class="caret">▾</div>
  </div>
  <input type="file" ... (unchanged) />
</div>
```

Delete the old `signOut()` mock handler; `.plain` style: `text-decoration: none;`. `signOutFlow` / `deleteAccountFlow` / `importDevicePatterns` arrive in B6 — until then add them to `AccountState` as stubs that only `console.warn('not implemented')` IF implementing B5 before B6; otherwise implement B6 first and come back — the test above only asserts the buttons exist.

Hint card, inserted in the `.list` div after the import-PDF button:

```svelte
{#if showHint}
  <div class="hintcard">
    <div class="hinttitle">{t.hintTitle}</div>
    <div class="hintbody">{t.hintBody}</div>
    <div class="hintrow">
      {#if account}
        <button class="hintsignin" onclick={() => (account.sheetOpen = true)}>{t.signIn}</button>
      {/if}
      <button class="hintdismiss" onclick={() => app.dismissAccountHint()}>{t.dismiss}</button>
    </div>
  </div>
{/if}
```

Styles reuse the vocabulary: `.hintcard { margin-top: 8px; border: 2px dashed var(--dash); border-radius: 12px; padding: 12px; }`, `.hinttitle { font-weight: 700; font-size: 14px; color: var(--ink); }`, `.hintbody { font-size: 13px; color: var(--mut); margin: 4px 0 8px; }`, `.hintrow { display: flex; gap: 8px; }`, `.hintsignin` copies `.newpattern` at small padding (`padding: 7px 12px; font-size: 13px;`), `.hintdismiss` copies `.lang`.

Badges in the pattern list item, next to `.itemlabel`:

```svelte
{#if app.meta[p.id]?.localOnly}
  <span class="badge2">{t.deviceOnly}</span>
{:else if account?.overLimit.includes(p.id)}
  <span class="badge2">{t.notSyncedCap}</span>
{/if}
```

`.badge2` copies the existing `.soon` pill style.

`AppState.dismissAccountHint()`:

```ts
dismissAccountHint(): void {
  this.prefs = { ...this.prefs, hintAccountDismissed: true };
  void this.#storage.savePrefs($state.snapshot(this.prefs));
}
```

Also render the sheet + delete the two dead keys: in `App.svelte` add `{#if account?.sheetOpen}<AuthSheet onGoogle={signInWithGoogle} onEmail={sendMagicLink} onClose={() => (account.sheetOpen = false)} />{/if}` (imports from `../auth/auth`); remove `mockSignin`/`signedInAs` from all three string tables.

- [ ] **Step 3: Run to verify pass** — `pnpm test:run` → PASS (strings key-set test catches leftover uses of deleted keys).

- [ ] **Step 4: Commit**

```bash
git add src/lib src/App.svelte
git commit -m "feat(ui): real account corner, auth sheet wiring, hint card, sync badges"
```

## Batch B6 — Account flows: first-sign-in import, sign-out, delete, cap dialog (TDD)

**Batch acceptance criteria:** first sign-in with local data shows the import offer and honors all three outcomes; sign-out asks remove/keep, flushes or warns about unsynced changes, and never tombstones server data during the local wipe; delete-account double-confirms and wipes both ends; hitting the cap explains itself once.

### Task B6.1: `AppState.resetLocalData` + `setLocalOnly`

**Files:**

- Modify: `src/lib/state/app.svelte.ts`
- Test: `src/lib/state/app.svelte.test.ts` (extend)

**Interfaces:**

```ts
/** Wipe to a clean anonymous state (sign-out "remove"). Does NOT fire
 * afterMutate — a local wipe must never be treated as content edits to sync. */
resetLocalData(): void;
/** Set/clear the localOnly meta flag. Clearing marks the pattern dirty
 * implicitly (it was never pushed, so planPush picks it up). */
setLocalOnly(ids: string[], value: boolean): void;
```

- [ ] **Step 1: Write the failing tests:**

```ts
describe('resetLocalData / setLocalOnly', () => {
  it('resetLocalData empties all three stores, undo stack, and persists', async () => {
    const app = await makeApp();
    app.mutate((lib, prog) => {
      prog[app.library.patterns[0].id] = [app.library.patterns[0].sections[0].rows[0].id];
    });
    let fired = 0;
    app.afterMutate = () => fired++;
    const before = fired;
    app.resetLocalData();
    expect(app.library.patterns).toEqual([]);
    expect(app.progress).toEqual({});
    expect(app.meta).toEqual({});
    expect(app.canUndo).toBe(false);
    expect(fired).toBe(before); // afterMutate NOT fired
  });
  it('setLocalOnly toggles the meta flag without touching content', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    app.setLocalOnly([pid], true);
    expect(app.meta[pid].localOnly).toBe(true);
    app.setLocalOnly([pid], false);
    expect(app.meta[pid].localOnly).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement:**

```ts
resetLocalData(): void {
  this.library = { patterns: [], activePatternId: null };
  this.progress = {};
  this.meta = {};
  this.#undoStack.length = 0;
  this.canUndo = false;
  this.justCompleted = null;
  void this.#storage.saveLibrary({ patterns: [], activePatternId: null });
  void this.#storage.saveProgress({});
  void this.#storage.saveMeta({});
}

setLocalOnly(ids: string[], value: boolean): void {
  const m = structuredClone($state.snapshot(this.meta)) as MetaMap;
  const now = new Date().toISOString();
  for (const id of ids) {
    const e = m[id] ?? { updatedAt: now };
    if (value) e.localOnly = true;
    else delete e.localOnly;
    m[id] = e;
  }
  this.meta = m;
  void this.#storage.saveMeta(m);
}
```

(Note: `load()` reseeds the sample pattern only when the library **key is absent**; `resetLocalData` writes an empty library envelope, so a reload after sign-out shows the clean empty state, not the demo sock.)

- [ ] **Step 3: Run to verify pass**, then **commit:**

```bash
git add src/lib/state
git commit -m "feat(state): resetLocalData and localOnly flag management"
```

### Task B6.2: Import offer + `importDevicePatterns`

**Files:**

- Modify: `src/lib/state/account.svelte.ts`
- Test: `src/lib/state/account.svelte.test.ts` (extend)

**Interfaces:**

```ts
/** Runs the first-sign-in dialog when importOfferPending. Outcomes:
 *  'confirm' -> clear all localOnly flags, fresh sync state, full sync (upsert-by-id dedup)
 *  'alt'     -> mark ALL current patterns localOnly, fresh sync state, sync (pulls account data alongside)
 *  null      -> leave pending (re-offered next session)                       */
resolveImportOffer(): Promise<void>;
/** Account-menu action: clears every localOnly flag and syncs. */
importDevicePatterns(): void;
```

- [ ] **Step 1: Write the failing tests** (drive dialogs via `app.closeDialog`; `vi.waitFor` for the dialog to appear):

```ts
describe('first sign-in import', () => {
  it('import-all pushes local patterns and clears the offer', async () => {
    const app = await makeApp(); // one local pattern
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(true); // 'Import all'
    await vi.waitFor(() => expect(tr.rows.size).toBe(1));
    expect(acct.importOfferPending).toBe(false);
    expect(loadSyncState('u1')).not.toBeNull();
  });
  it('keep-device-only marks patterns localOnly and pushes nothing local', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    const { acct, tr, signIn } = makeAccount(app, { seeded: [mkRemote(mkPattern('z'), 'T1')] });
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog('alt');
    await vi.waitFor(() => expect(app.library.patterns.some((p) => p.id === 'z')).toBe(true)); // account data pulled
    expect(app.meta[pid].localOnly).toBe(true);
    expect(tr.rows.has(pid)).toBe(false);
  });
  it('cancel leaves the offer pending and nothing synced', async () => {
    const app = await makeApp();
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(null);
    await vi.waitFor(() => expect(app.dialog).toBeNull());
    expect(acct.importOfferPending).toBe(true);
    expect(tr.rows.size).toBe(0);
  });
  it('importDevicePatterns clears flags and syncs the freed patterns', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    app.setLocalOnly([pid], true);
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog('alt'); // keep device-only first
    await vi.waitFor(() => expect(acct.importOfferPending).toBe(false));
    acct.importDevicePatterns();
    await vi.waitFor(() => expect(tr.rows.has(pid)).toBe(true));
  });
});
```

- [ ] **Step 2: Run to verify failure**, then **implement** in `account.svelte.ts`:

In `#onSession`, replace the parking `return` with `void this.resolveImportOffer(); return;` and add:

```ts
async resolveImportOffer(): Promise<void> {
  const s = this.session;
  if (!s || !this.importOfferPending) return;
  const t = this.#app.t;
  const n = this.#app.library.patterns.length;
  const r = await this.#app.choose(fmt(t.importOfferMsg, { n }), {
    title: t.importOfferTitle,
    confirmLabel: t.importAllBtn,
    altLabel: t.keepLocalBtn,
  });
  if (r === null) return; // decide later; offer re-appears next session
  const ids = this.#app.library.patterns.map((p) => p.id);
  this.#app.setLocalOnly(ids, r === 'alt');
  this.importOfferPending = false;
  this.#syncState = emptySyncState();
  saveSyncState(s.userId, this.#syncState);
  await this.syncNow();
}

importDevicePatterns(): void {
  const ids = this.#app.library.patterns.filter((p) => this.#app.meta[p.id]?.localOnly).map((p) => p.id);
  if (!ids.length) return;
  this.#app.setLocalOnly(ids, false);
  this.requestSync();
}
```

(Import `fmt` from `../i18n/strings`. The 'confirm' branch calls `setLocalOnly(ids, false)` deliberately — it clears stale flags left by an earlier "keep a local copy" sign-out.)

- [ ] **Step 3: Run to verify pass**, then **commit:**

```bash
git add src/lib/state
git commit -m "feat(account): first-sign-in import offer and device-pattern import"
```

### Task B6.3: Sign-out, delete-account, cap dialog

**Files:**

- Modify: `src/lib/state/account.svelte.ts`
- Test: `src/lib/state/account.svelte.test.ts` (extend)

**Interfaces:**

```ts
signOutFlow(): Promise<void>;
deleteAccountFlow(): Promise<void>;
```

- [ ] **Step 1: Write the failing tests:**

```ts
describe('sign-out', () => {
  async function signedInApp(opts = {}) {
    const app = await makeApp({ empty: true });
    const acct = makeAccount(app, opts);
    acct.signIn();
    await vi.waitFor(() => expect(acct.acct.syncStatus).toBe('idle'));
    app.addPattern(mkPattern('a'));
    await acct.acct.syncNow();
    return { app, ...acct };
  }
  it('remove wipes local data but leaves server rows intact', async () => {
    const { app, acct, tr } = await signedInApp();
    const flow = acct.signOutFlow();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(true); // Remove & sign out
    await flow;
    expect(app.library.patterns).toEqual([]);
    expect(tr.rows.has('a')).toBe(true); // NO tombstone from the wipe
    expect(acct.session).toBeNull();
    expect(loadSyncState('u1')).toBeNull();
  });
  it('keep converts data to anonymous local data', async () => {
    const { app, acct } = await signedInApp();
    const flow = acct.signOutFlow();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog('alt'); // Keep a local copy
    await flow;
    expect(app.library.patterns).toHaveLength(1);
    expect(acct.session).toBeNull();
    expect(loadSyncState('u1')).toBeNull();
  });
  it('offline with unsynced changes warns first; cancel aborts', async () => {
    const online = { value: true };
    const { app, acct } = await signedInApp({ online: () => online.value });
    online.value = false;
    app.addPattern(mkPattern('unsynced'));
    const flow = acct.signOutFlow();
    await vi.waitFor(() => expect(app.dialog?.message).toContain('haven’t synced'));
    app.closeDialog(false); // cancel the warning
    await flow;
    expect(acct.session).not.toBeNull(); // still signed in
  });
});

describe('delete account', () => {
  it('double-confirms, calls deleteAccount, wipes local state', async () => {
    const app = await makeApp({ empty: true });
    const deleted = { value: false };
    const h = makeAccount(app, { deleteAccount: async () => (deleted.value = true) });
    h.signIn();
    await vi.waitFor(() => expect(h.acct.syncStatus).toBe('idle'));
    app.addPattern(mkPattern('a'));
    const flow = h.acct.deleteAccountFlow();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(true); // confirm 1
    await vi.waitFor(() => expect(app.dialog?.message).toContain('Really delete'));
    app.closeDialog(true); // confirm 2
    await flow;
    expect(deleted.value).toBe(true);
    expect(app.library.patterns).toEqual([]);
    expect(h.acct.session).toBeNull();
  });
});

describe('cap dialog', () => {
  it('shows the one-time limit explanation when overLimit first appears', async () => {
    const app = await makeApp({ empty: true });
    const h = makeAccount(app, { tier: 'free' });
    h.signIn();
    await vi.waitFor(() => expect(h.acct.syncStatus).toBe('idle'));
    for (let i = 0; i < 21; i++) app.addPattern(mkPattern(`p${i}`));
    await h.acct.syncNow();
    expect(app.dialog?.message).toContain('sync up to 20 patterns');
    app.closeDialog(true);
    await h.acct.syncNow(); // still over — but no second dialog
    expect(app.dialog).toBeNull();
  });
});
```

(Extend the `makeAccount` helper to accept `online` as a function and a `deleteAccount` override, and to expose `signOutFlow`/`deleteAccountFlow` passthroughs as used above.)

- [ ] **Step 2: Run to verify failure**, then **implement** in `account.svelte.ts`:

```ts
async signOutFlow(): Promise<void> {
  const s = this.session;
  if (!s) return;
  const t = this.#app.t;
  await this.syncNow(); // best-effort flush
  const pending = planPush(this.#localData(), this.#syncState);
  if (pending.upserts.length > 0 || pending.deletes.length > 0) {
    const ok = await this.#app.confirm(t.unsyncedWarn, {
      title: t.signOutTitle,
      confirmLabel: t.signOutAnyway,
      danger: true,
    });
    if (!ok) return;
  }
  const r = await this.#app.choose(t.signOutMsg, {
    title: t.signOutTitle,
    confirmLabel: t.signOutRemove,
    altLabel: t.signOutKeep,
  });
  if (r === null) return;
  // Order matters: neutralize sync bookkeeping BEFORE wiping, so no code path
  // can interpret the wipe as deletions to tombstone.
  clearTimeout(this.#timer);
  this.#syncState = emptySyncState();
  clearSyncState(s.userId);
  await this.#deps.auth.signOut(); // fires onSession(null) -> session cleared
  if (r === 'confirm') this.#app.resetLocalData();
}

async deleteAccountFlow(): Promise<void> {
  const s = this.session;
  if (!s) return;
  const t = this.#app.t;
  const base = { title: t.deleteAccount, confirmLabel: t.deleteAccount, danger: true };
  if (!(await this.#app.confirm(t.deleteConfirm1, base))) return;
  if (!(await this.#app.confirm(t.deleteConfirm2, base))) return;
  try {
    await this.#deps.deleteAccount();
  } catch {
    this.#app.showToast(t.deleteFailed, false);
    return;
  }
  clearTimeout(this.#timer);
  this.#syncState = emptySyncState();
  clearSyncState(s.userId);
  await this.#deps.auth.signOut();
  this.#app.resetLocalData();
  this.#app.showToast(t.accountDeleted, false);
}
```

Extract the `LocalData` construction in `syncNow` into a private `#localData()` helper (used above). In `syncNow`, after `this.overLimit = result.state.overLimit;` add the one-time cap dialog:

```ts
if (result.state.overLimit.length > 0 && !this.#capExplained) {
  this.#capExplained = true; // instance field, reset on sign-in
  const max = entitlements(this.tier).maxSyncedPatterns;
  void this.#app.confirm(fmt(this.#app.t.limitBody, { n: max ?? 0 }), {
    title: this.#app.t.limitTitle,
    confirmLabel: this.#app.t.ok,
  });
}
```

(`#capExplained = false` set in `#onSession` for each new session — once per session, not per sync. New imports needed in `account.svelte.ts` for this task: `planPush` from `../sync/engine`, `fmt` from `../i18n/strings`.)

- [ ] **Step 3: Run to verify pass** — `pnpm test:run` → all PASS.

- [ ] **Step 4: Commit**

```bash
git add src/lib/state
git commit -m "feat(account): sign-out, delete-account, and cap-explanation flows"
```

## Batch B7 — Supabase transport, wiring, privacy page, release QA

**Batch acceptance criteria:** real transport maps rows and detects the cap error; `main.ts` wires everything only when `authAvailable`; privacy page exists and is linked; the full manual QA checklist passes against the real Supabase project; CI green; deployed.

### Task B7.1: Supabase transport + account API calls

**Files:**

- Create: `src/lib/sync/supabaseTransport.ts`
- Create: `src/lib/auth/api.ts`

**Interfaces:**

- Produces (consumed by main.ts wiring):

```ts
// supabaseTransport.ts
export function supabaseTransport(client: SupabaseClient, userId: string): SyncTransport;
// api.ts
export async function fetchTier(client: SupabaseClient, userId: string): Promise<Tier>;
export async function deleteAccount(client: SupabaseClient): Promise<void>;
```

- [ ] **Step 1: Implement `supabaseTransport.ts`** (no unit tests — the logic is a thin mapping; it is covered by the manual QA checklist in B7.4):

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Pattern } from '../model/types';
import type { RemoteMeta, RemotePattern, SyncTransport } from './types';

interface Row {
  id: string;
  data: Pattern;
  progress: string[];
  meta: RemoteMeta;
  updated_at: string;
  deleted_at: string | null;
}

export function supabaseTransport(client: SupabaseClient, userId: string): SyncTransport {
  return {
    async pull(since) {
      let q = client.from('patterns').select('id, data, progress, meta, updated_at, deleted_at');
      if (since !== null) q = q.gt('updated_at', since);
      const { data, error } = await q;
      if (error) throw error;
      return (data as Row[]).map((r) => ({
        id: r.id,
        data: r.data,
        progress: r.progress,
        meta: r.meta,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
      }));
    },
    async push(row) {
      const { error } = await client.from('patterns').upsert({
        user_id: userId,
        id: row.id,
        data: row.data,
        progress: row.progress,
        meta: row.meta,
        updated_at: row.updatedAt,
        deleted_at: null,
      });
      if (error) {
        if (error.message.includes('pattern_limit_exceeded')) return 'limit';
        throw error;
      }
      return 'ok';
    },
    async remove(id, deletedAt) {
      const { error } = await client
        .from('patterns')
        .update({ deleted_at: deletedAt, updated_at: deletedAt })
        .eq('user_id', userId)
        .eq('id', id);
      if (error) throw error;
    },
  };
}
```

(RLS scopes every query to the signed-in user automatically; the explicit `user_id` filters are belt-and-braces. Note `remove` also bumps `updated_at` so other devices pull the tombstone.)

- [ ] **Step 2: Implement `auth/api.ts`:**

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tier } from '../entitlements';

export async function fetchTier(client: SupabaseClient, userId: string): Promise<Tier> {
  const { data } = await client.from('profiles').select('tier').eq('user_id', userId).single();
  return data?.tier === 'paid' ? 'paid' : 'free';
}

export async function deleteAccount(client: SupabaseClient): Promise<void> {
  const { error } = await client.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
}
```

- [ ] **Step 3: `pnpm check` clean, commit:**

```bash
git add src/lib/sync/supabaseTransport.ts src/lib/auth/api.ts
git commit -m "feat(sync): supabase transport and account api calls"
```

### Task B7.2: main.ts wiring

**Files:**

- Modify: `src/main.ts` (read it first and follow its existing mount pattern)
- Modify: `src/App.svelte` (accept the optional `account` prop if not already done in B5.4)

- [ ] **Step 1: Wire it** — in `main.ts`, after constructing `AppState`:

```ts
import { authAvailable, supabase } from './lib/auth/client';
import * as auth from './lib/auth/auth';
import { fetchTier, deleteAccount } from './lib/auth/api';
import { supabaseTransport } from './lib/sync/supabaseTransport';
import { AccountState } from './lib/state/account.svelte';

const account = authAvailable
  ? new AccountState(app, {
      auth: { onSession: auth.onSession, signOut: auth.signOut },
      transportFor: (userId) => supabaseTransport(supabase!, userId),
      fetchTier: (userId) => fetchTier(supabase!, userId),
      deleteAccount: () => deleteAccount(supabase!),
      online: () => navigator.onLine,
      now: () => new Date().toISOString(),
    })
  : null;
account?.start();
// pass `account` alongside `app` in the mount props
```

Also add an `online` listener so reconnection syncs promptly — in `App.svelte`'s script:

```ts
$effect(() => {
  const onOnline = () => account?.requestSync();
  window.addEventListener('online', onOnline);
  return () => window.removeEventListener('online', onOnline);
});
```

- [ ] **Step 2: Verify** — `pnpm build` without env vars (anonymous-only bundle works, no crash); `pnpm dev` with `.env.local` → sign-in flow reachable. `pnpm test:run` green.

- [ ] **Step 3: Commit:**

```bash
git add src/main.ts src/App.svelte
git commit -m "feat(app): wire real account state when supabase env is present"
```

### Task B7.3: Privacy policy page

**Files:**

- Create: `public/privacy.html`

- [ ] **Step 1: Create the page** — plain static HTML, no build step (served at `/garnprjon/privacy.html`). Structure with clearly marked placeholder text **for the maintainer to replace before announcing the feature**:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Garnprjón — Privacy policy</title>
    <style>
      body {
        font-family: system-ui, sans-serif;
        max-width: 640px;
        margin: 40px auto;
        padding: 0 16px;
        line-height: 1.6;
        color: #232634;
      }
      h1 {
        font-size: 28px;
      }
      h2 {
        font-size: 20px;
        margin-top: 28px;
      }
    </style>
  </head>
  <body>
    <h1>Garnprjón — Privacy policy</h1>
    <p><em>[PLACEHOLDER — maintainer writes final text. Keep the section structure.]</em></p>
    <h2>What is stored</h2>
    <p>
      [Anonymous use: everything stays in your browser. With an account: your email address and your
      knitting patterns/progress are stored on our EU-hosted database (Supabase, Frankfurt).]
    </p>
    <h2>Sign-in</h2>
    <p>
      [Google OAuth or email magic links. No passwords are ever stored. Magic-link emails are sent
      via Brevo.]
    </p>
    <h2>Your rights</h2>
    <p>
      [Export all your data anytime from the account menu. Deleting your account erases all
      server-side data immediately.]
    </p>
    <h2>Contact</h2>
    <p>[maintainer email]</p>
  </body>
</html>
```

- [ ] **Step 2: Verify links** — the `privacy.html` links added in B5.3/B5.4 resolve in `pnpm dev` and in the built `dist/`.

- [ ] **Step 3: Commit:**

```bash
git add public/privacy.html
git commit -m "feat: privacy policy page (placeholder text for maintainer)"
```

### Task B7.4: Manual QA checklist + release

- [ ] **Step 1: Run the full manual QA against the real Supabase project** (two browsers = two "devices"):

1. Anonymous: app works exactly as v2 (create, track, frog, complete, duplicate); no nags; hint card appears at 2 patterns, dismisses permanently.
2. Sign-in with Google; sign-in with magic link (real email through Brevo).
3. First sign-in with 2 local patterns → offer → Import all → rows appear in the Supabase table editor. Sign out (keep copy), sign back in → **no duplicates**.
4. Browser B: sign in → patterns appear. Edit a row text in A, wait ~3s, reload B → change arrives.
5. Delete a pattern in A → disappears from B after sync; tombstone row visible in the table (deleted_at set).
6. Offline (devtools) in A: mark rows done → status "Offline — changes saved on this device"; go online → syncs.
7. Free cap: with 20 synced, create #21 → dialog appears once; badge on the pattern; delete one synced pattern → #21 syncs on next change/sync.
8. Sign-out "Remove & sign out" → clean empty app, server rows intact. Sign-out "Keep a local copy" → data stays, works anonymously.
9. Export data (signed in) → file contains all patterns. Delete account → double confirm → user gone from Supabase Auth + tables; app reset locally.
10. Both auth flows land back on the GH Pages URL (redirect config correct).
11. Left-handed mode, dark mode, ÍS and PL languages spot-checked across the new screens.

- [ ] **Step 2: Full local gate** — `pnpm format:check && pnpm check && pnpm test:run && pnpm build` all green.

- [ ] **Step 3: Commit any QA fixes, push, verify the deployed site, and tag** the release notes in the commit message:

```bash
git add -A && git commit -m "polish: v3 QA pass — accounts and sync live"
```

---

## Deployment story (recap for the maintainer)

Unchanged: static build on GitHub Pages via the existing CI workflow. New moving parts: a Supabase project (Frankfurt) reachable directly from the browser, two GitHub Actions **variables** (`SUPABASE_URL`, `SUPABASE_ANON_KEY` — public-by-design), one Edge Function, one weekly keepalive workflow, and Brevo SMTP configured in the Supabase dashboard. Everything manual is in `docs/OPS.md`. Roadmap fit: v4 (payments) touches `entitlements.ts` + `pattern_limit()` + a webhook that updates `profiles.tier`; v5 (PDF/LLM ingestion) produces bare `Pattern` objects that flow through the existing review component and sync like any other pattern.
