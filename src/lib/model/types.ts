export interface Row {
  id: string;
  text: string;
}
export interface Section {
  id: string;
  name: string;
  /** Optional free-text note shown under the section header. Additive in v2;
   * deliberately NOT a SCHEMA_VERSION bump — old data lacks it, old code
   * ignores and preserves it (ops use structuredClone). */
  note?: string;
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
export type Lang = 'en' | 'is' | 'pl';
export interface Prefs {
  lang: Lang;
  dark: boolean;
  leftHanded: boolean;
  /** v3: sidebar account hint card dismissed. Optional + additive — old prefs
   * envelopes stay valid (load() spreads over DEFAULT_PREFS). */
  hintAccountDismissed?: boolean;
}
