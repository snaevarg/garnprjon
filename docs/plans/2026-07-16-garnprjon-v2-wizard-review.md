# Garnprjón v2 Implementation Plan — Pattern Creation Wizard + Shared Review Component

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a guided, mobile-first pattern-creation wizard (section-by-section transcription with draft autosave) and a shared, input-agnostic pattern review component that shows the fully expanded pattern with inline editing before saving — as the wizard's final step and the confirmation step for wizard-entered bulk paste.

**Architecture:** The wizard's navigation/validation logic is a pure TypeScript state machine in `src/lib/wizard/` (the TDD surface), storing _raw user inputs_ per section so back-navigation is lossless; expansion to a real `Pattern` happens once, on entering review. The review component (`PatternReview.svelte`) accepts exactly `{ pattern: Pattern }` plus callbacks — it never touches the library until Save and mutates its draft only through pure `model/ops` functions (two new ops: `splitSection`, `mergeSectionWithNext`). Draft persistence goes through three new `StorageAdapter` methods so the future backend inherits it. The existing editor, tracker, and paste-append flow are not refactored; the only schema change is an additive optional `Section.note` field with **no** `SCHEMA_VERSION` bump.

**Tech Stack:** Same as v1 — Svelte 5 (runes), Vite 7, TypeScript, pnpm, Vitest + jsdom + @testing-library/svelte, Prettier. No new dependencies.

## Global Constraints

- **No new runtime dependencies.** No router, no state library, no form library.
- `src/lib/model/`, `src/lib/wizard/`, `src/lib/storage/` must not import from Svelte or touch `window`/`document` (existing exception: `storage/local.ts` uses `localStorage`).
- All pure functions treat inputs as immutable and return new objects (v1 `ops.ts` convention: `structuredClone` then mutate the clone; invalid operations return `null`, no-op moves return the input reference).
- **`SCHEMA_VERSION` stays 1.** `Section.note` is additive and optional; old data lacks it, old code ignores and preserves it. Do not bump the version — a cached old build reading bumped envelopes would back them up as corrupt and reseed.
- **Identical structures guarantee:** wizard, editor, and bulk paste must all produce plain `Pattern` objects — no wizard-only fields on `Pattern`/`Section`/`Row` (the raw wizard inputs live only in the draft, which is discarded on save).
- Open-ended repeats ("knit until piece measures 15 cm") are **ordinary text rows** ticked once when finished. No counters, no special tracker affordance.
- The wizard draft is **not** part of the export file (`buildExport`/`parseImport` unchanged).
- Undo semantics follow v1: committing the finished pattern to the library is undoable; wizard-internal edits and review edits are local component state, not on the undo stack.
- Every user-visible string goes through `I18N` with EN/ÍS/PL translations. Buttons keep accessible names (tests select by role + name).
- Visual language: reuse the existing component vocabulary. When this plan says "primary button style", copy the `.primary` class from `EditorView.svelte`; "card" means the 16px-radius `linear-gradient(135deg, var(--card), var(--mantle))` card with `2px solid var(--line)` border and `var(--shadow)` used everywhere; icon buttons, inputs, and overlays match `EditorSection.svelte` / `PasteModal.svelte` / `Dialog.svelte`. Do not invent new colors, fonts, radii, or shadows.
- Mobile acceptance floor: no horizontal page scroll at 360 px viewport width on any wizard/review screen; primary actions thumb-reachable (bottom of screen).
- Package manager **pnpm**, Node 22. Every batch ends with `pnpm format:check`, `pnpm check`, and `pnpm test:run` all passing, then a commit ending with the `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` trailer (repo convention).

## Approved product decisions (from brainstorming — do not relitigate)

1. **Wizard is the front door.** Sidebar "＋ New pattern" opens the wizard; its entry screen offers "Walk me through it" vs "Paste the whole pattern". The editor is no longer a creation path (still reachable via Edit on an existing pattern).
2. **Editor's paste-append stays untouched** — no review step there.
3. **Review accepts exactly `{ pattern: Pattern }`** — repeat adjustment is the generic row-range × N tool plus row deletion, not provenance-aware steppers.
4. **Draft autosave: single slot**, autosaved on every change, resume-or-discard offered when the wizard opens with a draft present, silently kept when backing out.
5. **Share ops, not markup:** review is a new track-like component over shared pure ops; the editor is not refactored.
6. On wizard Save: pattern appended to library, made active, jump to the tracker.

## File structure (v2 delta)

```
src/lib/
├── model/
│   ├── types.ts            # MODIFY: Section gains note?: string
│   └── ops.ts              # MODIFY: full-row cloning; ADD splitSection, mergeSectionWithNext
├── wizard/                  # NEW — pure TS, no Svelte imports
│   ├── types.ts            # SectionShape, SectionInput, WizardState, guards
│   ├── machine.ts          # initialWizard, canAdvance, next, back, addAnother
│   └── expand.ts           # expandSection, buildPattern
├── storage/
│   ├── adapter.ts          # MODIFY: load/save/clearWizardDraft on StorageAdapter
│   └── local.ts            # MODIFY: wizardDraft store (key, envelope, migrations slot)
├── state/app.svelte.ts     # MODIFY: view 'wizard', addPattern(), draft passthrough
├── i18n/strings.ts         # MODIFY: ~35 new keys × 3 languages
└── components/
    ├── PatternReview.svelte # NEW — shared review component
    ├── WizardView.svelte    # NEW — wizard screens + autosave + resume
    ├── WizardRowsEntry.svelte # NEW — reusable enter-to-add row list input
    ├── App.svelte           # MODIFY: render WizardView for view 'wizard'
    ├── Sidebar.svelte       # MODIFY: New pattern → wizard
    ├── TrackView.svelte     # MODIFY: no-pattern empty state gets a New-pattern CTA
    ├── SectionCard.svelte   # MODIFY: render section note
    └── EditorSection.svelte # MODIFY: section note input
```

Tests: `src/lib/wizard/machine.test.ts`, `expand.test.ts`; extend `src/lib/model/ops.test.ts`, `src/lib/storage/local.test.ts`, `src/lib/state/app.svelte.test.ts`, `src/lib/i18n/strings.test.ts`; new `src/lib/components/review.test.ts`, `src/lib/components/wizard.test.ts`.

---

## Batch 1 — Model groundwork (TDD)

**Batch acceptance criteria:** `Section.note` exists and survives all ops; `duplicateRow`/`repeatRows` clone whole row objects (future row fields survive); `splitSection` and `mergeSectionWithNext` pass their tests; all existing tests still green; no Svelte/DOM imports in `model/`.

### Task 1.1: `Section.note` + full-row cloning + split/merge ops

**Files:**

- Modify: `src/lib/model/types.ts`
- Modify: `src/lib/model/ops.ts`
- Test: `src/lib/model/ops.test.ts` (extend)

**Interfaces:**

- Produces (consumed by wizard expand, review component, editor, tracker):

```ts
// types.ts — Section becomes:
export interface Section {
  id: string;
  name: string;
  /** Optional free-text note shown under the section header. Additive in v2;
   * deliberately NOT a SCHEMA_VERSION bump — old data lacks it, old code
   * ignores and preserves it (ops use structuredClone). */
  note?: string;
  rows: Row[];
}

// ops.ts — new exports:
/** Moves rows ri.. of section si into a new section named newName inserted
 * after si. Returns null when ri < 1 or ri >= rows.length (nothing to split). */
export function splitSection(p: Pattern, si: number, ri: number, newName: string): Pattern | null;
/** Appends section si+1's rows (ids preserved) to section si, joins both
 * notes with '\n' (skipping empties), removes si+1. Null when si+1 missing. */
export function mergeSectionWithNext(p: Pattern, si: number): Pattern | null;
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/model/ops.test.ts` (the existing `fixture()` builds Cuff = rows A,B,C and Leg = row D):

```ts
import { splitSection, mergeSectionWithNext } from './ops';

describe('splitSection', () => {
  it('moves rows ri.. into a new section inserted after si, ids preserved', () => {
    const p = fixture();
    const ids = p.sections[0].rows.map((r) => r.id);
    const q = splitSection(p, 0, 1, 'Part 2')!;
    expect(q.sections.map((s) => s.name)).toEqual(['Cuff', 'Part 2', 'Leg', '']);
    expect(texts(q, 0)).toEqual(['A']);
    expect(texts(q, 1)).toEqual(['B', 'C']);
    expect(q.sections[1].rows.map((r) => r.id)).toEqual([ids[1], ids[2]]);
    expect(q.sections[1].id).not.toBe(p.sections[0].id);
  });
  it('rejects splits that would leave an empty half', () => {
    const p = fixture();
    expect(splitSection(p, 0, 0, 'X')).toBeNull(); // nothing left in Cuff
    expect(splitSection(p, 0, 3, 'X')).toBeNull(); // nothing to move
  });
  it('does not mutate its input', () => {
    const p = fixture();
    const before = JSON.stringify(p);
    splitSection(p, 0, 1, 'X');
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('mergeSectionWithNext', () => {
  it('absorbs the next section, preserving row ids and joining notes', () => {
    const p = fixture();
    p.sections[0].note = 'note a';
    p.sections[1].note = 'note b';
    const q = mergeSectionWithNext(p, 0)!;
    expect(q.sections.map((s) => s.name)).toEqual(['Cuff', '']);
    expect(texts(q, 0)).toEqual(['A', 'B', 'C', 'D']);
    expect(q.sections[0].note).toBe('note a\nnote b');
    expect(q.sections[0].rows[3].id).toBe(p.sections[1].rows[0].id);
  });
  it('drops empty notes instead of joining blanks', () => {
    const q = mergeSectionWithNext(fixture(), 0)!; // neither section has a note
    expect(q.sections[0].note).toBeUndefined();
  });
  it('returns null when there is no next section', () => {
    expect(mergeSectionWithNext(fixture(), 2)).toBeNull();
  });
});

describe('row cloning keeps future fields', () => {
  it('duplicateRow and repeatRows copy the whole row object with a fresh id', () => {
    const p = fixture();
    (p.sections[0].rows[0] as Row & { future?: number }).future = 7;
    const d = duplicateRow(p, 0, 0, 1);
    expect((d.sections[0].rows[1] as Row & { future?: number }).future).toBe(7);
    const r = repeatRows(p, 0, 1, 1, 1)!;
    expect((r.sections[0].rows[1] as Row & { future?: number }).future).toBe(7);
  });
});
```

