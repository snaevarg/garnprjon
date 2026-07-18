import { describe, it, expect, beforeEach } from 'vitest';
import { loadSyncState, saveSyncState, clearSyncState } from './store';
import { emptySyncState } from './types';

beforeEach(() => localStorage.clear());

describe('sync state store', () => {
  it('returns null for a user that never synced here', () => {
    expect(loadSyncState('u1')).toBeNull();
  });
  it('round-trips per user under its own key', () => {
    const s = { ...emptySyncState(), lastPulledAt: 'T1', pushed: { p1: 'T0' } };
    saveSyncState('u1', s);
    expect(loadSyncState('u1')).toEqual(s);
    expect(loadSyncState('u2')).toBeNull();
    expect(localStorage.getItem('garnprjon.sync.u1')).toBeTruthy();
  });
  it('clearSyncState removes only that user', () => {
    saveSyncState('u1', emptySyncState());
    saveSyncState('u2', emptySyncState());
    clearSyncState('u1');
    expect(loadSyncState('u1')).toBeNull();
    expect(loadSyncState('u2')).not.toBeNull();
  });
  it('corrupt state degrades to null (forces a clean re-offer/full pull)', () => {
    localStorage.setItem('garnprjon.sync.u1', '{broken');
    expect(loadSyncState('u1')).toBeNull();
  });
});
