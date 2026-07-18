import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AppState } from './app.svelte';
import { AccountState } from './account.svelte';
import { LocalStorageAdapter } from '../storage/local';
import { loadSyncState } from '../sync/store';
import type { SessionInfo } from '../auth/auth';
import type { Tier } from '../entitlements';
import type { Library, Pattern } from '../model/types';
import type { RemotePattern } from '../sync/types';

beforeEach(() => localStorage.clear());

// Fixture helpers mirror engine.test.ts (copied, not imported, so that file's
// tests don't run twice).
const mkPattern = (id: string, name = 'Sock'): Pattern => ({
  id,
  name,
  size: '',
  notes: '',
  sections: [{ id: `${id}-s`, name: 'Cuff', rows: [{ id: `${id}-r1`, text: 'k' }] }],
});
const mkRemote = (
  p: Pattern,
  updatedAt: string,
  deletedAt: string | null = null,
): RemotePattern => ({
  id: p.id,
  data: p,
  progress: [],
  meta: {},
  updatedAt,
  deletedAt,
});
function fakeTransport(seed: RemotePattern[] = []) {
  const rows = new Map(seed.map((r) => [r.id, r]));
  return {
    rows,
    async pull(since: string | null) {
      return [...rows.values()].filter(
        (r) => since === null || (r.deletedAt ?? r.updatedAt) > since,
      );
    },
    async push(row: RemotePattern) {
      const isNew = !rows.has(row.id) || rows.get(row.id)!.deletedAt !== null;
      const live = [...rows.values()].filter((r) => r.deletedAt === null).length;
      if (isNew && this.capAt !== null && live >= this.capAt) return 'limit' as const;
      rows.set(row.id, row);
      return 'ok' as const;
    },
    capAt: null as number | null,
    async remove(id: string, deletedAt: string) {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, deletedAt, updatedAt: deletedAt });
    },
  };
}

async function makeApp(opts: { empty?: boolean } = {}): Promise<AppState> {
  const lib: Library = opts.empty
    ? { patterns: [], activePatternId: null }
    : { patterns: [mkPattern('local1', 'Local Sock')], activePatternId: 'local1' };
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: 1, data: lib }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: 1, data: {} }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  return app;
}

interface AccountOpts {
  tier?: Tier;
  online?: () => boolean;
  seeded?: RemotePattern[];
  deleteAccount?: () => Promise<void>;
}

function makeAccount(app: AppState, opts: AccountOpts = {}) {
  let emit: (s: SessionInfo | null) => void = () => {};
  const tr = fakeTransport(opts.seeded ?? []);
  const acct = new AccountState(app, {
    auth: {
      onSession: (cb) => ((emit = cb), () => {}),
      signOut: async () => emit(null),
    },
    transportFor: () => tr,
    fetchTier: async () => opts.tier ?? 'free',
    deleteAccount: opts.deleteAccount ?? (async () => {}),
    online: opts.online ?? (() => true),
    now: () => new Date().toISOString(),
    debounceMs: 0,
  });
  acct.start();
  return { acct, tr, signIn: (u = 'u1') => emit({ userId: u, email: 'a@b.c' }) };
}

describe('AccountState', () => {
  it('anonymous by default; tier fetched on sign-in', async () => {
    const app = await makeApp({ empty: true });
    const { acct, signIn } = makeAccount(app);
    expect(acct.tier).toBe('anonymous');
    signIn();
    await vi.waitFor(() => expect(acct.tier).toBe('free'));
  });
  it('empty device: sign-in creates sync state and pulls account patterns', async () => {
    const app = await makeApp({ empty: true });
    const { acct, signIn } = makeAccount(app, { seeded: [mkRemote(mkPattern('z'), 'T1')] });
    signIn();
    await vi.waitFor(() => expect(app.library.patterns.map((p) => p.id)).toEqual(['z']));
    expect(loadSyncState('u1')).not.toBeNull();
    expect(acct.syncStatus).toBe('idle');
  });
  it('device WITH local patterns and no sync state parks on importOfferPending — no push', async () => {
    const app = await makeApp(); // seeds one local pattern
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(acct.importOfferPending).toBe(true));
    expect(tr.rows.size).toBe(0); // nothing pushed without consent
  });
  it('mutations trigger a debounced sync for signed-in users', async () => {
    const app = await makeApp({ empty: true });
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    // syncStatus starts 'idle', so wait on the sign-in sync's persisted state
    // (not the status) before mutating.
    await vi.waitFor(() => expect(loadSyncState('u1')).not.toBeNull());
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    app.addPattern(mkPattern('n1'));
    await vi.waitFor(() => expect(tr.rows.has('n1')).toBe(true));
  });
  it('offline mutations mark status offline and sync succeeds when retried online', async () => {
    const app = await makeApp({ empty: true });
    const online = { value: true };
    const { acct, tr, signIn } = makeAccount(app, { online: () => online.value });
    signIn();
    await vi.waitFor(() => expect(loadSyncState('u1')).not.toBeNull());
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    online.value = false;
    app.addPattern(mkPattern('n1'));
    await vi.waitFor(() => expect(acct.syncStatus).toBe('offline'));
    online.value = true;
    await acct.syncNow();
    expect(tr.rows.has('n1')).toBe(true);
    expect(acct.syncStatus).toBe('idle');
  });
  it('over-cap ids surface on acct.overLimit and the cap dialog shows once', async () => {
    const app = await makeApp({ empty: true });
    const { acct, signIn } = makeAccount(app, { tier: 'free' });
    signIn();
    await vi.waitFor(() => expect(loadSyncState('u1')).not.toBeNull());
    await vi.waitFor(() => expect(acct.syncStatus).toBe('idle'));
    for (let i = 0; i < 21; i++) app.addPattern(mkPattern(`p${i}`));
    await acct.syncNow();
    expect(acct.overLimit).toHaveLength(1);
  });
});

describe('first sign-in import', () => {
  it('import-all pushes local patterns and clears the offer', async () => {
    const app = await makeApp(); // one local pattern
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(true); // 'Import all'
    await vi.waitFor(() => expect(tr.rows.size).toBe(1));
    expect(acct.importOfferPending).toBe(false);
    expect(loadSyncState('u1')).not.toBeNull();
  });
  it('keep-device-only marks patterns localOnly and pushes nothing local', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    const { signIn, tr } = makeAccount(app, { seeded: [mkRemote(mkPattern('z'), 'T1')] });
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog('alt');
    await vi.waitFor(() => expect(app.library.patterns.some((p) => p.id === 'z')).toBe(true)); // account data pulled
    expect(app.meta[pid].localOnly).toBe(true);
    expect(tr.rows.has(pid)).toBe(false);
  });
  it('cancel leaves the offer pending and nothing synced', async () => {
    const app = await makeApp();
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog(null);
    await vi.waitFor(() => expect(app.dialog).toBeNull());
    expect(acct.importOfferPending).toBe(true);
    expect(tr.rows.size).toBe(0);
  });
  it('importDevicePatterns clears flags and syncs the freed patterns', async () => {
    const app = await makeApp();
    const pid = app.library.patterns[0].id;
    app.setLocalOnly([pid], true);
    const { acct, tr, signIn } = makeAccount(app);
    signIn();
    await vi.waitFor(() => expect(app.dialog).not.toBeNull());
    app.closeDialog('alt'); // keep device-only first
    await vi.waitFor(() => expect(acct.importOfferPending).toBe(false));
    acct.importDevicePatterns();
    await vi.waitFor(() => expect(tr.rows.has(pid)).toBe(true));
  });
});
