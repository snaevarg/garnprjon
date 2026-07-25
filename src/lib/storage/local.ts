import { seed } from '../model/seed';
import type { Library, MetaMap, Prefs, ProgressMap } from '../model/types';
import { isWizardState, type WizardState } from '../wizard/types';
import { DEFAULT_PREFS, SCHEMA_VERSION, type AppData, type StorageAdapter } from './adapter';

export type Migration = (data: unknown) => unknown; // migrates v -> v+1

/** Migration convention: an envelope at version v is upgraded by applying
 * MIGRATIONS[store][v], [v+1], …, [SCHEMA_VERSION - 1] in order.
 * The registries are empty at v1. */
export const MIGRATIONS: Record<
  'library' | 'progress' | 'prefs' | 'wizardDraft' | 'meta',
  Migration[]
> = {
  library: [],
  progress: [],
  prefs: [],
  wizardDraft: [],
  meta: [],
};

type Store = keyof typeof MIGRATIONS;

const KEYS: Record<Store, string> = {
  library: 'garnprjon.library',
  progress: 'garnprjon.progress',
  prefs: 'garnprjon.prefs',
  wizardDraft: 'garnprjon.wizardDraft',
  meta: 'garnprjon.meta',
};

const isEnvelope = (x: unknown): x is { v: number; data: unknown } =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as { v?: unknown }).v === 'number' &&
  'data' in x;

/** Reads one envelope. Returns the payload, 'missing' when the key is absent,
 * or 'corrupt' after backing the raw string up (never silently destroy a
 * knitter's data). */
function read(store: Store): { kind: 'ok'; data: unknown } | { kind: 'missing' | 'corrupt' } {
  const raw = localStorage.getItem(KEYS[store]);
  if (raw === null) return { kind: 'missing' };
  let env: unknown;
  try {
    env = JSON.parse(raw);
  } catch {
    backup(store, raw);
    return { kind: 'corrupt' };
  }
  if (!isEnvelope(env) || env.v > SCHEMA_VERSION) {
    backup(store, raw);
    return { kind: 'corrupt' };
  }
  let { data } = env;
  for (let i = env.v; i < SCHEMA_VERSION; i++) {
    data = MIGRATIONS[store][i](data);
  }
  return { kind: 'ok', data };
}

/** Pattern ids in the PERSISTED library — the cross-tab source of truth.
 * A tab whose in-memory state is stale (another tab changed the data) must
 * consult this before treating an id as locally deleted. Null when nothing
 * valid is stored. Read-only: no backup/migration side effects. */
export function readPersistedPatternIds(): string[] | null {
  try {
    const raw = localStorage.getItem(KEYS.library);
    if (raw === null) return null;
    const env: unknown = JSON.parse(raw);
    if (!isEnvelope(env)) return null;
    const lib = env.data as Library;
    if (!Array.isArray(lib?.patterns)) return null;
    return lib.patterns.map((p) => p.id);
  } catch {
    return null;
  }
}

function backup(store: Store, raw: string): void {
  try {
    localStorage.setItem(`${KEYS[store]}.corrupt.${Date.now()}`, raw);
  } catch {
    // quota exceeded — nothing more we can do
  }
}

function write(store: Store, data: unknown): void {
  try {
    localStorage.setItem(KEYS[store], JSON.stringify({ v: SCHEMA_VERSION, data }));
  } catch {
    // quota errors must not crash the app
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  async load(): Promise<AppData> {
    const lib = read('library');
    const prog = read('progress');
    const prefs = read('prefs');
    const m = read('meta');

    let library: Library;
    let progress: ProgressMap;
    if (lib.kind === 'ok') {
      library = lib.data as Library;
      progress = prog.kind === 'ok' ? (prog.data as ProgressMap) : {};
    } else {
      const s = seed();
      library = s.library;
      progress = s.progress;
      write('library', library);
      write('progress', progress);
    }
    // Spread over defaults so prefs saved before a new field existed stay valid.
    const p: Prefs =
      prefs.kind === 'ok' ? { ...DEFAULT_PREFS, ...(prefs.data as Partial<Prefs>) } : DEFAULT_PREFS;
    return { library, progress, prefs: p, meta: m.kind === 'ok' ? (m.data as MetaMap) : {} };
  }

  async saveLibrary(lib: Library): Promise<void> {
    write('library', lib);
  }
  async saveProgress(p: ProgressMap): Promise<void> {
    write('progress', p);
  }
  async savePrefs(p: Prefs): Promise<void> {
    write('prefs', p);
  }
  async saveMeta(m: MetaMap): Promise<void> {
    write('meta', m);
  }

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
}