Note: `fixture()` returns a fresh clone each call, so mutating `p.sections[0].note` inside a test is safe.

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL (`splitSection` not exported; future-field test fails because `freshRow` copies only text).

- [ ] **Step 3: Implement** in `src/lib/model/ops.ts`:

Add `note?: string` to `Section` in `types.ts` exactly as in the Interfaces block. Then:

```ts
// Replace the freshRow-based copying in duplicateRow and repeatRows with:
const cloneRow = (r: Row): Row => ({ ...structuredClone(r), id: uid() });

// duplicateRow: copies become cloneRow(rows[ri]) instead of freshRow(rows[ri].text)
// repeatRows:   copies.push(cloneRow(r)) instead of copies.push(freshRow(r.text))
// freshRow stays for addRow (new empty row).

export function splitSection(p: Pattern, si: number, ri: number, newName: string): Pattern | null {
  const rows = p.sections[si].rows;
  if (ri < 1 || ri >= rows.length) return null;
  const q = clone(p);
  const moved = q.sections[si].rows.splice(ri);
  q.sections.splice(si + 1, 0, { id: uid(), name: newName, rows: moved });
  return q;
}

export function mergeSectionWithNext(p: Pattern, si: number): Pattern | null {
  if (si < 0 || si + 1 >= p.sections.length) return null;
  const q = clone(p);
  const a = q.sections[si];
  const b = q.sections[si + 1];
  a.rows.push(...b.rows);
  const note = [a.note, b.note].filter(Boolean).join('\n');
  if (note) a.note = note;
  q.sections.splice(si + 1, 1);
  return q;
}
```

- [ ] **Step 4: Run to verify pass** — `pnpm test:run` → all PASS (including every pre-existing ops test).

- [ ] **Step 5: Commit**

```bash
git add src/lib/model && git commit -m "feat(model): section notes, whole-row cloning, split/merge section ops"
```

---

## Batch 2 — Wizard core: types, state machine, expansion (TDD)

**Batch acceptance criteria:** the machine walks basics → per-section sub-steps → review with validation gates; `back()` is lossless and exits cleanly from the entry screen; expansion produces plain `Pattern`s with fresh ids; `src/lib/wizard/` has no Svelte/DOM imports.

### Task 2.1: Wizard types + draft guard

**Files:**

