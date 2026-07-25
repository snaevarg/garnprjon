import { entitlements, type Tier } from '../entitlements';
import { fmt } from '../i18n/strings';
import { planPush, runSync } from '../sync/engine';
import { clearSyncState, loadSyncState, saveSyncState } from '../sync/store';
import { readPersistedPatternIds } from '../storage/local';
import { emptySyncState, type LocalData, type SyncState, type SyncTransport } from '../sync/types';
import type { MetaMap } from '../model/types';
import type { SessionInfo } from '../auth/auth';
import type { AppState } from './app.svelte';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export interface AccountDeps {
  auth: {
    onSession(cb: (s: SessionInfo | null) => void): () => void;
    signOut(): Promise<void>;
  };
  transportFor(userId: string): SyncTransport;
  fetchTier(userId: string): Promise<Tier>;
  deleteAccount(): Promise<void>;
  online(): boolean;
  now(): string;
  debounceMs?: number;
}

export class AccountState {
  session = $state<SessionInfo | null>(null);
  tier = $state<Tier>('anonymous');
  syncStatus = $state<SyncStatus>('idle');
  overLimit = $state<string[]>([]);
  sheetOpen = $state(false);
  importOfferPending = $state(false);

  #app: AppState;
  #deps: AccountDeps;
  #syncState: SyncState = emptySyncState();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  #capExplained = false; // one explanation per session, not per sync

  constructor(app: AppState, deps: AccountDeps) {
    this.#app = app;
    this.#deps = deps;
    app.afterMutate = () => this.requestSync();
  }

  start(): void {
    this.#deps.auth.onSession((s) => void this.#onSession(s));
  }

  async #onSession(s: SessionInfo | null): Promise<void> {
    this.session = s;
    this.importOfferPending = false;
    this.#capExplained = false;
    if (!s) {
      this.tier = 'anonymous';
      this.syncStatus = 'idle';
      this.overLimit = [];
      return;
    }
    this.tier = await this.#deps.fetchTier(s.userId);
    const stored = loadSyncState(s.userId);
    if (stored === null && this.#app.library.patterns.length > 0) {
      // First sign-in on a device that has local data: NEVER push without
      // consent. The import offer resolves this.
      this.importOfferPending = true;
      void this.resolveImportOffer();
      return;
    }
    this.#syncState = stored ?? emptySyncState();
    if (stored === null) saveSyncState(s.userId, this.#syncState);
    await this.syncNow();
  }

