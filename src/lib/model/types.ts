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
  leftHanded: boolean;
}