- Create: `src/lib/wizard/types.ts`
- Test: covered by `machine.test.ts` in Task 2.2 (the guard gets direct tests in Task 3.1's storage tests)

**Interfaces:**

- Produces (consumed by machine, expand, storage adapter, WizardView):

```ts
// src/lib/wizard/types.ts — copy exactly
import type { Pattern } from '../model/types';

export type SectionShape = 'unique' | 'repeat' | 'setupRepeat' | 'until';
export type WizardScreen = 'entry' | 'paste' | 'basics' | 'section' | 'review';
export type SectionSubStep = 'name' | 'shape' | 'rows' | 'note' | 'another';

/** Raw wizard inputs for one section — what the user typed, NOT expanded rows.
 * Kept raw so back-navigation re-opens exactly what was entered. */
export interface SectionInput {
  name: string;
  shape: SectionShape;
  /** 'setupRepeat' only: rows knit once before the repeated block. */
  setupRows: string[];
  /** unique: all rows · repeat/setupRepeat: the repeated block ·
   * until: a single entry, the full row text incl. the stop condition. */
  rows: string[];
  /** repeat/setupRepeat: total times the block is knit (1 = once). */
  repeatCount: number;
  /** '' = no note. */
  note: string;
}

export interface WizardBasics {
  name: string;
  size: string;
  notes: string;
}

/** The whole wizard session. Fully JSON-serializable — this IS the draft. */
export interface WizardState {
  screen: WizardScreen;
  source: 'guided' | 'paste';
  /** Section being edited when screen === 'section'. */
  si: number;
  sub: SectionSubStep;
  basics: WizardBasics;
  /** sections[si] is in progress; earlier entries are complete. */
  sections: SectionInput[];
  pasteText: string;
  /** Pattern under review; built on entering review, null before. */
  review: Pattern | null;
}

export function emptySection(): SectionInput {
  return { name: '', shape: 'unique', setupRows: [], rows: [], repeatCount: 2, note: '' };
}

export function initialWizard(): WizardState {
  return {
    screen: 'entry',
    source: 'guided',
    si: 0,
    sub: 'name',
    basics: { name: '', size: '', notes: '' },
    sections: [],
    pasteText: '',
    review: null,
  };
}

const SCREENS: readonly string[] = ['entry', 'paste', 'basics', 'section', 'review'];
const SUBS: readonly string[] = ['name', 'shape', 'rows', 'note', 'another'];
const SHAPES: readonly string[] = ['unique', 'repeat', 'setupRepeat', 'until'];

function isStringArray(x: unknown): x is string[] {
  return Array.isArray(x) && x.every((v) => typeof v === 'string');
}

function isSectionInput(x: unknown): x is SectionInput {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  return (
    typeof s.name === 'string' &&
    SHAPES.includes(s.shape as string) &&
    isStringArray(s.setupRows) &&
    isStringArray(s.rows) &&
    typeof s.repeatCount === 'number' &&
    typeof s.note === 'string'
  );
}

function isPatternish(x: unknown): boolean {
  if (typeof x !== 'object' || x === null) return false;
  const p = x as Record<string, unknown>;
  return typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.sections);
}

/** Structural check for drafts loaded from storage — never trust stored data. */
export function isWizardState(x: unknown): x is WizardState {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  const b = s.basics as Record<string, unknown> | null | undefined;
  return (
    SCREENS.includes(s.screen as string) &&
    (s.source === 'guided' || s.source === 'paste') &&
    typeof s.si === 'number' &&
    SUBS.includes(s.sub as string) &&
    typeof b === 'object' &&
    b !== null &&
    typeof b.name === 'string' &&
    typeof b.size === 'string' &&
    typeof b.notes === 'string' &&
    Array.isArray(s.sections) &&
    (s.sections as unknown[]).every(isSectionInput) &&
    typeof s.pasteText === 'string' &&
    (s.review === null || isPatternish(s.review))
  );
}
```

- [ ] **Step 1: Create the file** exactly as above. (Its tests arrive with the machine in Task 2.2 and storage in Task 3.1 — commit together with Task 2.2.)

### Task 2.2: Expansion + state machine

**Files:**

- Create: `src/lib/wizard/expand.ts`, `src/lib/wizard/machine.ts`
- Test: `src/lib/wizard/expand.test.ts`, `src/lib/wizard/machine.test.ts`

**Interfaces:**

- Consumes: `SectionInput`, `WizardState`, `emptySection` from `wizard/types.ts`; `uid` from `model/ids.ts`.
- Produces (consumed by WizardView):

```ts
// expand.ts
export function expandSection(input: SectionInput): Section; // fresh ids; trims + drops blank lines; omits empty note
export function buildPattern(basics: WizardBasics, sections: SectionInput[]): Pattern;

// machine.ts
export function canAdvance(s: WizardState): boolean; // is the current screen valid to leave forward?
export function next(s: WizardState): WizardState; // forward transition; returns s unchanged when !canAdvance; from 'another' builds review
export function addAnother(s: WizardState): WizardState; // from 'another': append emptySection(), si+1, sub 'name'
export function back(s: WizardState): WizardState | null; // reverse transition; null = leave the wizard (from entry)
```

- [ ] **Step 1: Write the failing expansion tests** — `src/lib/wizard/expand.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { expandSection, buildPattern } from './expand';
import { emptySection } from './types';
import type { SectionInput } from './types';

const input = (over: Partial<SectionInput>): SectionInput => ({ ...emptySection(), ...over });

describe('expandSection', () => {
  it('unique: one row per entry, trimmed, blanks dropped', () => {
    const s = expandSection(input({ name: ' Cuff ', rows: ['Cast on 64', '  ', 'K2, p2 '] }));
    expect(s.name).toBe('Cuff');
    expect(s.rows.map((r) => r.text)).toEqual(['Cast on 64', 'K2, p2']);
    expect(s.note).toBeUndefined();
  });
  it('repeat: block expanded repeatCount times total, every id fresh', () => {
    const s = expandSection(
      input({ name: 'Leg', shape: 'repeat', rows: ['A', 'B'], repeatCount: 3 }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['A', 'B', 'A', 'B', 'A', 'B']);
    expect(new Set(s.rows.map((r) => r.id)).size).toBe(6);
  });
  it('setupRepeat: setup rows once, then the repeated block', () => {
    const s = expandSection(
      input({
        name: 'Heel',
        shape: 'setupRepeat',
        setupRows: ['S1'],
        rows: ['A', 'B'],
        repeatCount: 2,
      }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['S1', 'A', 'B', 'A', 'B']);
  });
  it('until: a single ordinary row (open-ended repeats are just text)', () => {
    const s = expandSection(
      input({ name: 'Foot', shape: 'until', rows: ['Knit until piece measures 15 cm'] }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['Knit until piece measures 15 cm']);
  });
  it('keeps a trimmed note, omits an empty one', () => {
    expect(expandSection(input({ name: 'X', rows: ['a'], note: ' switch to 3mm ' })).note).toBe(
      'switch to 3mm',
    );
    expect('note' in expandSection(input({ name: 'X', rows: ['a'], note: '  ' }))).toBe(false);
  });
});

describe('buildPattern', () => {
  it('assembles a plain Pattern with trimmed basics and fresh ids per call', () => {
    const basics = { name: ' Socks ', size: 'EU 40', notes: '' };
    const secs = [input({ name: 'Cuff', rows: ['a'] })];
    const p = buildPattern(basics, secs);
    expect(p.name).toBe('Socks');
    expect(p.size).toBe('EU 40');
    expect(p.sections).toHaveLength(1);
    expect(p.id).not.toBe(buildPattern(basics, secs).id);
    expect(p.sections[0].rows[0].id).not.toBe(buildPattern(basics, secs).sections[0].rows[0].id);
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test:run` → FAIL (module missing).

- [ ] **Step 3: Implement** `src/lib/wizard/expand.ts`:

```ts
import { uid } from '../model/ids';
import type { Pattern, Row, Section } from '../model/types';
import type { SectionInput, WizardBasics } from './types';

const rowsFrom = (texts: string[]): Row[] =>
  texts
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => ({ id: uid(), text }));

export function expandSection(input: SectionInput): Section {
  const section: Section = { id: uid(), name: input.name.trim(), rows: [] };
  const note = input.note.trim();
  if (note) section.note = note;
  switch (input.shape) {
    case 'unique':
    case 'until':
      section.rows = rowsFrom(input.rows);
      break;
    case 'repeat':
      for (let i = 0; i < input.repeatCount; i++) section.rows.push(...rowsFrom(input.rows));
      break;
    case 'setupRepeat':
      section.rows = rowsFrom(input.setupRows);
      for (let i = 0; i < input.repeatCount; i++) section.rows.push(...rowsFrom(input.rows));
      break;
  }
  return section;
}

export function buildPattern(basics: WizardBasics, sections: SectionInput[]): Pattern {
  return {
    id: uid(),
    name: basics.name.trim(),
    size: basics.size.trim(),
    notes: basics.notes.trim(),
    sections: sections.map(expandSection),
  };
}
```

- [ ] **Step 4: Run to verify pass** — expand tests PASS.

- [ ] **Step 5: Write the failing machine tests** — `src/lib/wizard/machine.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { addAnother, back, canAdvance, next } from './machine';
import { emptySection, initialWizard } from './types';
import type { WizardState } from './types';

/** A guided-mode state sitting at pattern basics with a name filled in. */
const atBasics = (): WizardState => ({
  ...initialWizard(),
  screen: 'basics',
  source: 'guided',
  basics: { name: 'Socks', size: '', notes: '' },
});

/** Advance helper: fill the current section's fields then step forward. */
function filledSection(): WizardState {
  let s = next(atBasics()); // → section 0 · name
  s.sections[0].name = 'Cuff';
  s = next(s); // → shape
  s = next(s); // → rows (shape 'unique' default)
  s.sections[0].rows = ['Cast on 64', 'K2 p2'];
  s = next(s); // → note
  s = next(s); // → another
  return s;
}

describe('next / canAdvance', () => {
  it('blocks basics without a pattern name', () => {
    const s = { ...atBasics(), basics: { name: '  ', size: '', notes: '' } };
    expect(canAdvance(s)).toBe(false);
    expect(next(s)).toBe(s);
  });
  it('enters section 0 · name from basics, creating the first SectionInput', () => {
    const s = next(atBasics());
    expect(s.screen).toBe('section');
    expect(s.si).toBe(0);
    expect(s.sub).toBe('name');
    expect(s.sections).toHaveLength(1);
  });
  it('blocks a section without a name, and rows screens without content', () => {
    let s = next(atBasics());
    expect(canAdvance(s)).toBe(false); // no section name
    s.sections[0].name = 'Cuff';
    s = next(next(s)); // name → shape → rows
    expect(s.sub).toBe('rows');
    expect(canAdvance(s)).toBe(false); // no rows yet
    s.sections[0].rows = ['a'];
    expect(canAdvance(s)).toBe(true);
  });
  it('validates each shape on the rows screen', () => {
    let s = next(atBasics());
    s.sections[0].name = 'X';
    s = next(next(s)); // at rows
    s.sections[0].shape = 'repeat';
    s.sections[0].rows = ['a'];
    s.sections[0].repeatCount = 0;
    expect(canAdvance(s)).toBe(false);
    s.sections[0].repeatCount = 4;
    expect(canAdvance(s)).toBe(true);
    s.sections[0].shape = 'setupRepeat';
    expect(canAdvance(s)).toBe(false); // no setup rows
    s.sections[0].setupRows = ['s'];
    expect(canAdvance(s)).toBe(true);
    s.sections[0].shape = 'until';
    s.sections[0].rows = ['  '];
    expect(canAdvance(s)).toBe(false);
  });
  it('walks name → shape → rows → note → another', () => {
    const s = filledSection();
    expect(s.sub).toBe('another');
  });
  it('finishing from another builds the review pattern and drops empty trailing sections', () => {
    let s = addAnother(filledSection()); // start section 2, leave it untouched
    s = back(s)!; // back to section 1 · another (empty section 2 still in the array)
    const r = next(s);
    expect(r.screen).toBe('review');
    expect(r.review!.name).toBe('Socks');
    expect(r.review!.sections.map((x) => x.name)).toEqual(['Cuff']);
    expect(r.review!.sections[0].rows).toHaveLength(2);
  });
});

describe('addAnother', () => {
  it('appends a fresh section and moves to its name step', () => {
    const s = addAnother(filledSection());
    expect(s.si).toBe(1);
    expect(s.sub).toBe('name');
    expect(s.sections).toHaveLength(2);
    expect(s.sections[1]).toEqual(emptySection());
  });
});

describe('back', () => {
  it('exits with null only from the entry screen', () => {
    expect(back(initialWizard())).toBeNull();
    expect(back(atBasics())!.screen).toBe('entry');
    expect(back({ ...initialWizard(), screen: 'paste' })!.screen).toBe('entry');
  });
  it('walks section sub-steps backwards preserving data, crossing into the previous section', () => {
    const s = filledSection(); // section 0 · another
    const s2 = addAnother(s); // section 1 · name
    const b = back(s2)!;
    expect(b.si).toBe(0);
    expect(b.sub).toBe('another');
    expect(b.sections[0].rows).toEqual(['Cast on 64', 'K2 p2']); // raw input intact
    expect(back(next(atBasics()))!.screen).toBe('basics'); // section 0 · name → basics
  });
  it('review goes back to the last another (guided) or paste (paste), clearing review', () => {
    const g = next(filledSection());
    const gb = back(g)!;
    expect(gb.screen).toBe('section');
    expect(gb.sub).toBe('another');
    expect(gb.review).toBeNull();
    const p: WizardState = { ...initialWizard(), screen: 'review', source: 'paste', review: null };
    expect(back(p)!.screen).toBe('paste');
  });
});
```

- [ ] **Step 6: Run to verify failure**, then **Step 7: Implement** `src/lib/wizard/machine.ts`:

```ts
import { buildPattern } from './expand';
import { emptySection } from './types';
import type { SectionInput, WizardState } from './types';

const SUB_ORDER = ['name', 'shape', 'rows', 'note', 'another'] as const;

const hasContent = (xs: string[]) => xs.some((x) => x.trim() !== '');

const sectionIsEmpty = (s: SectionInput) =>
  s.name.trim() === '' && !hasContent(s.rows) && !hasContent(s.setupRows);

export function canAdvance(s: WizardState): boolean {
  if (s.screen === 'basics') return s.basics.name.trim() !== '';
  if (s.screen !== 'section') return false; // entry/paste/review are not next()-driven
  const sec = s.sections[s.si];
  if (!sec) return false;
  switch (s.sub) {
    case 'name':
      return sec.name.trim() !== '';
    case 'shape':
    case 'note':
    case 'another':
      return true;
    case 'rows':
      switch (sec.shape) {
        case 'unique':
        case 'until':
          return hasContent(sec.rows);
        case 'repeat':
          return hasContent(sec.rows) && sec.repeatCount >= 1;
        case 'setupRepeat':
          return hasContent(sec.setupRows) && hasContent(sec.rows) && sec.repeatCount >= 1;
      }
  }
}

export function next(s: WizardState): WizardState {
  if (!canAdvance(s)) return s;
  if (s.screen === 'basics') {
    const sections = s.sections.length ? s.sections : [emptySection()];
    return { ...s, screen: 'section', si: 0, sub: 'name', sections };
  }
  if (s.sub === 'another') {
    const sections = s.sections.filter((sec) => !sectionIsEmpty(sec));
    return {
      ...s,
      sections,
      si: sections.length - 1,
      screen: 'review',
      review: buildPattern(s.basics, sections),
    };
  }
  return { ...s, sub: SUB_ORDER[SUB_ORDER.indexOf(s.sub) + 1] };
}

export function addAnother(s: WizardState): WizardState {
  if (s.screen !== 'section' || s.sub !== 'another') return s;
  return { ...s, sections: [...s.sections, emptySection()], si: s.si + 1, sub: 'name' };
}

export function back(s: WizardState): WizardState | null {
  switch (s.screen) {
    case 'entry':
      return null;
    case 'basics':
    case 'paste':
      return { ...s, screen: 'entry' };
    case 'section': {
      const i = SUB_ORDER.indexOf(s.sub);
      if (i > 0) return { ...s, sub: SUB_ORDER[i - 1] };
      if (s.si > 0) return { ...s, si: s.si - 1, sub: 'another' };
      return { ...s, screen: 'basics' };
    }
    case 'review':
      if (s.source === 'paste') return { ...s, screen: 'paste', review: null };
      return { ...s, screen: 'section', si: s.sections.length - 1, sub: 'another', review: null };
  }
}
```

Note for the test helper `filledSection()`: `next()` returns new state objects but reuses the `sections` array reference when only `sub` changes — mutating `s.sections[0]` in tests mirrors how the Svelte component mutates `$state` in place. This is deliberate; the machine itself never mutates.

- [ ] **Step 8: Run to verify pass** — `pnpm test:run` → all PASS.

- [ ] **Step 9: Commit**

```bash
git add src/lib/wizard && git commit -m "feat(wizard): pure state machine, section expansion, draft types"
```

---

## Batch 3 — Draft persistence + AppState (TDD)

**Batch acceptance criteria:** drafts round-trip through the storage adapter with the same corrupt-data-backup discipline as v1 stores; malformed-but-parseable drafts are discarded (not crash fuel); `AppState` gains `view: 'wizard'`, `addPattern`, and draft passthrough; all tests green.

### Task 3.1: StorageAdapter draft methods + LocalStorageAdapter

**Files:**

- Modify: `src/lib/storage/adapter.ts`, `src/lib/storage/local.ts`
- Test: `src/lib/storage/local.test.ts` (extend)

**Interfaces:**

- Consumes: `WizardState`, `isWizardState` from `wizard/types.ts`.
- Produces (consumed by AppState; implemented later by the v-next `ApiStorageAdapter`):

```ts
// adapter.ts — StorageAdapter gains:
export interface StorageAdapter {
  load(): Promise<AppData>;
  saveLibrary(lib: Library): Promise<void>;
  saveProgress(p: ProgressMap): Promise<void>;
  savePrefs(p: Prefs): Promise<void>;
  /** Single wizard draft slot. null when absent or unusable. */
  loadWizardDraft(): Promise<WizardState | null>;
  saveWizardDraft(draft: WizardState): Promise<void>;
  clearWizardDraft(): Promise<void>;
}
```

Storage detail (`local.ts`): add `wizardDraft` to the `MIGRATIONS` registry and `KEYS` (`garnprjon.wizardDraft`), reusing the existing envelope/`read`/`write`/`backup` machinery so corrupt JSON or future-version envelopes are backed up exactly like v1 stores. One deliberate difference: an envelope that parses and migrates fine but fails `isWizardState` is **removed and treated as absent** (a draft is regenerable scratch state — unlike a knitter's library, silently dropping it is acceptable; document this in a comment).

- [ ] **Step 1: Write the failing tests** — append to `src/lib/storage/local.test.ts`:

```ts
import { initialWizard } from '../wizard/types';

describe('wizard draft', () => {
  it('round-trips a draft and clears it', async () => {
    const a = new LocalStorageAdapter();
    const draft = {
      ...initialWizard(),
      screen: 'basics' as const,
      basics: { name: 'Half Sock', size: '', notes: '' },
    };
    await a.saveWizardDraft(draft);
    expect(await new LocalStorageAdapter().loadWizardDraft()).toEqual(draft);
    await a.clearWizardDraft();
    expect(await a.loadWizardDraft()).toBeNull();
  });
  it('returns null when nothing is stored', async () => {
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
  });
  it('backs up corrupt draft JSON, then returns null', async () => {
    localStorage.setItem('garnprjon.wizardDraft', '{nope');
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
    expect(
      Object.keys(localStorage).some((k) => k.startsWith('garnprjon.wizardDraft.corrupt.')),
    ).toBe(true);
  });
  it('discards a well-formed envelope whose payload is not a WizardState', async () => {
    localStorage.setItem('garnprjon.wizardDraft', JSON.stringify({ v: 1, data: { hello: 1 } }));
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify failure. Step 3: Implement** — in `local.ts`, extend the registries:

```ts
export const MIGRATIONS: Record<'library' | 'progress' | 'prefs' | 'wizardDraft', Migration[]> = {
  library: [],
  progress: [],
  prefs: [],
  wizardDraft: [],
};
// KEYS gains: wizardDraft: 'garnprjon.wizardDraft'
```

and add to `LocalStorageAdapter`:

```ts
import { isWizardState, type WizardState } from '../wizard/types';

async loadWizardDraft(): Promise<WizardState | null> {
  const r = read('wizardDraft');
  if (r.kind !== 'ok') return null;
  if (!isWizardState(r.data)) {
    // A draft is regenerable scratch state — unlike a library, silently
    // dropping an unusable one is fine (no .corrupt backup).
    localStorage.removeItem(KEYS.wizardDraft);
    return null;
  }
  return r.data;
}
async saveWizardDraft(draft: WizardState): Promise<void> {
  write('wizardDraft', draft);
}
async clearWizardDraft(): Promise<void> {
  localStorage.removeItem(KEYS.wizardDraft);
}
```

In `adapter.ts`, add the three method signatures to `StorageAdapter` (with the doc comment from the Interfaces block) and `import type { WizardState } from '../wizard/types';`.

- [ ] **Step 4: Run to verify pass. Step 5: Commit**

```bash
git add src/lib/storage src/lib/wizard && git commit -m "feat(storage): single-slot wizard draft behind the storage adapter"
```

### Task 3.2: AppState — wizard view, addPattern, draft passthrough

**Files:**

- Modify: `src/lib/state/app.svelte.ts`
- Test: `src/lib/state/app.svelte.test.ts` (extend)

**Interfaces:**

- Produces (consumed by WizardView, Sidebar, App):

```ts
export type View = 'track' | 'edit' | 'wizard';

export class AppState {
  // …existing members unchanged…
  /** Appends p to the library, makes it active, jumps to the tracker. Undoable. */
  addPattern(p: Pattern): void;
  loadWizardDraft(): Promise<WizardState | null>; // passthrough to storage
  saveWizardDraft(draft: WizardState): void; // fire-and-forget
  clearWizardDraft(): void; // fire-and-forget
}
```

- [ ] **Step 1: Write the failing tests** — append to `src/lib/state/app.svelte.test.ts` (same boot pattern as existing tests: `localStorage.clear()`, `new AppState(new LocalStorageAdapter())`, `await app.init()`):

```ts
import { createPattern } from '../model/ops';
import { initialWizard } from '../wizard/types';

it('addPattern appends, activates, persists, and shows the tracker', async () => {
  const app = await boot(); // reuse the file's existing boot helper
  app.view = 'wizard';
  const p = createPattern('Wizard Socks', 'Cuff');
  app.addPattern(p);
  expect(app.activePattern?.id).toBe(p.id);
  expect(app.view).toBe('track');
  expect(app.canUndo).toBe(true);
  const reloaded = await new LocalStorageAdapter().load();
  expect(reloaded.library.patterns.map((x) => x.name)).toContain('Wizard Socks');
});

it('wizard draft passthrough reaches storage', async () => {
  const app = await boot();
  app.saveWizardDraft({ ...initialWizard(), screen: 'basics' });
  expect((await app.loadWizardDraft())?.screen).toBe('basics');
  app.clearWizardDraft();
  expect(await app.loadWizardDraft()).toBeNull();
});
```

(If the existing test file has no shared `boot()` helper, follow whatever construction pattern its tests use.)

- [ ] **Step 2: Run to verify failure. Step 3: Implement** in `app.svelte.ts`:

```ts
export type View = 'track' | 'edit' | 'wizard';

// methods:
addPattern(p: Pattern): void {
  this.mutate((lib) => {
    lib.patterns.push(p);
    lib.activePatternId = p.id;
  });
  this.view = 'track';
  this.expanded = {};
}
loadWizardDraft(): Promise<WizardState | null> {
  return this.#storage.loadWizardDraft();
}
saveWizardDraft(draft: WizardState): void {
  void this.#storage.saveWizardDraft(draft);
}
clearWizardDraft(): void {
  void this.#storage.clearWizardDraft();
}
```

(Import `WizardState` as a type from `../wizard/types`.)

- [ ] **Step 4: Run to verify pass. Step 5: Commit**

```bash
git add src/lib/state && git commit -m "feat(state): wizard view, addPattern, draft passthrough"
```

---

## Batch 4 — i18n strings + section notes surfaced in tracker/editor

**Batch acceptance criteria:** all three languages share an identical key set including every new key below; a section note renders in the tracking view and is editable in the editor; existing i18n tests still pass.

### Task 4.1: New i18n keys

**Files:**

- Modify: `src/lib/i18n/strings.ts`
- Test: `src/lib/i18n/strings.test.ts` (extend)

Add these keys to **all three** tables (en/is/pl). The existing key-set-equality test enforces completeness — add a spot-check test first:

```ts
it('includes v2 wizard keys', () => {
  expect(I18N.en.savePattern).toBe('Save pattern');
  expect(I18N.is.stepReview).toBe('Yfirferð');
  expect(I18N.pl.entryPaste).toBe('Wklej cały wzór');
});
```

| key                   | en                                                           | is                                                             | pl                                                   |
| --------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------- |
| `newPatternTitle`     | `New pattern`                                                | `Ný uppskrift`                                                 | `Nowy wzór`                                          |
| `entryHow`            | `How do you want to add it?`                                 | `Hvernig viltu bæta henni við?`                                | `Jak chcesz go dodać?`                               |
| `entryGuided`         | `Walk me through it`                                         | `Leiddu mig í gegnum það`                                      | `Przeprowadź mnie przez to`                          |
| `entryGuidedSub`      | `Enter the pattern section by section`                       | `Sláðu inn uppskriftina kafla fyrir kafla`                     | `Wprowadź wzór sekcja po sekcji`                     |
| `entryPaste`          | `Paste the whole pattern`                                    | `Líma alla uppskriftina`                                       | `Wklej cały wzór`                                    |
| `entryPasteSub`       | `Paste text from another app and review it`                  | `Límdu texta úr öðru forriti og yfirfarðu`                     | `Wklej tekst z innej aplikacji i przejrzyj`          |
| `resumeTitle`         | `Unfinished pattern`                                         | `Ókláruð uppskrift`                                            | `Niedokończony wzór`                                 |
| `resumeBody`          | `You have an unfinished pattern: “{name}”.`                  | `Þú átt ókláraða uppskrift: „{name}“.`                         | `Masz niedokończony wzór: „{name}”.`                 |
| `resumeContinue`      | `Continue where I left off`                                  | `Halda áfram þar sem frá var horfið`                           | `Kontynuuj od miejsca przerwania`                    |
| `resumeDiscard`       | `Discard and start fresh`                                    | `Henda og byrja upp á nýtt`                                    | `Odrzuć i zacznij od nowa`                           |
| `stepBasics`          | `Pattern basics`                                             | `Grunnupplýsingar`                                             | `Podstawy wzoru`                                     |
| `stepSection`         | `Section {n}`                                                | `Kafli {n}`                                                    | `Sekcja {n}`                                         |
| `stepReview`          | `Review`                                                     | `Yfirferð`                                                     | `Przegląd`                                           |
| `continueBtn`         | `Continue`                                                   | `Áfram`                                                        | `Dalej`                                              |
| `backBtn`             | `Back`                                                       | `Til baka`                                                     | `Wstecz`                                             |
| `askSectionName`      | `What is this section called?`                               | `Hvað heitir þessi kafli?`                                     | `Jak nazywa się ta sekcja?`                          |
| `askShape`            | `How are the rows written?`                                  | `Hvernig eru umferðirnar skrifaðar?`                           | `Jak zapisane są rzędy?`                             |
| `shapeUnique`         | `Unique rows`                                                | `Ólíkar umferðir`                                              | `Różne rzędy`                                        |
| `shapeUniqueSub`      | `Type each row one by one`                                   | `Sláðu inn hverja umferð fyrir sig`                            | `Wpisz każdy rząd po kolei`                          |
| `shapeRepeat`         | `Repeated rows`                                              | `Endurteknar umferðir`                                         | `Powtarzane rzędy`                                   |
| `shapeRepeatSub`      | `Type the rows once, knit them N times`                      | `Sláðu umferðirnar inn einu sinni, prjónaðu N sinnum`          | `Wpisz rzędy raz, przerabiaj N razy`                 |
| `shapeSetupRepeat`    | `Setup rows + repeat`                                        | `Uppsetning + endurtekning`                                    | `Rzędy początkowe + powtórzenie`                     |
| `shapeSetupRepeatSub` | `A few setup rows, then a repeated block`                    | `Nokkrar uppsetningarumferðir, svo endurtekinn hluti`          | `Kilka rzędów początkowych, potem powtarzany blok`   |
| `shapeUntil`          | `Repeat until a condition`                                   | `Endurtaka þar til skilyrði næst`                              | `Powtarzaj do spełnienia warunku`                    |
| `shapeUntilSub`       | `One row knit until e.g. a length is reached`                | `Ein umferð prjónuð þar til t.d. lengd er náð`                 | `Jeden rząd np. do osiągnięcia długości`             |
| `typeRows`            | `Type the rows`                                              | `Sláðu inn umferðirnar`                                        | `Wpisz rzędy`                                        |
| `typeSetupRows`       | `Setup rows (knit once)`                                     | `Uppsetningarumferðir (prjónaðar einu sinni)`                  | `Rzędy początkowe (raz)`                             |
| `typeRepeatRows`      | `Rows to repeat`                                             | `Umferðir til að endurtaka`                                    | `Rzędy do powtórzenia`                               |
| `repeatTimesTotal`    | `Knit these rows how many times in total?`                   | `Hversu oft á að prjóna þessar umferðir alls?`                 | `Ile razy łącznie przerobić te rzędy?`               |
| `untilPrompt`         | `Describe the row and when to stop`                          | `Lýstu umferðinni og hvenær á að hætta`                        | `Opisz rząd i kiedy skończyć`                        |
| `untilPlaceholder`    | `Knit every row until piece measures 15 cm`                  | `Prjónaðu allar umferðir þar til stykkið mælist 15 cm`         | `Przerabiaj każdy rząd, aż praca będzie mieć 15 cm`  |
| `askNote`             | `Any note for this section? (optional)`                      | `Athugasemd við þennan kafla? (valfrjálst)`                    | `Notatka do tej sekcji? (opcjonalnie)`               |
| `phSectionNote`       | `Section note`                                               | `Athugasemd kafla`                                             | `Notatka sekcji`                                     |
| `sectionAddedSummary` | `“{name}” added · {n} rows`                                  | `„{name}“ bætt við · {n} umferðir`                             | `Dodano „{name}” · {n} rzędów`                       |
| `addAnotherSection`   | `＋ Add another section`                                     | `＋ Bæta við öðrum kafla`                                      | `＋ Dodaj kolejną sekcję`                            |
| `finishReview`        | `Finish – review pattern`                                    | `Ljúka – yfirfara uppskrift`                                   | `Zakończ – przejrzyj wzór`                           |
| `reviewHint`          | `This is how the tracker will show it. Tap a row to fix it.` | `Svona mun teljarinn sýna hana. Ýttu á umferð til að lagfæra.` | `Tak pokaże to licznik. Stuknij rząd, aby poprawić.` |
| `savePattern`         | `Save pattern`                                               | `Vista uppskrift`                                              | `Zapisz wzór`                                        |
| `patternCreated`      | `Pattern created`                                            | `Uppskrift búin til`                                           | `Wzór utworzony`                                     |
| `editRowText`         | `Edit row`                                                   | `Breyta umferð`                                                | `Edytuj rząd`                                        |
| `splitHere`           | `Split section here`                                         | `Skipta kafla hér`                                             | `Podziel sekcję tutaj`                               |
| `mergeNext`           | `Merge with next section`                                    | `Sameina næsta kafla`                                          | `Scal z następną sekcją`                             |
| `editNote`            | `Edit note`                                                  | `Breyta athugasemd`                                            | `Edytuj notatkę`                                     |
| `newSectionName`      | `Name for the new section`                                   | `Heiti nýja kaflans`                                           | `Nazwa nowej sekcji`                                 |

- [ ] **Step 1: Add the spot-check test, verify failure. Step 2: Add all keys to all three tables. Step 3: `pnpm test:run` → PASS (key-set equality + spot checks). Step 4: Commit** `feat(i18n): v2 wizard and review strings`.

### Task 4.2: Section note in tracker + editor

**Files:**

- Modify: `src/lib/components/SectionCard.svelte`, `src/lib/components/EditorSection.svelte`
- Test: extend `src/App.test.ts`

**Behavior:**

- `SectionCard.svelte`: inside `.cardhead`, directly under `.headrow` (before `.bartrack`), render `{#if section.note}<div class="secnote">{section.note}</div>{/if}`. Style: `font-size: 13.5px; color: var(--mut); font-style: italic; margin-top: 6px; white-space: pre-line; text-align: left;`.
- `EditorSection.svelte`: under the `.sechead` row, add a full-width input bound to `section.note ?? ''`, placeholder `t.phSectionNote`, styled like the section-name input but 14px regular weight. `oninput` mutates like `onName` does (not undoable): set `p.sections[si].note = value` when non-empty, `delete p.sections[si].note` when the trimmed value is empty.

- [ ] **Step 1: Write the failing smoke test** (in `src/App.test.ts`):

```ts
it('renders a section note in the tracking view', async () => {
  const app = await boot();
  app.mutate((lib) => {
    lib.patterns[0].sections[1].note = 'switch to 3mm needles';
  });
  expect(await screen.findByText('switch to 3mm needles')).toBeInTheDocument();
});
```

(Seed section index 1 = "Leg", which contains the current row and is expanded by default.)

- [ ] **Step 2: verify failure. Step 3: implement both components. Step 4: verify pass + manual check in `pnpm dev` (note visible in tracker, editable in editor, empty note removes the field). Step 5: Commit** `feat(ui): section notes in tracker and editor`.

---

## Batch 5 — PatternReview component

**Batch acceptance criteria:** `PatternReview` renders any `Pattern` fully expanded in track-like cards; supports rename/edit-note/merge/delete per section, edit/split/delete per row, add-row and repeat-range per section, and meta (name/size/notes) editing; all edits flow out through `onChange` as new `Pattern` objects built by pure ops; Save fires `onSave`; component never imports `app.mutate`, never touches `app.library`.

### Task 5.1: PatternReview.svelte + component tests

**Files:**

- Create: `src/lib/components/PatternReview.svelte`
- Test: `src/lib/components/review.test.ts`

**Interfaces:**

- Consumes: pure ops (`setRowText`, `deleteRow`, `deleteSection`, `repeatRows`, `addRow`, `splitSection`, `mergeSectionWithNext`), `app` context **only** for `t` (i18n), `app.prompt`/`app.confirm` (Dialog service), and `app.showToast`.
- Produces (consumed by WizardView now, PDF/LLM ingestion later):

```ts
let {
  pattern, // Pattern — the draft to review; render purely from this prop
  onChange, // (p: Pattern) => void — every edit emits a NEW Pattern
  onSave, // () => void — the sticky save button
  saveLabel, // string — button label (wizard passes t.savePattern)
}: {
  pattern: Pattern;
  onChange: (p: Pattern) => void;
  onSave: () => void;
  saveLabel: string;
} = $props();
```

**Core script logic (copy this shape):**

```ts
const app = getContext<AppState>('app');
const t = $derived(app.t);
let selected = $state<{ si: number; ri: number } | null>(null); // row with open action bar
// Per-section repeat-tool inputs, keyed by section id (cleared on apply):
let repeatInputs = $state<Record<string, { x: string; y: string; n: string }>>({});

/** Apply a pure op; emit the result through onChange. Null/no-op results are ignored. */
function apply(fn: (p: Pattern) => Pattern | null): boolean {
  const next = fn(pattern);
  if (next === null || next === pattern) return false;
  onChange(next);
  return true;
}

function setMeta(field: 'name' | 'size' | 'notes', value: string) {
  apply((p) => ({ ...structuredClone(p), [field]: value }));
}

async function renameSection(si: number) {
  const name = await app.prompt('', pattern.sections[si].name, {
    title: t.rename,
    confirmLabel: t.rename,
    placeholder: t.phSection,
  });
  if (name?.trim())
    apply((p) => {
      const q = structuredClone(p);
      q.sections[si].name = name.trim();
      return q;
    });
}

async function editNote(si: number) {
  const note = await app.prompt('', pattern.sections[si].note ?? '', {
    title: t.editNote,
    confirmLabel: t.ok,
    placeholder: t.phSectionNote,
  });
  if (note === null) return;
  apply((p) => {
    const q = structuredClone(p);
    if (note.trim()) q.sections[si].note = note.trim();
    else delete q.sections[si].note;
    return q;
  });
}

async function editRow(si: number, ri: number) {
  const text = await app.prompt('', pattern.sections[si].rows[ri].text, {
    title: t.editRowText,
    confirmLabel: t.ok,
    placeholder: t.phRow,
  });
  if (text !== null && text.trim()) apply((p) => setRowText(p, si, ri, text.trim()));
  selected = null;
}

async function splitAt(si: number, ri: number) {
  const name = await app.prompt(t.newSectionName, t.newSection, {
    title: t.splitHere,
    confirmLabel: t.apply,
    placeholder: t.phSection,
  });
  if (name?.trim()) apply((p) => splitSection(p, si, ri, name.trim()));
  selected = null;
}

async function addRowTo(si: number) {
  const text = await app.prompt('', '', {
    title: t.addRow,
    confirmLabel: t.ok,
    placeholder: t.phRow,
  });
  if (text?.trim())
    apply((p) => {
      const q = addRow(p, si);
      return setRowText(q, si, q.sections[si].rows.length - 1, text.trim());
    });
}

function applyRepeat(si: number, secId: string) {
  const inp = repeatInputs[secId] ?? { x: '', y: '', n: '' };
  const ok = apply((p) =>
    repeatRows(p, si, parseInt(inp.x, 10), parseInt(inp.y, 10), parseInt(inp.n, 10)),
  );
  if (!ok) {
    app.showToast(t.invalidRange, false);
    return;
  }
  repeatInputs = { ...repeatInputs, [secId]: { x: '', y: '', n: '' } };
}

async function removeSection(si: number) {
  const s = pattern.sections[si];
  if (s.rows.length) {
    const ok = await app.confirm(fmt(t.confirmDelSec, { name: s.name, n: s.rows.length }), {
      title: t.delete,
      confirmLabel: t.delete,
      danger: true,
    });
    if (!ok) return;
  }
  apply((p) => deleteSection(p, si));
}
```

Deleting a row: `apply((p) => deleteRow(p, si, ri)); selected = null;` (no confirm — review is pre-save scratch; mistakes are re-editable). Merge: `apply((p) => mergeSectionWithNext(p, si))`.

**Markup spec (top to bottom):**

1. Hint line: `t.reviewHint`, muted 14px.
2. Meta card (clone the `EditorView.svelte` `.metacard` markup/styles): name/size/notes inputs wired to `setMeta`.
3. One card per section (16px-radius card): header row with section name (Fraunces 18.5px), row-count label (`{rows.length} {t.rows}`), and a `⋯` button toggling a local per-section menu (same `.menu`/`.menuitem` styles as `Sidebar.svelte`) with items: `t.rename` → `renameSection`, `t.editNote` → `editNote`, `t.mergeNext` → merge (omit on the last section), `t.delete` (danger) → `removeSection`. Note line under the header when present (same `.secnote` style as SectionCard). Menu closes on any item click and on `svelte:document` click.
4. Rows: every row rendered expanded — number pill + 18px text (copy `.num`/`.text` styles from `SectionCard.svelte`, no done/current states). Tapping a row sets `selected`; the selected row shows an action bar beneath it with three small buttons: `✏ {t.editRowText}`, `✂ {t.splitHere}` (only when `ri >= 1`), `✕ {t.delete}` (danger color). Tapping the selected row again deselects.
5. Section footer: dashed `＋ {t.addRow}` button (style of the editor's add-row) → `addRowTo`, and the repeat tool — a compact row `“{t.repeatRows} [x]–[y] [n] {t.times}” [t.apply]` with 3 numeric inputs (width ~56px, `tabular-nums`) bound to `repeatInputs[section.id]`, Apply → `applyRepeat`.
6. Sticky bottom bar (`position: sticky; bottom: 0`, card background, top border, padding 12px, z-index above rows): full-width primary button `✓ {saveLabel}` → `onSave()`. This is the thumb-reachable primary action.

The component renders inside a scrollable parent (WizardView provides the scroll container). No header of its own — the wizard owns navigation chrome.

- [ ] **Step 1: Write the failing component tests** — `src/lib/components/review.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import PatternReview from './PatternReview.svelte';
import Dialog from './Dialog.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Pattern } from '../model/types';

// Harness: PatternReview + Dialog need the 'app' context (i18n + prompt service).
// @testing-library/svelte supports passing a context Map directly.
beforeEach(() => localStorage.clear());

const fixture = (): Pattern => ({
  id: 'p1',
  name: 'Socks',
  size: '',
  notes: '',
  sections: [
    {
      id: 's1',
      name: 'Cuff',
      rows: [
        { id: 'r1', text: 'Cast on 64' },
        { id: 'r2', text: 'K2 p2' },
      ],
    },
    { id: 's2', name: 'Leg', note: 'switch to 3mm', rows: [{ id: 'r3', text: 'Knit' }] },
  ],
});

async function harness(pattern: Pattern) {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  const changes: Pattern[] = [];
  let saved = 0;
  const context = new Map([['app', app]]);
  render(PatternReview, {
    props: {
      pattern,
      onChange: (p: Pattern) => changes.push(p),
      onSave: () => saved++,
      saveLabel: 'Save pattern',
    },
    context,
  });
  render(Dialog, { context }); // dialogs render from app.dialog state
  return { app, changes, saved: () => saved };
}

describe('PatternReview', () => {
  it('renders every row expanded with numbers, notes, and counts', async () => {
    await harness(fixture());
    expect(screen.getByText('Cast on 64')).toBeInTheDocument();
    expect(screen.getByText('switch to 3mm')).toBeInTheDocument();
    expect(screen.getByText(/2\s*rows/i)).toBeInTheDocument();
  });

  it('edits a row through the prompt dialog and emits a new Pattern', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    await user.click(screen.getByText('K2 p2'));
    await user.click(screen.getByRole('button', { name: /edit row/i }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'K1 p1 rib');
    await user.click(within(dialog).getByRole('button', { name: /^ok$/i }));
    expect(changes.at(-1)!.sections[0].rows[1].text).toBe('K1 p1 rib');
  });

  it('splits a section at a row', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    await user.click(screen.getByText('K2 p2'));
    await user.click(screen.getByRole('button', { name: /split section here/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /apply/i }));
    const next = changes.at(-1)!;
    expect(next.sections).toHaveLength(3);
    expect(next.sections[1].rows.map((r) => r.text)).toEqual(['K2 p2']);
  });

  it('applies the repeat tool and clears its inputs', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    const cuff = screen.getByText('Cuff').closest('.card') as HTMLElement;
    const nums = within(cuff).getAllByRole('spinbutton');
    await user.type(nums[0], '1');
    await user.type(nums[1], '2');
    await user.type(nums[2], '2');
    await user.click(within(cuff).getByRole('button', { name: /apply/i }));
    expect(changes.at(-1)!.sections[0].rows).toHaveLength(6);
    expect(nums[0]).toHaveValue(null);
  });

  it('save button fires onSave', async () => {
    const h = await harness(fixture());
    await userEvent.setup().click(screen.getByRole('button', { name: /save pattern/i }));
    expect(h.saved()).toBe(1);
  });
});
```

Adjust selectors to the markup you build (e.g. give the section card a `class="card"` and the repeat inputs `type="number"`), but keep the behavioral assertions exactly.

- [ ] **Step 2: verify failure. Step 3: implement the component per the spec. Step 4: verify pass + manual dev-server check at 360 px (action bar wraps, sticky save reachable, no horizontal scroll). Step 5: Commit** `feat(ui): shared PatternReview component`.

---

## Batch 6 — Wizard UI + wiring

**Batch acceptance criteria:**

- "＋ New pattern" opens the wizard entry screen (no pattern created up front).
- Entry → guided path walks basics → per-section name/shape/rows/note/another with one decision per screen, a `‹ {t.backBtn}` control, a progress label (`t.stepBasics` / `fmt(t.stepSection, {n})` + `· name` when known / `t.stepReview`), and a `✕` close (leaves the wizard, draft kept).
- Entry → paste path shows a textarea (PasteModal styling + `t.pasteHint`), Continue parses via `parsePaste(text, t.importedSec)` — empty parse toasts `t.nothingImport` and stays; success lands in review with pattern name `t.untitled`.
- Every state change autosaves the draft; reopening the wizard with a draft offers resume/discard; Continue restores the exact screen and data; Discard clears storage and starts at entry.
- Review (both paths) renders `PatternReview`; Save commits via `app.addPattern`, clears the draft, toasts `t.patternCreated` (undoable).
- Back from review returns to the last `another` screen (guided) / paste screen (paste) — raw inputs intact.
- Rows entry is keyboard-first: Enter adds the row, clears the input, keeps focus; added rows listed with per-row `✕`.
- No horizontal scroll at 360 px on any screen; Continue/primary actions at the bottom.

### Task 6.1: WizardRowsEntry.svelte

**Files:**

- Create: `src/lib/components/WizardRowsEntry.svelte`

**Interfaces:**

- Produces (consumed by WizardView for unique/repeat/setupRepeat lists):

```ts
let {
  label, // string — heading above the list (e.g. t.typeRows)
  rows, // string[] — current entries (parent-owned)
  onAdd, // (text: string) => void
  onRemove, // (index: number) => void
}: { label: string; rows: string[]; onAdd: (t: string) => void; onRemove: (i: number) => void } =
  $props();
```

**Behavior:** a heading, the list of entered rows (number pill + text + `✕` button per row, compact 44px rows), and a `<form>` with a text input (placeholder `t.phRow` passed via `label`? No — placeholder is always `t.phRow`; fetch `t` from context) plus an add button `＋`. `onsubmit|preventDefault`: trim; ignore empty; `onAdd(text)`; clear input; refocus input (`inputEl.focus()`). The `<form>` wrapper makes the mobile keyboard's Enter/Go key add the row.

- [ ] **Step 1: Implement** (visuals: input styled like editor inputs; rows like a compact SectionCard row). Covered by wizard flow tests in Task 6.2 — no separate test file. **Commit together with Task 6.2.**

### Task 6.2: WizardView.svelte + wiring (App, Sidebar, TrackView)

**Files:**

- Create: `src/lib/components/WizardView.svelte`
- Modify: `src/App.svelte` (render `WizardView` when `app.view === 'wizard'`), `src/lib/components/Sidebar.svelte` (`newPattern()` body), `src/lib/components/TrackView.svelte` (no-pattern CTA)
- Test: `src/lib/components/wizard.test.ts`

**Wiring changes (exact):**

`App.svelte` view switch becomes:

```svelte
{#if app.view === 'track'}
  <TrackView />
{:else if app.view === 'wizard'}
  <WizardView />
{:else}
  <EditorView />
{/if}
```

`Sidebar.svelte` — replace `newPattern()` with (no pattern is created up front):

```ts
function newPattern() {
  app.view = 'wizard';
  app.sidebarOpen = app.isWide;
  app.menuFor = null;
}
```

`TrackView.svelte` — in the empty state, the existing `{#if pat}` open-editor button gains an else branch:

```svelte
{#if pat}
  <button class="primary" onclick={() => (app.view = 'edit')}>{t.openEditor}</button>
{:else}
  <button class="primary" onclick={() => (app.view = 'wizard')}>{t.newPattern}</button>
{/if}
```

**WizardView core script (copy this shape):**

```ts
import { getContext, onMount } from 'svelte';
import type { AppState } from '../state/app.svelte';
import { fmt } from '../i18n/strings';
import { parsePaste } from '../model/parse';
import { uid } from '../model/ids';
import { addAnother, back, canAdvance, next } from '../wizard/machine';
import { expandSection } from '../wizard/expand';
import { initialWizard } from '../wizard/types';
import type { WizardState } from '../wizard/types';
import PatternReview from './PatternReview.svelte';
import WizardRowsEntry from './WizardRowsEntry.svelte';

const app = getContext<AppState>('app');
const t = $derived(app.t);

let phase = $state<'loading' | 'resume' | 'active'>('loading');
let s = $state<WizardState>(initialWizard());
let pendingDraft: WizardState | null = null;

onMount(async () => {
  const draft = await app.loadWizardDraft();
  if (draft && draft.screen !== 'entry') {
    pendingDraft = draft;
    phase = 'resume';
  } else {
    phase = 'active';
  }
});

// Autosave every change once past the entry screen. $state proxies are deep,
// so reading the snapshot inside $effect tracks all nested edits.
$effect(() => {
  const snap = $state.snapshot(s) as WizardState;
  if (phase === 'active' && snap.screen !== 'entry') app.saveWizardDraft(snap);
});

const cur = $derived(s.screen === 'section' ? s.sections[s.si] : null);
const stepLabel = $derived(
  s.screen === 'basics'
    ? t.stepBasics
    : s.screen === 'review'
      ? t.stepReview
      : s.screen === 'section'
        ? fmt(t.stepSection, { n: s.si + 1 }) + (cur?.name.trim() ? ` · ${cur.name.trim()}` : '')
        : t.newPatternTitle,
);

function goBack() {
  const prev = back($state.snapshot(s) as WizardState);
  if (prev === null) close();
  else s = prev;
}
function close() {
  app.view = 'track'; // draft (if any) is silently kept — autosave already ran
}
function resume() {
  if (pendingDraft) s = pendingDraft;
  phase = 'active';
}
function discard() {
  app.clearWizardDraft();
  s = initialWizard();
  phase = 'active';
}
function chooseGuided() {
  s = { ...($state.snapshot(s) as WizardState), screen: 'basics', source: 'guided' };
}
function choosePaste() {
  s = { ...($state.snapshot(s) as WizardState), screen: 'paste', source: 'paste' };
}
function continuePaste() {
  const secs = parsePaste(s.pasteText, t.importedSec);
  if (!secs.length) {
    app.showToast(t.nothingImport, false);
    return;
  }
  s = {
    ...($state.snapshot(s) as WizardState),
    screen: 'review',
    review: { id: uid(), name: t.untitled, size: '', notes: '', sections: secs },
  };
}
function advance() {
  s = next($state.snapshot(s) as WizardState);
}
function anotherSection() {
  s = addAnother($state.snapshot(s) as WizardState);
}
function savePattern() {
  if (!s.review) return;
  app.addPattern(structuredClone($state.snapshot(s.review)));
  app.clearWizardDraft();
  app.showToast(t.patternCreated, true);
}
```

**Screen-by-screen markup spec** (all inside a `.view` column layout like EditorView: header / scrollable body / — plus for most screens a bottom action area inside the scroll container):

- **Header** (always, except phase `resume`): `‹ {t.backBtn}` bordered button (`.undobtn` style) → `goBack()`; center: `.title` Fraunces 20px = `stepLabel`; right: `✕` icon button (Sidebar `.close` style) → `close()`.
- **Phase `loading`**: render nothing (it resolves within a tick).
- **Phase `resume`**: a single centered card: `.title` = `t.resumeTitle`; body = `fmt(t.resumeBody, { name: pendingDraft.basics.name || t.untitled })` — for paste-source drafts with an untouched name this shows `t.untitled`, which is fine; two stacked full-width buttons: primary `t.resumeContinue` → `resume()`, bordered `t.resumeDiscard` → `discard()`.
- **`entry`**: heading `t.entryHow` (Fraunces 21px, centered); two large tappable option cards (full-width, card style, 20px padding, left-aligned; title 17px bold + sub line 14px muted): `t.entryGuided`/`t.entryGuidedSub` → `chooseGuided()`, `t.entryPaste`/`t.entryPasteSub` → `choosePaste()`. Render them as `<button class="option">`.
- **`paste`**: hint `t.pasteHint`; monospace textarea (PasteModal's textarea style, 12 rows) bound to `s.pasteText`; bottom primary full-width `t.continueBtn` → `continuePaste()`.
- **`basics`**: the EditorView meta-card trio (name/size/notes) bound to `s.basics.*` (plain `bind:value` works — `s` is `$state`); name input autofocused; bottom primary full-width `t.continueBtn` → `advance()`, `disabled={!canAdvance(s)}`.
- **`section` · `name`**: prompt-style heading `t.askSectionName`; one autofocused input bound to `cur.name` inside a `<form onsubmit|preventDefault={advance}>`; bottom primary `t.continueBtn` → `advance()`, disabled unless `canAdvance(s)`.
- **`section` · `shape`**: heading `t.askShape`; four option cards (same `.option` style as entry) for `unique` / `repeat` / `setupRepeat` / `until` with their `shape*`/`shape*Sub` strings. Tapping sets `cur.shape` **and** calls `advance()` — the tap is the decision. The card matching the current `cur.shape` gets the active border (`2px solid var(--accent)` + `var(--sideactive)` background) so returning via Back shows the previous choice.
- **`section` · `rows`**, by `cur.shape`:
  - `unique`: `<WizardRowsEntry label={t.typeRows} rows={cur.rows} onAdd={(x) => cur.rows.push(x)} onRemove={(i) => cur.rows.splice(i, 1)} />`
  - `repeat`: same rows entry with `label={t.typeRepeatRows}`, then a labeled number input `t.repeatTimesTotal` bound to `cur.repeatCount` (`type="number" min="1"`, 72px, `tabular-nums`).
  - `setupRepeat`: two `WizardRowsEntry` blocks (`t.typeSetupRows` → `cur.setupRows`, `t.typeRepeatRows` → `cur.rows`) + the same repeat-count input.
  - `until`: heading `t.untilPrompt`; one input bound to `cur.rows[0] ?? ''` (`oninput`: `cur.rows = [value]`), placeholder `t.untilPlaceholder`.
  - Bottom primary `t.continueBtn` → `advance()`, disabled unless `canAdvance(s)`.
- **`section` · `note`**: heading `t.askNote`; textarea (2 rows, notes-input style) bound to `cur.note`; bottom primary `t.continueBtn` → `advance()` (never disabled — note optional).
- **`section` · `another`**: summary card `fmt(t.sectionAddedSummary, { name: cur.name, n: expandSection($state.snapshot(cur)).rows.length })`; two stacked full-width buttons: bordered `t.addAnotherSection` → `anotherSection()`, primary `✓ {t.finishReview}` → `advance()`.
- **`review`**: `<PatternReview pattern={s.review!} onChange={(p) => (s.review = p)} onSave={savePattern} saveLabel={t.savePattern} />` inside the scroll body. (Guard: `{#if s.review}`.)

Svelte note: `cur.rows.push(x)` works because `s` is a deep `$state` proxy; the autosave `$effect` picks it up.

- [ ] **Step 1: Write the failing flow tests** — `src/lib/components/wizard.test.ts` (App-level, same `boot()` pattern as `src/App.test.ts`):

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import { initialWizard } from '../wizard/types';

beforeEach(() => localStorage.clear());
async function boot() {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return app;
}

describe('wizard', () => {
  it('guided path creates a pattern and lands in the tracker', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /walk me through it/i }));
    await user.type(screen.getByPlaceholderText('Pattern name'), 'Test Mittens');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.type(screen.getByPlaceholderText('Section name'), 'Cuff');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /unique rows/i }));
    const rowIn = screen.getByPlaceholderText('Row instructions');
    await user.type(rowIn, 'Cast on 40 sts{enter}');
    await user.type(rowIn, 'K2, p2 rib{enter}');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // skip note
    await user.click(screen.getByRole('button', { name: /finish/i }));
    expect(screen.getByText('Cast on 40 sts')).toBeInTheDocument(); // review shows expanded rows
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.map((p) => p.name)).toContain('Test Mittens');
    expect(app.view).toBe('track');
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull(); // draft cleared
  });

  it('repeat shape expands to individual trackable rows in review', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /walk me through it/i }));
    await user.type(screen.getByPlaceholderText('Pattern name'), 'Rib Scarf');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.type(screen.getByPlaceholderText('Section name'), 'Body');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /repeated rows/i }));
    await user.type(screen.getByPlaceholderText('Row instructions'), 'K2 p2{enter}');
    const count = screen.getByRole('spinbutton');
    await user.clear(count);
    await user.type(count, '3');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // skip note
    await user.click(screen.getByRole('button', { name: /finish/i }));
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.find((p) => p.name === 'Rib Scarf')!.sections[0].rows).toHaveLength(
      3,
    );
  });

  it('paste path parses into review', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /paste the whole pattern/i }));
    await user.type(screen.getByRole('textbox'), 'Cuff:\nCast on 64 sts\nK2, p2 rib');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    expect(screen.getByText('Cast on 64 sts')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.at(-1)!.sections[0].name).toBe('Cuff');
  });

  it('offers resume for a stored draft and restores its data', async () => {
    const draft = {
      ...initialWizard(),
      screen: 'basics' as const,
      basics: { name: 'Half Sock', size: '', notes: '' },
    };
    localStorage.setItem('garnprjon.wizardDraft', JSON.stringify({ v: 1, data: draft }));
    await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /continue where i left off/i }));
    expect(screen.getByPlaceholderText('Pattern name')).toHaveValue('Half Sock');
  });

  it('discarding a draft clears storage and starts at the entry screen', async () => {
    localStorage.setItem(
      'garnprjon.wizardDraft',
      JSON.stringify({ v: 1, data: { ...initialWizard(), screen: 'basics' as const } }),
    );
    await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /discard and start fresh/i }));
    expect(screen.getByRole('button', { name: /walk me through it/i })).toBeInTheDocument();
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull();
  });
});
```

- [ ] **Step 2: verify failure. Step 3: implement** WizardRowsEntry, WizardView, and the three wiring edits. **Step 4: verify pass**, then walk the batch acceptance criteria manually in `pnpm dev` — including: close mid-wizard, reload the page, reopen → resume offer restores the exact screen; back from review → `another` → back through every screen shows the typed data. **Step 5: Commit** `feat(ui): pattern creation wizard with draft autosave`.

---

## Batch 7 — Polish & QA pass

**Batch acceptance criteria:** the checklist below fully walked in `pnpm dev`; all checks green; deployed site verified on a phone.

### Task 7.1: QA checklist

- [ ] **All three languages** on every new screen (entry, paste, basics, each section sub-step incl. all four shapes, note, another, resume, review incl. its menus and dialogs): no overflow/truncation at 360 px; buttons keep sensible widths in ÍS/PL (longest strings).
- [ ] **Dark theme** on every new screen: option cards, active shape highlight, sticky save bar, row action bar, section menus.
- [ ] **Mobile one-handed flow** (devtools 360×740 + a real phone): full guided transcription of a small real pattern (3 sections, one of each shape family) using only the keyboard's Enter key for rows; no horizontal scroll anywhere; Continue/Save always reachable without scrolling past unrelated content (bottom-anchored).
- [ ] **Draft resilience:** kill the tab at every screen (basics, mid-rows, note, another, review — both sources); reopen → resume restores exactly; discard always lands on a clean entry screen; saving clears the draft; the resume offer never appears after a completed save.
- [ ] **Identical-structures spot check:** create the same 2-section pattern three ways (wizard-guided, wizard-paste, editor+paste-append); export; verify the three `Pattern` objects differ only in ids (and `note` where only the wizard could add one) — same section/row texts and order.
- [ ] **Review ops:** rename, edit note (add + clear), merge, delete section (confirm), edit row, split (incl. disabled on first row), delete row, add row, repeat tool (valid + invalid range toast), meta edits — each visibly reflected and present after Save in tracker + editor.
- [ ] **Undo:** after wizard save, one Undo removes the pattern (and re-Undo… stack behaves); wizard-internal edits never pollute the undo stack (open wizard, type things, close — `canUndo` unchanged).
- [ ] **Section notes:** visible in tracker (expanded + `pre-line` for merged multi-line notes), editable in editor, removable (empty input drops the field), survive export/import round-trip.
- [ ] **Keyboard/a11y:** tab through wizard and review — `:focus-visible` rings on option cards, rows-entry, action bars; Escape closes dialogs; `prefers-reduced-motion` respected (no new animations beyond existing keyframes).
- [ ] **Regression sweep:** v1 flows untouched — tracking taps/FAB/spacebar, editor ops, paste-append (no review step), export/import, sidebar menus, seed data first run.
- [ ] **README:** add a short "Creating patterns" paragraph (wizard front door, paste option, review step; drafts autosave locally).
- [ ] Fix everything found (red/green for logic, plain fix for CSS). Final `pnpm format && pnpm format:check && pnpm check && pnpm test:run && pnpm build`.
- [ ] Commit `polish: v2 wizard/review QA pass`; push; verify the live GitHub Pages site on a phone.

---

## Post-v2 notes for the next planner (do NOT implement)

- **Backend (v-next):** `ApiStorageAdapter` implements the seven-method `StorageAdapter` (now incl. the three draft methods). The draft is device-scoped scratch — server sync may treat it as last-write-wins.
- **PDF/LLM ingestion:** parse → build a plain `Pattern` → render `PatternReview` with `saveLabel`/`onSave` of its own. The component needs zero changes; that was the point.
- **Charted patterns:** add a `kind` discriminator to `Row` (absent = text), bump `SCHEMA_VERSION` to 2 with a trivial migration, extend `expandSection`/review row rendering. `duplicateRow`/`repeatRows`/wizard expansion already clone whole row objects, so chart cells survive copying. Progress logic only touches `row.id` — chart rows track without changes.
- The wizard draft key (`garnprjon.wizardDraft`) shares `SCHEMA_VERSION`; its migration slot is `MIGRATIONS.wizardDraft`.
