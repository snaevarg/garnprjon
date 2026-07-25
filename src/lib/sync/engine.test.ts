import { describe, it, expect } from 'vitest';
import { planPush, applyRemote, runSync } from './engine';
import { emptySyncState, type LocalData, type RemotePattern } from './types';
import type { Pattern } from '../model/types';

export const mkPattern = (id: string, name = 'Sock'): Pattern => ({
  id,
  name,
  size: '',
  notes: '',
  sections: [{ id: `${id}-s`, name: 'Cuff', rows: [{ id: `${id}-r1`, text: 'k' }] }],
});
export const mkLocal = (
  ...ps: { p: Pattern; done?: string[]; updatedAt: string; localOnly?: boolean }[]
): LocalData => ({
  library: { patterns: ps.map((x) => x.p), activePatternId: ps[0]?.p.id ?? null },
  progress: Object.fromEntries(ps.filter((x) => x.done).map((x) => [x.p.id, x.done!])),
  meta: Object.fromEntries(
    ps.map((x) => [
      x.p.id,
      { updatedAt: x.updatedAt, ...(x.localOnly ? { localOnly: true } : {}) },
    ]),
  ),
});
export const mkRemote = (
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

describe('planPush', () => {
  it('pushes new and changed patterns, skips clean and localOnly ones', () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T2' }, // dirty (pushed at T1)
      { p: mkPattern('b'), updatedAt: 'T1' }, // clean
      { p: mkPattern('c'), updatedAt: 'T2', localOnly: true }, // excluded
      { p: mkPattern('d'), updatedAt: 'T2' }, // new
    );
    const state = { ...emptySyncState(), pushed: { a: 'T1', b: 'T1' } };
    const { upserts, deletes } = planPush(local, state);
    expect(upserts.map((u) => u.id).sort()).toEqual(['a', 'd']);
    expect(deletes).toEqual([]);
  });
  it('locally deleted patterns (pushed but gone) become deletes', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const state = { ...emptySyncState(), pushed: { a: 'T1', gone: 'T1' } };
    expect(planPush(local, state).deletes).toEqual(['gone']);
  });
  it('carries progress and meta timestamps onto the wire row', () => {
    const local = mkLocal({ p: mkPattern('a'), done: ['a-r1'], updatedAt: 'T1' });
    local.meta.a.startedAt = 'S';
    const [row] = planPush(local, emptySyncState()).upserts;
    expect(row.progress).toEqual(['a-r1']);
    expect(row.meta).toEqual({ startedAt: 'S' });
    expect(row.updatedAt).toBe('T1');
    expect(row.deletedAt).toBeNull();
  });
});

describe('applyRemote', () => {
  it('inserts unknown remote patterns and records them as pushed', () => {
    const local = mkLocal();
    const rows = [mkRemote(mkPattern('a'), 'T1')];
    const { data, state } = applyRemote(local, rows, emptySyncState());
    expect(data.library.patterns.map((p) => p.id)).toEqual(['a']);
    expect(data.meta.a.updatedAt).toBe('T1');
    expect(state.pushed.a).toBe('T1');
    expect(state.lastPulledAt).toBe('T1');
  });
  it('remote newer replaces local content and progress', () => {
    const local = mkLocal({ p: mkPattern('a', 'Old'), done: ['a-r1'], updatedAt: 'T1' });
    const newer = { ...mkRemote(mkPattern('a', 'New'), 'T2'), progress: [] as string[] };
    const { data } = applyRemote(local, [newer], emptySyncState());
    expect(data.library.patterns[0].name).toBe('New');
    expect(data.progress.a ?? []).toEqual([]);
  });
  it('local newer is kept (stays dirty for the next push)', () => {
    const local = mkLocal({ p: mkPattern('a', 'Mine'), updatedAt: 'T3' });
    const { data, state } = applyRemote(
      local,
      [mkRemote(mkPattern('a', 'Theirs'), 'T2')],
      emptySyncState(),
    );
    expect(data.library.patterns[0].name).toBe('Mine');
    expect(state.pushed.a).toBeUndefined();
  });
  it('equal timestamps take remote and record pushed (re-sign-in dedup)', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const { data, state } = applyRemote(local, [mkRemote(mkPattern('a'), 'T1')], emptySyncState());
    expect(data.library.patterns).toHaveLength(1);
    expect(state.pushed.a).toBe('T1');
  });
  it('tombstones delete local pattern, progress, and meta', () => {
    const local = mkLocal({ p: mkPattern('a'), done: ['a-r1'], updatedAt: 'T1' });
    const state = { ...emptySyncState(), pushed: { a: 'T1' } };
    const { data, state: s2 } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], state);
    expect(data.library.patterns).toEqual([]);
    expect(data.progress.a).toBeUndefined();
    expect(data.meta.a).toBeUndefined();
    expect(s2.pushed.a).toBeUndefined();
  });
  it('a tombstone loses to strictly newer local edits', () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T3' });
    const { data } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], emptySyncState());
    expect(data.library.patterns).toHaveLength(1);
  });
  it('never touches localOnly patterns', () => {
    const local = mkLocal({ p: mkPattern('a', 'Mine'), updatedAt: 'T1', localOnly: true });
    const { data } = applyRemote(
      local,
      [mkRemote(mkPattern('a', 'Theirs'), 'T9')],
      emptySyncState(),
    );
    expect(data.library.patterns[0].name).toBe('Mine');
    expect(data.meta.a.localOnly).toBe(true);
  });
  it('fixes activePatternId when the active pattern is tombstoned', () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    local.library.activePatternId = 'a';
    const { data } = applyRemote(local, [mkRemote(mkPattern('a'), 'T2', 'T2')], emptySyncState());
    expect(data.library.activePatternId).toBe('b');
  });
});

