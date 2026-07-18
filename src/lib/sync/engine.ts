import type { LocalData, RemotePattern, SyncState, SyncTransport } from './types';

export function planPush(
  local: LocalData,
  state: SyncState,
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
  const present = new Set(local.library.patterns.map((p) => p.id));
  const deletes = Object.keys(state.pushed).filter((id) => !present.has(id));
  return { upserts, deletes };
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
