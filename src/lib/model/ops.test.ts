import { describe, it, expect } from 'vitest';
import {
  createPattern,
  duplicatePattern,
  addSection,
  deleteSection,
  moveSection,
  addRow,
  setRowText,
  moveRow,
  deleteRow,
  duplicateRow,
  repeatRows,
  splitSection,
  mergeSectionWithNext,
  copyName,
} from './ops';
import type { Pattern, Row } from './types';

function fixture(): Pattern {
  const p = addSection(addSection(createPattern('Sock', 'Cuff'), 'Leg'), '');
  // Cuff gets 3 rows A,B,C; Leg gets 1 row D
  let q = addRow(addRow(addRow(p, 0), 0), 0);
  q = setRowText(setRowText(setRowText(q, 0, 0, 'A'), 0, 1, 'B'), 0, 2, 'C');
  q = setRowText(addRow(q, 1), 1, 0, 'D');
  return q;
}
const texts = (p: Pattern, si: number) => p.sections[si].rows.map((r) => r.text);

describe('createPattern', () => {
  it('creates a named pattern with one empty section', () => {
    const p = createPattern('Sock', 'New section');
    expect(p.name).toBe('Sock');
    expect(p.size).toBe('');
    expect(p.notes).toBe('');
    expect(p.sections).toHaveLength(1);
    expect(p.sections[0].name).toBe('New section');
    expect(p.sections[0].rows).toEqual([]);
    expect(p.id).toBeTruthy();
  });
});

