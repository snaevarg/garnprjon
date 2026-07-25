import { fmt, I18N, type Strings } from '../i18n/strings';
import { appendImport } from '../storage/export';
import { newlyCompleted, reconcileMeta } from '../model/meta';
import { copyName, duplicatePattern } from '../model/ops';
import type { Lang, Library, MetaMap, Pattern, Prefs, ProgressMap } from '../model/types';
import { DEFAULT_PREFS, type AppData, type StorageAdapter } from '../storage/adapter';
import type { WizardState } from '../wizard/types';

export type View = 'track' | 'edit' | 'wizard';
export interface ToastState {
  msg: string;
  undoable: boolean;
}

/** In-app replacement for window.confirm / window.prompt, rendered by Dialog.svelte. */
export interface DialogState {
  kind: 'confirm' | 'prompt';
  title: string;
  message: string;
  confirmLabel: string;
  altLabel: string; // '' = no third button (plain confirm/prompt dialogs)
  danger: boolean;
  initial: string; // prompt only
  placeholder: string; // prompt only
  resolve: (value: boolean | string | null | 'alt') => void;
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
  meta = $state<MetaMap>({});
  justCompleted = $state<string | null>(null); // pattern id for the completion overlay
  // ui state
  view = $state<View>('track');
  sidebarOpen = $state(false);
  isWide = $state(false);
  expanded = $state<Record<string, boolean>>({}); // section id -> explicit override
  menuFor = $state<string | null>(null); // pattern id whose ⋯ menu is open
  accountMenu = $state(false);
  toast = $state<ToastState | null>(null);
  pasteOpen = $state(false);
  privacyOpen = $state(false);
  pasteText = $state('');
  canUndo = $state(false);
  dialog = $state<DialogState | null>(null);

  /** Invoked (if set) after every mutate() and undo() commit. */
  afterMutate: (() => void) | null = null;