  /** Runs the first-sign-in dialog when importOfferPending. Outcomes:
   *  'confirm' -> clear all localOnly flags, fresh sync state, full sync (upsert-by-id dedup)
   *  'alt'     -> mark ALL current patterns localOnly, fresh sync state, sync (pulls account data alongside)
   *  null      -> leave pending (re-offered next session) */
  async resolveImportOffer(): Promise<void> {
    const s = this.session;
    if (!s || !this.importOfferPending) return;
    const t = this.#app.t;
    const n = this.#app.library.patterns.length;
    const r = await this.#app.choose(fmt(t.importOfferMsg, { n }), {
      title: t.importOfferTitle,
      confirmLabel: t.importAllBtn,
      altLabel: t.keepLocalBtn,
    });
    if (r === null) return; // decide later; offer re-appears next session
    const ids = this.#app.library.patterns.map((p) => p.id);
    // 'confirm' clears flags deliberately — it removes stale flags left by an
    // earlier "keep a local copy" sign-out.
    this.#app.setLocalOnly(ids, r === 'alt');
    this.importOfferPending = false;
    this.#syncState = emptySyncState();
    saveSyncState(s.userId, this.#syncState);
    await this.syncNow();
  }

  /** Account-menu action: clears every localOnly flag and syncs. */
  importDevicePatterns(): void {
    const ids = this.#app.library.patterns
      .filter((p) => this.#app.meta[p.id]?.localOnly)
      .map((p) => p.id);
    if (!ids.length) return;
    this.#app.setLocalOnly(ids, false);
    this.requestSync();
  }

  requestSync(): void {
    if (!this.session || this.importOfferPending) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.syncNow(), this.#deps.debounceMs ?? 2000);
  }

  async syncNow(): Promise<void> {
    const s = this.session;
    if (!s || this.importOfferPending || this.#running) return;
    if (!this.#deps.online()) {
      this.syncStatus = 'offline';
      return;
    }
    this.#running = true;
    this.syncStatus = 'syncing';
    try {
      const local = this.#localData();
      // Stale-tab guard: the persisted library is the cross-tab source of
      // truth. Ids present there must never be tombstoned just because THIS
      // tab's memory predates another tab's changes.
      const alsoPresent = new Set(readPersistedPatternIds() ?? []);
      // In-flight guard: if local data changes while the network round-trip
      // is running, the merged result is stale. Discard the round ENTIRELY —
      // data and bookkeeping — and re-sync from the pre-round state. All
      // transport ops are idempotent, so redoing them is safe; keeping half
      // the bookkeeping is not (pushed entries for discarded pulls read as
      // pending local deletions).
      const gen = this.#app.dataGeneration;
      const result = await runSync(
        local,
        this.#syncState,
        this.#deps.transportFor(s.userId),
        entitlements(this.tier).maxSyncedPatterns,
        this.#deps.now,
        alsoPresent,
      );
      const stale = gen !== this.#app.dataGeneration;
      if (!stale) {
        this.#syncState = result.state;
        saveSyncState(s.userId, result.state);
        this.overLimit = result.state.overLimit;
      }
      if (!stale && result.state.overLimit.length > 0 && !this.#capExplained) {
        this.#capExplained = true;
        const max = entitlements(this.tier).maxSyncedPatterns;
        void this.#app.confirm(fmt(this.#app.t.limitBody, { n: max ?? 0 }), {
          title: this.#app.t.limitTitle,
          confirmLabel: this.#app.t.ok,
        });
      }
      // Only apply if remote actually changed something (cheap deep compare)
      // AND nothing changed locally while the sync was in flight.
      if (stale) {
        this.requestSync();
      } else if (JSON.stringify(result.data) !== JSON.stringify(local)) {
        this.#app.applySyncResult(result.data);
      }
      this.syncStatus = result.status === 'ok' ? 'idle' : 'error';
    } finally {
      this.#running = false;
    }
  }

  async signOutFlow(): Promise<void> {
    const s = this.session;
    if (!s) return;
    const t = this.#app.t;
    await this.syncNow(); // best-effort flush
    const pending = planPush(this.#localData(), this.#syncState);
    if (pending.upserts.length > 0 || pending.deletes.length > 0) {
      const ok = await this.#app.confirm(t.unsyncedWarn, {
        title: t.signOutTitle,
        confirmLabel: t.signOutAnyway,
        danger: true,
      });
      if (!ok) return;
    }
    const r = await this.#app.choose(t.signOutMsg, {
      title: t.signOutTitle,
      confirmLabel: t.signOutRemove,
      altLabel: t.signOutKeep,
    });
    if (r === null) return;
    // Order matters: neutralize sync bookkeeping BEFORE wiping, so no code path
    // can interpret the wipe as deletions to tombstone.
    clearTimeout(this.#timer);
    this.#syncState = emptySyncState();
    clearSyncState(s.userId);
    await this.#deps.auth.signOut(); // fires onSession(null) -> session cleared
    if (r === 'confirm') this.#app.resetLocalData();
  }

  async deleteAccountFlow(): Promise<void> {
    const s = this.session;
    if (!s) return;
    const t = this.#app.t;
    const base = { title: t.deleteAccount, confirmLabel: t.deleteAccount, danger: true };
    if (!(await this.#app.confirm(t.deleteConfirm1, base))) return;
    if (!(await this.#app.confirm(t.deleteConfirm2, base))) return;
    try {
      await this.#deps.deleteAccount();
    } catch {
      this.#app.showToast(t.deleteFailed, false);
      return;
    }
    clearTimeout(this.#timer);
    this.#syncState = emptySyncState();
    clearSyncState(s.userId);
    await this.#deps.auth.signOut();
    this.#app.resetLocalData();
    this.#app.showToast(t.accountDeleted, false);
  }

  #localData(): LocalData {
    return {
      library: structuredClone($state.snapshot(this.#app.library)),
      progress: structuredClone($state.snapshot(this.#app.progress)),
      meta: structuredClone($state.snapshot(this.#app.meta)) as MetaMap,
    };
  }
}
