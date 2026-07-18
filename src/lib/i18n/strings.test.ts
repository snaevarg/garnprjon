import { describe, it, expect } from 'vitest';
import { I18N, fmt } from './strings';

describe('i18n', () => {
  it('all languages share the identical key set', () => {
    const en = Object.keys(I18N.en).sort();
    expect(Object.keys(I18N.is).sort()).toEqual(en);
    expect(Object.keys(I18N.pl).sort()).toEqual(en);
  });
  it('includes the new export/import keys', () => {
    expect(I18N.en.exportData).toBe('Export data');
    expect(I18N.is.importDone).toBe('Gögn flutt inn');
  });
  it('spot-checks verbatim DESIGN strings', () => {
    expect(I18N.is.undo).toBe('Afturkalla');
    expect(I18N.pl.patterns).toBe('Wzory');
    expect(I18N.en.pasteHint).toContain('“Cuff:”');
  });
  it('includes v2 wizard keys', () => {
    expect(I18N.en.savePattern).toBe('Save pattern');
    expect(I18N.is.stepReview).toBe('Yfirferð');
    expect(I18N.pl.entryPaste).toBe('Wklej cały wzór');
  });
  it('includes the v3 paste placeholder in all languages', () => {
    expect(I18N.en.phPaste).toContain('Cuff:');
    expect(I18N.is.phPaste).toContain('Stroff:');
    expect(I18N.pl.phPaste).toContain('Ściągacz:');
  });
  it('includes v3 frogging keys', () => {
    expect(I18N.en.frogBtn).toBe('Frog back');
    expect(I18N.is.frogTitle).toBe('Rekja upp hingað');
    expect(I18N.pl.frogged).toContain('Spruto');
  });
  it('includes v3 completion keys', () => {
    expect(I18N.en.finishedTitle).toBe('Pattern finished!');
    expect(I18N.is.finishedTitle).toBe('Uppskrift lokið!');
    expect(I18N.pl.close).toBe('Zamknij');
  });
  it('includes v3 account keys', () => {
    expect(I18N.en.googleBtn).toBe('Continue with Google');
    expect(I18N.is.signIn).toBe('Skrá inn');
    expect(I18N.pl.signOutRemove).toBe('Usuń i wyloguj');
    expect(I18N.en.limitBody).toContain('{n}');
  });
  it('fmt replaces all occurrences of each placeholder', () => {
    expect(fmt('a {n} b {n} c {m}', { n: 2, m: 'x' })).toBe('a 2 b 2 c x');
  });
});
