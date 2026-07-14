import { I18N, type Strings } from '../i18n/strings';
import type { Lang, Library, Pattern, Prefs, ProgressMap } from '../model/types';
import { DEFAULT_PREFS, type AppData, type StorageAdapter } from '../storage/adapter';

export type View = 'track' | 'edit';
export interface ToastState {
  msg: string;
  undoable: boolean;
}

const UNDO_CAP = 40;

interface Snapshot {
  library: Library;
  progress: ProgressMap;
}

export class AppState {
  // persisted state
  library = $state<Library>({ patterns: [], activePatternId: null });
  progress = $state<ProgressMap>({});
  prefs = $state<Prefs>(DEFAULT_PREFS);
  // ui state
  view = $state<View>('track');
  sidebarOpen = $state(false);
  isWide = $state(false);
  expanded = $state<Record<string, boolean>>({}); // section id -> explicit override
  menuFor = $state<string | null>(null); // pattern id whose ⋯ menu is open
  accountMenu = $state(false);
  toast = $state<ToastState | null>(null);
  pasteOpen = $state(false);
  pasteText = $state('');
  canUndo = $state(false);

  #storage: StorageAdapter;
  #undoStack: Snapshot[] = []; // non-reactive; canUndo mirrors its emptiness
  #toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(storage: StorageAdapter) {
    this.#storage = storage;
  }

  async init(): Promise<void> {
    const data = await this.#storage.load();
    this.library = data.library;
    this.progress = data.progress;
    this.prefs = data.prefs;
  }

  get t(): Strings {
    return I18N[this.prefs.lang];
  }

  get activePattern(): Pattern | null {
    return (
      this.library.patterns.find((p) => p.id === this.library.activePatternId) ??
      this.library.patterns[0] ??
      null
    );
  }

  get activeDone(): ReadonlySet<string> {
    const p = this.activePattern;
    return new Set(p ? (this.progress[p.id] ?? []) : []);
  }

  /** Clone-mutate-persist. fn edits the drafts in place; return false to abort.
   *  undoable defaults to true; snapshot pushed before applying, capped at 40. */
  mutate(fn: (lib: Library, prog: ProgressMap) => void | false, opts?: { undoable?: boolean }) {
    const snapshot: Snapshot = {
      library: structuredClone($state.snapshot(this.library)),
      progress: structuredClone($state.snapshot(this.progress)),
    };
    const lib = structuredClone(snapshot.library);
    const prog = structuredClone(snapshot.progress);
    if (fn(lib, prog) === false) return;
    if (opts?.undoable !== false) {
      this.#undoStack.push(snapshot);
      if (this.#undoStack.length > UNDO_CAP) this.#undoStack.shift();
      this.canUndo = true;
    }
    this.library = lib;
    this.progress = prog;
    void this.#storage.saveLibrary(lib);
    void this.#storage.saveProgress(prog);
  }

  undo(): void {
    const snap = this.#undoStack.pop();
    if (!snap) return;
    this.canUndo = this.#undoStack.length > 0;
    this.library = snap.library;
    this.progress = snap.progress;
    void this.#storage.saveLibrary(snap.library);
    void this.#storage.saveProgress(snap.progress);
    this.showToast(this.t.undone, false);
  }

  showToast(msg: string, undoable: boolean): void {
    clearTimeout(this.#toastTimer);
    this.toast = { msg, undoable };
    this.#toastTimer = setTimeout(() => {
      this.toast = null;
    }, 4000);
  }

  setLang(lang: Lang): void {
    this.prefs = { ...this.prefs, lang };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  toggleDark(): void {
    this.prefs = { ...this.prefs, dark: !this.prefs.dark };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  /** Import path: replace all three stores, persist all, clear the undo stack. */
  replaceAllData(data: AppData): void {
    this.library = data.library;
    this.progress = data.progress;
    this.prefs = data.prefs;
    this.#undoStack.length = 0;
    this.canUndo = false;
    void this.#storage.saveLibrary(data.library);
    void this.#storage.saveProgress(data.progress);
    void this.#storage.savePrefs(data.prefs);
  }
}
