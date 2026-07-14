import { describe, it, expect } from 'vitest';
import { seed } from './seed';
import { totals } from './progress';

describe('seed', () => {
  it('creates the two demo patterns with correct shape and progress', () => {
    const { library, progress } = seed();
    expect(library.patterns.map((p) => p.name)).toEqual(['Winter Socks', 'Chunky Ribbed Beanie']);
    expect(library.activePatternId).toBe(library.patterns[0].id);
    const socks = library.patterns[0];
    expect(socks.sections.map((s) => s.name)).toEqual([
      'Cuff',
      'Leg',
      'Heel flap',
      'Heel turn',
      'Gusset',
      'Foot',
      'Toe',
    ]);
    expect(socks.sections[0].rows).toHaveLength(12);
    const socksTotals = totals(socks, new Set(progress[socks.id]));
    expect(socksTotals.done).toBe(30); // 12 cuff + 18 leg
    const hat = library.patterns[1];
    expect(totals(hat, new Set(progress[hat.id])).done).toBe(14); // 8 brim + 6 body
  });
  it('generates unique ids per call', () => {
    expect(seed().library.patterns[0].id).not.toBe(seed().library.patterns[0].id);
  });
});
