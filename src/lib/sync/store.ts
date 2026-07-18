import { emptySyncState, type SyncState } from './types';

const key = (userId: string) => `garnprjon.sync.${userId}`;

export function loadSyncState(userId: string): SyncState | null {
  const raw = localStorage.getItem(key(userId));
  if (raw === null) return null;
  try {
    const env = JSON.parse(raw) as { v: number; data: SyncState };
    if (env.v !== 1 || typeof env.data !== 'object' || env.data === null) throw new Error();
    return { ...emptySyncState(), ...env.data };
  } catch {
    localStorage.removeItem(key(userId));
    return null;
  }
}

export function saveSyncState(userId: string, s: SyncState): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify({ v: 1, data: s }));
  } catch {
    // quota — sync state is regenerable
  }
}

export function clearSyncState(userId: string): void {
  localStorage.removeItem(key(userId));
}
