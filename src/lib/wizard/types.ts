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