export function fakeTransport(seed: RemotePattern[] = [], opts: { failPull?: boolean } = {}) {
  const rows = new Map(seed.map((r) => [r.id, r]));
  return {
    rows,
    async pull(since: string | null) {
      if (opts.failPull) throw new Error('network');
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
    capAt: null as number | null, // server-side trigger simulation
    async remove(id: string, deletedAt: string) {
      const r = rows.get(id);
      if (r) rows.set(id, { ...r, deletedAt, updatedAt: deletedAt });
    },
  };
}

describe('runSync', () => {
  it('first sync pushes everything and records state', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.status).toBe('ok');
    expect([...tr.rows.keys()].sort()).toEqual(['a', 'b']);
    expect(r.state.pushed).toEqual({ a: 'T1', b: 'T1' });
  });
  it('second sync with no changes is a no-op', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport();
    const r1 = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    const pushCalls = tr.rows.size;
    const r2 = await runSync(r1.data, r1.state, tr, 20, () => 'NOW2');
    expect(r2.status).toBe('ok');
    expect(tr.rows.size).toBe(pushCalls);
  });
  it('local deletions tombstone the server row', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport();
    const r1 = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    const afterDelete: LocalData = {
      library: { patterns: [], activePatternId: null },
      progress: {},
      meta: {},
    };
    const r2 = await runSync(afterDelete, r1.state, tr, 20, () => 'DEL-TS');
    expect(tr.rows.get('a')!.deletedAt).toBe('DEL-TS');
    expect(r2.state.pushed.a).toBeUndefined();
  });
  it('over-cap patterns are skipped, flagged, and recover when room appears', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    tr.capAt = 1;
    const r1 = await runSync(local, emptySyncState(), tr, 1, () => 'NOW');
    expect(r1.status).toBe('ok');
    expect(r1.state.overLimit).toHaveLength(1);
    tr.capAt = 20;
    const r2 = await runSync(r1.data, r1.state, tr, 20, () => 'NOW2');
    expect(r2.state.overLimit).toEqual([]);
    expect(tr.rows.size).toBe(2);
  });
  it('a client-side cap check avoids even attempting pushes past the limit', async () => {
    const local = mkLocal(
      { p: mkPattern('a'), updatedAt: 'T1' },
      { p: mkPattern('b'), updatedAt: 'T1' },
    );
    const tr = fakeTransport();
    const r = await runSync(local, emptySyncState(), tr, 1, () => 'NOW');
    expect(r.state.overLimit).toHaveLength(1);
    expect(tr.rows.size).toBe(1);
  });
  it('pull failure returns status error and leaves state usable', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T1' });
    const tr = fakeTransport([], { failPull: true });
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.status).toBe('error');
    expect(r.state).toEqual(emptySyncState());
  });
  it('pull + push in one run merges both directions', async () => {
    const local = mkLocal({ p: mkPattern('a'), updatedAt: 'T2' });
    const tr = fakeTransport([mkRemote(mkPattern('z'), 'T1')]);
    const r = await runSync(local, emptySyncState(), tr, 20, () => 'NOW');
    expect(r.data.library.patterns.map((p) => p.id).sort()).toEqual(['a', 'z']);
    expect([...tr.rows.keys()].sort()).toEqual(['a', 'z']);
  });
});

describe('planPush alsoPresent (stale-tab guard)', () => {
  it('never tombstones ids listed as also-present, even when memory lacks them', () => {
    const local = mkLocal(); // empty in-memory library
    const state = { lastPulledAt: 'T1', pushed: { a: 'T1', b: 'T1' }, overLimit: [] };
    expect(planPush(local, state, new Set(['a', 'b'])).deletes).toEqual([]);
    expect(planPush(local, state, new Set(['a'])).deletes).toEqual(['b']);
    expect(planPush(local, state).deletes).toEqual(['a', 'b']); // default: memory only
  });
});
