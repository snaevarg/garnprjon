import type { LocalData, RemotePattern, SyncState, SyncTransport } from './types';

/** `alsoPresent`: extra pattern ids to treat as existing (never tombstone),
 * on top of local.library. Callers pass the PERSISTED library's ids so a tab
 * with stale in-memory state never tombstones patterns another tab still has
 * (see readPersistedPatternIds). */
export function planPush(
  local: LocalData,
  state: SyncState,
  alsoPresent?: ReadonlySet<string>,
): { upserts: RemotePattern[]; deletes: string[] } {
  const upserts: RemotePattern[] = [];
  for (const p of local.library.patterns) {
    const m = local.meta[p.id];
    if (!m || m.localOnly) continue;
    if (state.pushed[p.id] === m.updatedAt) continue;
    upserts.push({
      id: p.id,
      data: p,
      progress: local.progress[p.id] ?? [],
      meta: {
        ...(m.startedAt ? { startedAt: m.startedAt } : {}),
        ...(m.completedAt ? { completedAt: m.completedAt } : {}),
      },
      updatedAt: m.updatedAt,
      deletedAt: null,
    });
  }
  const there = new Set(local.library.patterns.map((p) => p.id));
  if (alsoPresent) for (const id of alsoPresent) there.add(id);
  const deletes = Object.keys(state.pushed).filter((id) => !there.has(id));
  return { upserts, deletes };
}

export interface SyncResult {
  data: LocalData;
  state: SyncState;
  status: 'ok' | 'error';
}

/** Pull -> apply -> push deletes -> push upserts (cap-aware). Transport errors
 * yield status 'error' with whatever progress was durably made. `max` is
 * entitlements(tier).maxSyncedPatterns. `now` supplies tombstone timestamps. */
export async function runSync(
  local: LocalData,
  state: SyncState,
  transport: SyncTransport,
  max: number | null,
  now: () => string,
  alsoPresent?: ReadonlySet<string>,
): Promise<SyncResult> {
  let data = local;
  let s = state;
  try {
    const rows = await transport.pull(s.lastPulledAt);
    ({ data, state: s } = applyRemote(data, rows, s));

    const { upserts, deletes } = planPush(data, s, alsoPresent);
    s = structuredClone(s);
    for (const id of deletes) {
      await transport.remove(id, now());
      delete s.pushed[id];
      s.overLimit = s.overLimit.filter((x) => x !== id);
    }
    let serverCount = Object.keys(s.pushed).length;
    const overLimit: string[] = [];
    for (const row of upserts) {
      const isNew = !(row.id in s.pushed);
      if (isNew && max !== null && serverCount >= max) {
        overLimit.push(row.id);
        continue;
      }
      const res = await transport.push(row);
      if (res === 'limit') {
        overLimit.push(row.id);
        continue;
      }
      s.pushed[row.id] = row.updatedAt;
      if (isNew) serverCount++;
    }
    s.overLimit = overLimit;
    return { data, state: s, status: 'ok' };
  } catch {
    return { data, state: s, status: 'error' };
  }
}

export function applyRemote(
  local: LocalData,
  rows: RemotePattern[],
  state: SyncState,
): { data: LocalData; state: SyncState } {
  const data: LocalData = structuredClone(local);
  const next: SyncState = structuredClone(state);
  for (const row of rows) {
    const ts = row.deletedAt ?? row.updatedAt;
    if (next.lastPulledAt === null || ts > next.lastPulledAt) next.lastPulledAt = ts;
    const localMeta = data.meta[row.id];
    if (localMeta?.localOnly) continue;
    const idx = data.library.patterns.findIndex((p) => p.id === row.id);
    if (row.deletedAt) {
      // Tombstone: delete unless local edits are strictly newer than the deletion.
      if (idx !== -1 && (!localMeta || localMeta.updatedAt <= row.updatedAt)) {
        data.library.patterns.splice(idx, 1);
        delete data.progress[row.id];
        delete data.meta[row.id];
        if (data.library.activePatternId === row.id) {
          data.library.activePatternId = data.library.patterns[0]?.id ?? null;
        }
      }
      delete next.pushed[row.id];
      continue;
    }
    if (idx === -1 && !localMeta) {
      // Absent locally but recorded as pushed with nothing newer remotely:
      // that is a pending local deletion — leave it for planPush to tombstone
      // instead of resurrecting our own last push.
      const pushedAt = next.pushed[row.id];
      if (pushedAt !== undefined && row.updatedAt <= pushedAt) continue;
    }
    const remoteWins = idx === -1 || !localMeta || row.updatedAt >= localMeta.updatedAt;
    if (!remoteWins) continue; // local dirty — planPush handles it
    const meta = { ...row.meta, updatedAt: row.updatedAt };
    if (idx === -1) data.library.patterns.push(row.data);
    else data.library.patterns[idx] = row.data;
    data.progress[row.id] = row.progress;
    data.meta[row.id] = meta;
    next.pushed[row.id] = row.updatedAt;
  }
  return { data, state: next };
}
