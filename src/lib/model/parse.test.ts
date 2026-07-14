import { describe, it, expect } from 'vitest';
import { parsePaste } from './parse';

const names = (s: ReturnType<typeof parsePaste>) => s.map((x) => x.name);
const rows = (s: ReturnType<typeof parsePaste>, i: number) => s[i].rows.map((r) => r.text);

describe('parsePaste', () => {
  it('turns colon-terminated lines into sections, others into rows', () => {
    const out = parsePaste('Cuff:\nCast on 64 sts\nK2, p2 rib\n\nLeg:\nKnit all sts\n', 'Imported');
    expect(names(out)).toEqual(['Cuff', 'Leg']);
    expect(rows(out, 0)).toEqual(['Cast on 64 sts', 'K2, p2 rib']);
    expect(rows(out, 1)).toEqual(['Knit all sts']);
  });
  it('creates a fallback section for rows before any header', () => {
    const out = parsePaste('Cast on 20\nCuff:\nrib', 'Imported');
    expect(names(out)).toEqual(['Imported', 'Cuff']);
    expect(rows(out, 0)).toEqual(['Cast on 20']);
  });
  it('strips Row/Umferð/Rząd N prefixes case-insensitively, with :, ., ), - separators', () => {
    const out = parsePaste(
      ['S:', 'Row 1: knit', 'row 2. purl', 'ROW 3) k2tog', 'Umferð 4 - sl1', 'Rząd 5 knit'].join(
        '\n',
      ),
      'Imported',
    );
    expect(rows(out, 0)).toEqual(['knit', 'purl', 'k2tog', 'sl1', 'knit']);
  });
  it('a bare "Row 6:" line is a section header (colon rule is checked first)', () => {
    // Faithful to DESIGN: the header regex wins over prefix-stripping. Do not special-case this.
    const out = parsePaste('Row 6:\nknit', 'Imported');
    expect(names(out)).toEqual(['Row 6']);
    expect(rows(out, 0)).toEqual(['knit']);
  });
  it('keeps the original line when prefix-stripping would leave it empty', () => {
    // 'Row 6' with trailing text-less separator other than colon, e.g. 'Row 6.'
    const out = parsePaste('S:\nRow 6.', 'Imported');
    expect(rows(out, 0)).toEqual(['Row 6.']);
  });
  it('treats a line with text after the colon as a row, not a section', () => {
    const out = parsePaste('Cuff: k2 p2', 'Imported');
    expect(names(out)).toEqual(['Imported']);
    expect(rows(out, 0)).toEqual(['Cuff: k2 p2']);
  });
  it('section names longer than 48 chars are rows', () => {
    const long = 'x'.repeat(49) + ':';
    expect(names(parsePaste(long, 'Imported'))).toEqual(['Imported']);
  });
  it('handles CRLF and whitespace-only lines', () => {
    const out = parsePaste('A:\r\n  \r\nknit\r\n', 'Imported');
    expect(rows(out, 0)).toEqual(['knit']);
  });
  it('returns [] for empty/blank input', () => {
    expect(parsePaste('', 'Imported')).toEqual([]);
    expect(parsePaste('\n  \n', 'Imported')).toEqual([]);
  });
});
