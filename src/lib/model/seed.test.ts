import { describe, it, expect } from 'vitest';
import { seed } from './seed';

describe('seed', () => {
  it('returns an empty library — v3.5 removed the demo patterns', () => {
    const { library, progress } = seed();
    expect(library).toEqual({ patterns: [], activePatternId: null });
    expect(progress).toEqual({});
  });
});
