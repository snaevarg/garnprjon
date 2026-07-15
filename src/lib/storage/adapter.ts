import type { Library, Prefs, ProgressMap } from '../model/types';

export const SCHEMA_VERSION = 1;

export interface AppData {
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
}

export interface StorageAdapter {
  /** Applies migrations; falls back to seed() + default prefs when nothing stored. */
  load(): Promise<AppData>;
  saveLibrary(lib: Library): Promise<void>;
  saveProgress(p: ProgressMap): Promise<void>;
  savePrefs(p: Prefs): Promise<void>;
}

export const DEFAULT_PREFS: Prefs = { lang: 'en', dark: false, leftHanded: false };