  /** Bumped on every change to library/progress/meta. Sync captures it before
   * a network round-trip and discards the result if it moved meanwhile. */
  dataGeneration = 0;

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
    this.meta = data.meta;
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
    const after = { library: lib, progress: prog };
    this.#reconcileMeta(snapshot, after);
    const completedNow = newlyCompleted(snapshot, after);
    if (completedNow.length > 0) this.justCompleted = completedNow[0];
    this.library = lib;
    this.progress = prog;
    this.dataGeneration++;
    void this.#storage.saveLibrary(lib);
    void this.#storage.saveProgress(prog);
    this.afterMutate?.();
  }

  /** Recompute meta for a before -> after transition and persist it. */
  #reconcileMeta(before: Snapshot, after: Snapshot): void {
    const newMeta = reconcileMeta(
      before,
      after,
      $state.snapshot(this.meta) as MetaMap,
      new Date().toISOString(),
    );
    this.meta = newMeta;
    void this.#storage.saveMeta(newMeta);
  }

  /** Appends p to the library, makes it active, jumps to the tracker. Undoable. */
  addPattern(p: Pattern): void {
    this.mutate((lib) => {
      lib.patterns.push(p);
      lib.activePatternId = p.id;
    });
    this.view = 'track';
    this.expanded = {};
  }

  /** Copies pattern `id` with zeroed progress, names it via copyName, inserts it
   * after the source, makes it active, jumps to the tracker. Undoable. */
  duplicateFresh(id: string): void {
    let copyNm = '';
    this.mutate((lib) => {
      const src = lib.patterns.find((x) => x.id === id);
      if (!src) return false;
      const { pattern } = duplicatePattern(src, [], '');
      pattern.name = copyName(
        src.name,
        lib.patterns.map((x) => x.name),
      );
      copyNm = pattern.name;
      lib.patterns.splice(lib.patterns.indexOf(src) + 1, 0, pattern);
      lib.activePatternId = pattern.id;
    });
    this.view = 'track';
    this.expanded = {};
    this.justCompleted = null;
    this.showToast(fmt(this.t.freshReady, { name: copyNm }), true);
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

  undo(): void {
    const snap = this.#undoStack.pop();
    if (!snap) return;
    this.canUndo = this.#undoStack.length > 0;
    const before: Snapshot = {
      library: structuredClone($state.snapshot(this.library)),
      progress: structuredClone($state.snapshot(this.progress)),
    };
    this.#reconcileMeta(before, snap);
    this.justCompleted = null; // an undo never celebrates
    this.library = snap.library;
    this.progress = snap.progress;
    this.dataGeneration++;
    void this.#storage.saveLibrary(snap.library);
    void this.#storage.saveProgress(snap.progress);
    this.showToast(this.t.undone, false);
    this.afterMutate?.();
  }

  /** Sync pull results: replace data + persist WITHOUT clearing the undo stack
   * (an undo after a pull is just another local edit; LWW reconciles it). */
  applySyncResult(data: { library: Library; progress: ProgressMap; meta: MetaMap }): void {
    this.library = data.library;
    this.progress = data.progress;
    this.meta = data.meta;
    this.dataGeneration++;
    void this.#storage.saveLibrary(data.library);
    void this.#storage.saveProgress(data.progress);
    void this.#storage.saveMeta(data.meta);
  }

  showToast(msg: string, undoable: boolean): void {
    clearTimeout(this.#toastTimer);
    this.toast = { msg, undoable };
    this.#toastTimer = setTimeout(() => {
      this.toast = null;
    }, 4000);
  }

  /** Styled window.confirm. Resolves true when the user confirms. */
  confirm(
    message: string,
    opts?: { title?: string; confirmLabel?: string; danger?: boolean },
  ): Promise<boolean> {
    this.dialog?.resolve(this.dialog.kind === 'confirm' ? false : null);
    return new Promise((resolve) => {
      this.dialog = {
        kind: 'confirm',
        title: opts?.title ?? '',
        message,
        confirmLabel: opts?.confirmLabel ?? this.t.ok,
        altLabel: '',
        danger: opts?.danger ?? false,
        initial: '',
        placeholder: '',
        resolve: (v) => resolve(v === true),
      };
    });
  }

  /** Confirm-style dialog with an extra middle button. Resolves which was chosen;
   * null on cancel/dismiss. */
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

  /** Styled window.prompt. Resolves the entered string, or null on cancel. */
  prompt(
    message: string,
    initial = '',
    opts?: { title?: string; confirmLabel?: string; placeholder?: string },
  ): Promise<string | null> {
    this.dialog?.resolve(this.dialog.kind === 'confirm' ? false : null);
    return new Promise((resolve) => {
      this.dialog = {
        kind: 'prompt',
        title: opts?.title ?? '',
        message,
        confirmLabel: opts?.confirmLabel ?? this.t.ok,
        altLabel: '',
        danger: false,
        initial,
        placeholder: opts?.placeholder ?? '',
        resolve: (v) => resolve(typeof v === 'string' && v !== 'alt' ? v : null),
      };
    });
  }

  /** Called by Dialog.svelte: settle the pending promise and close. */
  closeDialog(value: boolean | string | null | 'alt'): void {
    const d = this.dialog;
    if (!d) return;
    this.dialog = null;
    d.resolve(value);
  }

  setLang(lang: Lang): void {
    this.prefs = { ...this.prefs, lang };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  toggleDark(): void {
    this.prefs = { ...this.prefs, dark: !this.prefs.dark };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  toggleLeftHanded(): void {
    this.prefs = { ...this.prefs, leftHanded: !this.prefs.leftHanded };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  dismissAccountHint(): void {
    this.prefs = { ...this.prefs, hintAccountDismissed: true };
    void this.#storage.savePrefs($state.snapshot(this.prefs));
  }

  /** Wipe to a clean anonymous state (sign-out "remove"). Does NOT fire
   * afterMutate — a local wipe must never be treated as content edits to sync.
   * Note: load() falls back to the (now empty) seed only when the library KEY is
   * absent; this writes an empty envelope, so a reload stays empty either way. */
  resetLocalData(): void {
    this.library = { patterns: [], activePatternId: null };
    this.progress = {};
    this.meta = {};
    this.#undoStack.length = 0;
    this.canUndo = false;
    this.justCompleted = null;
    this.dataGeneration++;
    void this.#storage.saveLibrary({ patterns: [], activePatternId: null });
    void this.#storage.saveProgress({});
    void this.#storage.saveMeta({});
  }

  /** Set/clear the localOnly meta flag. Clearing marks the pattern dirty
   * implicitly (it was never pushed, so planPush picks it up). */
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

  /** Append-mode import: adds patterns not already present (by id) through
   * mutate, so it is undoable, reconciles meta, and syncs like any edit.
   * Prefs are deliberately not touched. Returns how many were added. */
  appendImportData(data: Omit<AppData, 'meta'>): number {
    let added = 0;
    this.mutate((lib, prog) => {
      const res = appendImport({ library: lib, progress: prog }, data);
      added = res.added;
      if (res.added === 0) return false;
      lib.patterns = res.library.patterns;
      lib.activePatternId = res.library.activePatternId;
      Object.assign(prog, res.progress);
    });
    return added;
  }

  /** Import path: replace all stores, persist all, clear the undo stack.
   * Import files carry no meta — it is rebuilt with fresh timestamps here. */
  replaceAllData(data: Omit<AppData, 'meta'>): void {
    this.library = data.library;
    this.progress = data.progress;
    this.prefs = data.prefs;
    this.#undoStack.length = 0;
    this.canUndo = false;
    this.meta = reconcileMeta(
      { library: { patterns: [], activePatternId: null }, progress: {} },
      { library: data.library, progress: data.progress },
      {},
      new Date().toISOString(),
    );
    this.justCompleted = null;
    this.dataGeneration++;
    void this.#storage.saveLibrary(data.library);
    void this.#storage.saveProgress(data.progress);
    void this.#storage.savePrefs(data.prefs);
    void this.#storage.saveMeta($state.snapshot(this.meta) as MetaMap);
    this.afterMutate?.();
  }
}
