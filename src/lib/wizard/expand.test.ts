import { describe, it, expect } from 'vitest';
import { expandSection, buildPattern } from './expand';
import { emptySection } from './types';
import type { SectionInput } from './types';

const input = (over: Partial<SectionInput>): SectionInput => ({ ...emptySection(), ...over });

describe('expandSection', () => {
  it('unique: one row per entry, trimmed, blanks dropped', () => {
    const s = expandSection(input({ name: ' Cuff ', rows: ['Cast on 64', '  ', 'K2, p2 '] }));
    expect(s.name).toBe('Cuff');
    expect(s.rows.map((r) => r.text)).toEqual(['Cast on 64', 'K2, p2']);
    expect(s.note).toBeUndefined();
  });
  it('repeat: block expanded repeatCount times total, every id fresh', () => {
    const s = expandSection(
      input({ name: 'Leg', shape: 'repeat', rows: ['A', 'B'], repeatCount: 3 }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['A', 'B', 'A', 'B', 'A', 'B']);
    expect(new Set(s.rows.map((r) => r.id)).size).toBe(6);
  });
  it('setupRepeat: setup rows once, then the repeated block', () => {
    const s = expandSection(
      input({
        name: 'Heel',
        shape: 'setupRepeat',
        setupRows: ['S1'],
        rows: ['A', 'B'],
        repeatCount: 2,
      }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['S1', 'A', 'B', 'A', 'B']);
  });
  it('until: a single ordinary row (open-ended repeats are just text)', () => {
    const s = expandSection(
      input({ name: 'Foot', shape: 'until', rows: ['Knit until piece measures 15 cm'] }),
    );
    expect(s.rows.map((r) => r.text)).toEqual(['Knit until piece measures 15 cm']);
  });
  it('keeps a trimmed note, omits an empty one', () => {
    expect(expandSection(input({ name: 'X', rows: ['a'], note: ' switch to 3mm ' })).note).toBe(
      'switch to 3mm',
    );
    expect('note' in expandSection(input({ name: 'X', rows: ['a'], note: '  ' }))).toBe(false);
  });
});

describe('buildPattern', () => {
  it('assembles a plain Pattern with trimmed basics and fresh ids per call', () => {
    const basics = { name: ' Socks ', size: 'EU 40', notes: '' };
    const secs = [input({ name: 'Cuff', rows: ['a'] })];
    const p = buildPattern(basics, secs);
    expect(p.name).toBe('Socks');
    expect(p.size).toBe('EU 40');
    expect(p.sections).toHaveLength(1);
    expect(p.id).not.toBe(buildPattern(basics, secs).id);
    expect(p.sections[0].rows[0].id).not.toBe(buildPattern(basics, secs).sections[0].rows[0].id);
  });
});
