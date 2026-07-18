import { entitlements, type Tier } from '../entitlements';
import { runSync } from '../sync/engine';
import { loadSyncState, saveSyncState } from '../sync/store';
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
      // consent. Batch B6's import flow resolves this.
      this.importOfferPending = true;
      return;
    }
    this.#syncState = stored ?? emptySyncState();
    if (stored === null) saveSyncState(s.userId, this.#syncState);
    await this.syncNow();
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
      const result = await runSync(
        local,
        this.#syncState,
        this.#deps.transportFor(s.userId),
        entitlements(this.tier).maxSyncedPatterns,
        this.#deps.now,
      );
      this.#syncState = result.state;
      saveSyncState(s.userId, result.state);
      this.overLimit = result.state.overLimit;
      // Only apply if remote actually changed something (cheap deep compare).
      if (JSON.stringify(result.data) !== JSON.stringify(local)) {
        this.#app.applySyncResult(result.data);
      }
      this.syncStatus = result.status === 'ok' ? 'idle' : 'error';
    } finally {
      this.#running = false;
    }
  }

  #localData(): LocalData {
    return {
      library: structuredClone($state.snapshot(this.#app.library)),
      progress: structuredClone($state.snapshot(this.#app.progress)),
      meta: structuredClone($state.snapshot(this.#app.meta)) as MetaMap,
    };
  }
}
