import type { Library, MetaMap, Prefs, ProgressMap } from '../model/types';
import type { WizardState } from '../wizard/types';

export const SCHEMA_VERSION = 1;

export interface AppData {
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
  meta: MetaMap; // {} when nothing stored
}

export interface StorageAdapter {
  /** Applies migrations; falls back to seed() + default prefs when nothing stored. */
  load(): Promise<AppData>;
  saveLibrary(lib: Library): Promise<void>;
  saveProgress(p: ProgressMap): Promise<void>;
  savePrefs(p: Prefs): Promise<void>;
  saveMeta(m: MetaMap): Promise<void>;
  /** Single wizard draft slot. null when absent or unusable. */
  loadWizardDraft(): Promise<WizardState | null>;
  saveWizardDraft(draft: WizardState): Promise<void>;
  clearWizardDraft(): Promise<void>;
}

export const DEFAULT_PREFS: Prefs = { lang: 'en', dark: false, leftHanded: false };
