import { describe, it, expect } from 'vitest';
import { appendImport, buildExport, parseImport, exportFilename } from './export';
import { DEFAULT_PREFS } from './adapter';
import { sampleData } from '../model/fixtures';

const data = () => ({ ...sampleData(), prefs: DEFAULT_PREFS });

describe('export/import', () => {
  it('round-trips', () => {
    const d = data();
    expect(parseImport(buildExport(d))).toEqual(d);
  });
  it('rejects garbage, wrong app, and future versions', () => {
    expect(() => parseImport('nope')).toThrow();
    expect(() => parseImport('{}')).toThrow();
    expect(() => parseImport(JSON.stringify({ app: 'other', v: 1 }))).toThrow();
    const future = JSON.parse(buildExport(data()));
    future.v = 999;
    expect(() => parseImport(JSON.stringify(future))).toThrow();
  });
  it('names files by date', () => {
    expect(exportFilename(new Date('2026-07-14T10:00:00Z'))).toBe('garntal-export-2026-07-14.json');
  });
});

describe('appendImport', () => {
  const imported = () => ({ ...sampleData(), prefs: DEFAULT_PREFS });

  it('appends everything into an empty library and activates the first pattern', () => {
    const imp = imported();
    const res = appendImport(
      { library: { patterns: [], activePatternId: null }, progress: {} },
      imp,
    );
    expect(res.added).toBe(2);
    expect(res.library.patterns).toEqual(imp.library.patterns);
    expect(res.library.activePatternId).toBe(imp.library.patterns[0].id);
    expect(res.progress).toEqual(imp.progress);
  });

  it('skips patterns whose id already exists locally — re-import is idempotent', () => {
    const imp = imported();
    const once = appendImport(
      { library: { patterns: [], activePatternId: null }, progress: {} },
      imp,
    );
    const twice = appendImport({ library: once.library, progress: once.progress }, imp);
    expect(twice.added).toBe(0);
    expect(twice.library).toEqual(once.library);
    expect(twice.progress).toEqual(once.progress);
  });

  it('keeps existing patterns, progress, and active selection untouched', () => {
    const existing = sampleData();
    const activeId = existing.library.activePatternId;
    const imp = imported();
    const res = appendImport(existing, imp);
    expect(res.added).toBe(2);
    expect(res.library.patterns.slice(0, 2)).toEqual(existing.library.patterns);
    expect(res.library.activePatternId).toBe(activeId);
    for (const p of existing.library.patterns) {
      expect(res.progress[p.id]).toEqual(existing.progress[p.id]);
    }
  });
});
