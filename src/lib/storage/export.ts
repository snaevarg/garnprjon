import type { Library, Prefs, ProgressMap } from '../model/types';
import { DEFAULT_PREFS, SCHEMA_VERSION, type AppData } from './adapter';
import { MIGRATIONS } from './local';

export interface ExportFile {
  app: 'garnprjon';
  v: number; // SCHEMA_VERSION at export time
  exportedAt: string; // ISO timestamp
  library: Library;
  progress: ProgressMap;
  prefs: Prefs;
}

export function buildExport(data: AppData): string {
  const file: ExportFile = {
    app: 'garnprjon',
    v: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    library: data.library,
    progress: data.progress,
    prefs: data.prefs,
  };
  return JSON.stringify(file, null, 2);
}

export function parseImport(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('invalid');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('invalid');
  const f = raw as Partial<ExportFile>;
  if (f.app !== 'garnprjon') throw new Error('invalid');
  if (typeof f.v !== 'number' || f.v > SCHEMA_VERSION) throw new Error('invalid');
  if (!f.library || !Array.isArray(f.library.patterns)) throw new Error('invalid');

  let library: unknown = f.library;
  let progress: unknown = f.progress ?? {};
  let prefs: unknown = f.prefs;
  for (let i = f.v; i < SCHEMA_VERSION; i++) {
    library = MIGRATIONS.library[i](library);
    progress = MIGRATIONS.progress[i](progress);
    prefs = MIGRATIONS.prefs[i](prefs);
  }
  return {
    library: library as Library,
    progress: progress as ProgressMap,
    // Spread over defaults: older export files may predate newer pref fields.
    prefs: { ...DEFAULT_PREFS, ...(prefs as Partial<Prefs>) },
  };
}

export function exportFilename(now: Date): string {
  return `garnprjon-export-${now.toISOString().slice(0, 10)}.json`;
}