describe('immutability', () => {
  it('ops do not mutate their input', () => {
    const p = fixture();
    const before = JSON.stringify(p);
    duplicateRow(p, 0, 0, 2);
    deleteSection(p, 0);
    repeatRows(p, 0, 1, 2, 3);
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('sections', () => {
  it('moveSection swaps neighbours and clamps at edges', () => {
    const p = fixture();
    expect(moveSection(p, 0, 1).sections.map((s) => s.name)).toEqual(['Leg', 'Cuff', '']);
    expect(moveSection(p, 0, -1)).toBe(p); // unchanged reference at edge
    expect(moveSection(p, 2, 1)).toBe(p);
  });
  it('deleteSection removes by index', () => {
    expect(deleteSection(fixture(), 1).sections.map((s) => s.name)).toEqual(['Cuff', '']);
  });
});

describe('rows', () => {
  it('moveRow swaps neighbours and clamps at edges', () => {
    const p = fixture();
    expect(texts(moveRow(p, 0, 2, -1), 0)).toEqual(['A', 'C', 'B']);
    expect(moveRow(p, 0, 0, -1)).toBe(p);
    expect(moveRow(p, 0, 2, 1)).toBe(p);
  });
  it('deleteRow removes by index', () => {
    expect(texts(deleteRow(fixture(), 0, 1), 0)).toEqual(['A', 'C']);
  });
  it('duplicateRow inserts n copies after ri with fresh ids', () => {
    const p = fixture();
    const q = duplicateRow(p, 0, 1, 2);
    expect(texts(q, 0)).toEqual(['A', 'B', 'B', 'B', 'C']);
    const ids = q.sections[0].rows.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('repeatRows', () => {
  it('repeats an inclusive 1-based range n times after row y', () => {
    const q = repeatRows(fixture(), 0, 1, 2, 2)!;
    expect(texts(q, 0)).toEqual(['A', 'B', 'A', 'B', 'A', 'B', 'C']);
  });
  it('rejects invalid ranges', () => {
    const p = fixture();
    expect(repeatRows(p, 0, 0, 2, 1)).toBeNull(); // x < 1
    expect(repeatRows(p, 0, 2, 1, 1)).toBeNull(); // y < x
    expect(repeatRows(p, 0, 1, 4, 1)).toBeNull(); // y > rows.length
    expect(repeatRows(p, 0, 1, 2, 0)).toBeNull(); // n < 1
    expect(repeatRows(p, 0, NaN, 2, 1)).toBeNull();
  });
  it('inserted copies have fresh ids', () => {
    const p = fixture();
    const q = repeatRows(p, 0, 1, 1, 1)!;
    expect(q.sections[0].rows[1].text).toBe('A');
    expect(q.sections[0].rows[1].id).not.toBe(p.sections[0].rows[0].id);
  });
});

describe('splitSection', () => {
  it('moves rows ri.. into a new section inserted after si, ids preserved', () => {
    const p = fixture();
    const ids = p.sections[0].rows.map((r) => r.id);
    const q = splitSection(p, 0, 1, 'Part 2')!;
    expect(q.sections.map((s) => s.name)).toEqual(['Cuff', 'Part 2', 'Leg', '']);
    expect(texts(q, 0)).toEqual(['A']);
    expect(texts(q, 1)).toEqual(['B', 'C']);
    expect(q.sections[1].rows.map((r) => r.id)).toEqual([ids[1], ids[2]]);
    expect(q.sections[1].id).not.toBe(p.sections[0].id);
  });
  it('rejects splits that would leave an empty half', () => {
    const p = fixture();
    expect(splitSection(p, 0, 0, 'X')).toBeNull(); // nothing left in Cuff
    expect(splitSection(p, 0, 3, 'X')).toBeNull(); // nothing to move
  });
  it('does not mutate its input', () => {
    const p = fixture();
    const before = JSON.stringify(p);
    splitSection(p, 0, 1, 'X');
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('mergeSectionWithNext', () => {
  it('absorbs the next section, preserving row ids and joining notes', () => {
    const p = fixture();
    p.sections[0].note = 'note a';
    p.sections[1].note = 'note b';
    const q = mergeSectionWithNext(p, 0)!;
    expect(q.sections.map((s) => s.name)).toEqual(['Cuff', '']);
    expect(texts(q, 0)).toEqual(['A', 'B', 'C', 'D']);
    expect(q.sections[0].note).toBe('note a\nnote b');
    expect(q.sections[0].rows[3].id).toBe(p.sections[1].rows[0].id);
  });
  it('drops empty notes instead of joining blanks', () => {
    const q = mergeSectionWithNext(fixture(), 0)!; // neither section has a note
    expect(q.sections[0].note).toBeUndefined();
  });
  it('returns null when there is no next section', () => {
    expect(mergeSectionWithNext(fixture(), 2)).toBeNull();
  });
});

describe('row cloning keeps future fields', () => {
  it('duplicateRow and repeatRows copy the whole row object with a fresh id', () => {
    const p = fixture();
    (p.sections[0].rows[0] as Row & { future?: number }).future = 7;
    const d = duplicateRow(p, 0, 0, 1);
    expect((d.sections[0].rows[1] as Row & { future?: number }).future).toBe(7);
    const r = repeatRows(p, 0, 1, 1, 1)!;
    expect((r.sections[0].rows[1] as Row & { future?: number }).future).toBe(7);
  });
});

describe('duplicatePattern', () => {
  it('re-ids everything, appends suffix, and remaps done row ids', () => {
    const p = fixture();
    const doneIds = [p.sections[0].rows[0].id, p.sections[1].rows[0].id];
    const { pattern: c, doneIds: newDone } = duplicatePattern(p, doneIds, ' (copy)');
    expect(c.name).toBe('Sock (copy)');
    expect(c.id).not.toBe(p.id);
    expect(c.sections.map((s) => s.rows.map((r) => r.text))).toEqual(
      p.sections.map((s) => s.rows.map((r) => r.text)),
    );
    // no id survives
    const oldIds = new Set([
      p.id,
      ...p.sections.flatMap((s) => [s.id, ...s.rows.map((r) => r.id)]),
    ]);
    for (const s of c.sections) for (const r of s.rows) expect(oldIds.has(r.id)).toBe(false);
    // progress carried across via positional remap
    expect(newDone).toEqual([c.sections[0].rows[0].id, c.sections[1].rows[0].id]);
  });
});

describe('copyName', () => {
  it('appends (2) to a plain name', () => {
    expect(copyName('Sock', ['Sock'])).toBe('Sock (2)');
  });
  it('increments an existing counter instead of nesting', () => {
    expect(copyName('Sock (2)', ['Sock', 'Sock (2)'])).toBe('Sock (3)');
  });
  it('skips taken counters', () => {
    expect(copyName('Sock', ['Sock', 'Sock (2)', 'Sock (3)'])).toBe('Sock (4)');
  });
  it('fills gaps with the smallest free counter', () => {
    expect(copyName('Sock', ['Sock', 'Sock (3)'])).toBe('Sock (2)');
  });
});
