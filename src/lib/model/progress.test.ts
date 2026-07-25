import { describe, it, expect } from 'vitest';
import {
  currentPos,
  totals,
  sectionTotals,
  pruneDone,
  frogBackTo,
  markThroughTo,
} from './progress';
import type { Pattern } from './types';

const p: Pattern = {
  id: 'p1',
  name: 'P',
  size: '',
  notes: '',
  sections: [
    {
      id: 's1',
      name: 'Cuff',
      rows: [
        { id: 'r1', text: 'A' },
        { id: 'r2', text: 'B' },
      ],
    },
    { id: 's2', name: 'Leg', rows: [{ id: 'r3', text: 'C' }] },
    { id: 's3', name: 'Empty', rows: [] },
  ],
};

describe('currentPos', () => {
  it('finds the first not-done row across sections', () => {
    expect(currentPos(p, new Set(['r1']))).toEqual({ si: 0, ri: 1, sectionId: 's1', rowId: 'r2' });
    expect(currentPos(p, new Set(['r1', 'r2']))).toEqual({
      si: 1,
      ri: 0,
      sectionId: 's2',
      rowId: 'r3',
    });
  });
  it('returns null when all rows done or pattern empty', () => {
    expect(currentPos(p, new Set(['r1', 'r2', 'r3']))).toBeNull();
    expect(currentPos({ ...p, sections: [] }, new Set())).toBeNull();
  });
});

describe('totals', () => {
  it('counts across sections and rounds pct', () => {
    expect(totals(p, new Set(['r1', 'r3']))).toEqual({ done: 2, total: 3, pct: 67 });
    expect(totals({ ...p, sections: [] }, new Set())).toEqual({ done: 0, total: 0, pct: 0 });
  });
});

describe('sectionTotals', () => {
  it('flags completeness; empty section is never complete', () => {
    expect(sectionTotals(p.sections[0], new Set(['r1', 'r2']))).toEqual({
      done: 2,
      total: 2,
      pct: 100,
      complete: true,
    });
    expect(sectionTotals(p.sections[2], new Set())).toEqual({
      done: 0,
      total: 0,
      pct: 0,
      complete: false,
    });
  });
});

describe('pruneDone', () => {
  it('drops ids not present in the pattern', () => {
    expect(pruneDone(p, ['r1', 'gone', 'r3'])).toEqual(['r1', 'r3']);
  });
});

describe('frogBackTo', () => {
  it('unmarks the tapped row and everything after it, across sections', () => {
    const done = ['r1', 'r2', 'r3'];
    expect(frogBackTo(p, done, 'r2')).toEqual(['r1']);
  });
  it('frogging the first done row empties progress', () => {
    expect(frogBackTo(p, ['r1', 'r2'], 'r1')).toEqual([]);
  });
  it('keeps done rows before the tap even with gaps', () => {
    // r3 done, r2 not (edge state after edits): frog at r3 keeps r1
    expect(frogBackTo(p, ['r1', 'r3'], 'r3')).toEqual(['r1']);
  });
  it('returns null for unknown or not-done rows', () => {
    expect(frogBackTo(p, ['r1'], 'zz')).toBeNull();
    expect(frogBackTo(p, ['r1'], 'r2')).toBeNull();
  });
  it('does not mutate its input', () => {
    const done = ['r1', 'r2'];
    frogBackTo(p, done, 'r1');
    expect(done).toEqual(['r1', 'r2']);
  });
});

describe('markThroughTo', () => {
  const p: Pattern = {
    id: 'p',
    name: 'P',
    size: '',
    notes: '',
    sections: [
      {
        id: 's1',
        name: 'A',
        rows: [
          { id: 'a1', text: '' },
          { id: 'a2', text: '' },
        ],
      },
      {
        id: 's2',
        name: 'B',
        rows: [
          { id: 'b1', text: '' },
          { id: 'b2', text: '' },
        ],
      },
    ],
  };
  it('marks every not-done row from the start through the target, across sections', () => {
    expect(markThroughTo(p, [], 'b1')).toEqual(['a1', 'a2', 'b1']);
  });
  it('keeps existing done ids without duplicating them', () => {
    expect(markThroughTo(p, ['a2'], 'b1')).toEqual(['a2', 'a1', 'b1']);
  });
  it('marks a single next row', () => {
    expect(markThroughTo(p, ['a1'], 'a2')).toEqual(['a1', 'a2']);
  });
  it('returns null when the target row is already done', () => {
    expect(markThroughTo(p, ['a1'], 'a1')).toBeNull();
  });
  it('returns null when the target row is not in the pattern', () => {
    expect(markThroughTo(p, [], 'nope')).toBeNull();
  });
});
