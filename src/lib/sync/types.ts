import type { MetaMap, Library, Pattern, ProgressMap } from '../model/types';

export interface RemoteMeta {
  startedAt?: string;
  completedAt?: string;
}

/** Wire format of one server row (camelCase; the transport maps snake_case). */
export interface RemotePattern {
  id: string;
  data: Pattern;
  progress: string[];
  meta: RemoteMeta;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SyncTransport {
  /** All rows (incl. tombstones) with updated_at > since; everything when null. */
  pull(since: string | null): Promise<RemotePattern[]>;
  /** Upserts one row. 'limit' when the server free-cap trigger rejects it. */
  push(row: RemotePattern): Promise<'ok' | 'limit'>;
  /** Tombstones one row (sets deleted_at, bumps updated_at to deletedAt). */
  remove(id: string, deletedAt: string): Promise<void>;
}

/** Per-user, per-device sync bookkeeping. Persisted in garnprjon.sync.<userId>. */
export interface SyncState {
  /** Highest remote updatedAt seen in a completed pull. */
  lastPulledAt: string | null;
  /** patternId -> local meta.updatedAt at last successful push.
   *  Doubles as "exists on server": ids here but missing locally were deleted
   *  locally and need a remote tombstone. */
  pushed: Record<string, string>;
  /** Ids skipped because the free cap was hit; retried each sync. */
  overLimit: string[];
}

export const emptySyncState = (): SyncState => ({
  lastPulledAt: null,
  pushed: {},
  overLimit: [],
});

export interface LocalData {
  library: Library;
  progress: ProgressMap;
  meta: MetaMap;
}
