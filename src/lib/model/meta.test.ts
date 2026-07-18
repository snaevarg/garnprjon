import { describe, it, expect } from 'vitest';
import { reconcileMeta, newlyCompleted } from './meta';
import type { Library, ProgressMap } from './types';

const lib = (rows: string[]): Library => ({
  patterns: [
    {
      id: 'p1',
      name: 'Sock',
      size: '',
      notes: '',
      sections: [{ id: 's1', name: 'Cuff', rows: rows.map((id) => ({ id, text: 'k' })) }],
    },
  ],
  activePatternId: 'p1',
});
const snap = (l: Library, prog: ProgressMap) => ({ library: l, progress: prog });

describe('reconcileMeta', () => {
  it('bumps updatedAt only for patterns that changed', () => {
    const l = lib(['a', 'b']);
    const before = snap(l, {});
    const after = snap(l, { p1: ['a'] });
    const m = reconcileMeta(before, after, { p1: { updatedAt: 'T0' } }, 'T1');
    expect(m.p1.updatedAt).toBe('T1');
    const unchanged = reconcileMeta(after, after, m, 'T2');
    expect(unchanged.p1.updatedAt).toBe('T1');
  });
  it('sets startedAt on first progress, keeps it afterwards', () => {
    const l = lib(['a', 'b']);
    const m1 = reconcileMeta(snap(l, {}), snap(l, { p1: ['a'] }), {}, 'T1');
    expect(m1.p1.startedAt).toBe('T1');
    const m2 = reconcileMeta(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }), m1, 'T2');
    expect(m2.p1.startedAt).toBe('T1');
  });
  it('sets completedAt when all rows done and clears it when reopened', () => {
    const l = lib(['a', 'b']);
    const done = reconcileMeta(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }), {}, 'T2');
    expect(done.p1.completedAt).toBe('T2');
    const frogged = reconcileMeta(snap(l, { p1: ['a', 'b'] }), snap(l, { p1: ['a'] }), done, 'T3');
    expect(frogged.p1.completedAt).toBeUndefined();
  });
  it('drops meta for deleted patterns and creates it for new ones', () => {
    const l = lib(['a']);
    const empty: Library = { patterns: [], activePatternId: null };
    const m = reconcileMeta(snap(empty, {}), snap(l, {}), { gone: { updatedAt: 'T0' } }, 'T1');
    expect(m.gone).toBeUndefined();
    expect(m.p1.updatedAt).toBe('T1');
  });
  it('preserves localOnly through changes', () => {
    const l = lib(['a']);
    const m = reconcileMeta(
      snap(l, {}),
      snap(l, { p1: ['a'] }),
      { p1: { updatedAt: 'T0', localOnly: true } },
      'T1',
    );
    expect(m.p1.localOnly).toBe(true);
  });
});

describe('newlyCompleted', () => {
  it('reports only the transition into complete', () => {
    const l = lib(['a', 'b']);
    expect(newlyCompleted(snap(l, { p1: ['a'] }), snap(l, { p1: ['a', 'b'] }))).toEqual(['p1']);
    expect(newlyCompleted(snap(l, { p1: ['a', 'b'] }), snap(l, { p1: ['a', 'b'] }))).toEqual([]);
    expect(newlyCompleted(snap(l, {}), snap(l, { p1: ['a'] }))).toEqual([]);
  });
  it('ignores empty patterns (0 rows is not complete)', () => {
    const empty: Library = {
      patterns: [{ id: 'p1', name: 'X', size: '', notes: '', sections: [] }],
      activePatternId: 'p1',
    };
    expect(newlyCompleted(snap(empty, {}), snap(empty, {}))).toEqual([]);
  });
});
