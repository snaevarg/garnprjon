import { describe, it, expect } from 'vitest';
import { buildExport, parseImport, exportFilename } from './export';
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
    expect(exportFilename(new Date('2026-07-14T10:00:00Z'))).toBe(
      'garnprjon-export-2026-07-14.json',
    );
  });
});
