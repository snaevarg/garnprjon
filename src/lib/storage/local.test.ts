import { describe, it, expect, beforeEach } from 'vitest';
import { LocalStorageAdapter, MIGRATIONS } from './local';
import { SCHEMA_VERSION } from './adapter';
import { sampleData } from '../model/fixtures';
import { initialWizard } from '../wizard/types';

beforeEach(() => localStorage.clear());

describe('LocalStorageAdapter', () => {
  it('falls back to an empty library on first run and persists it', async () => {
    const a = new LocalStorageAdapter();
    const d = await a.load();
    expect(d.library.patterns).toHaveLength(0);
    expect(d.prefs).toEqual({ lang: 'en', dark: false, leftHanded: false });
    expect(JSON.parse(localStorage.getItem('garnprjon.library')!).v).toBe(SCHEMA_VERSION);
  });
  it('round-trips saves', async () => {
    const a = new LocalStorageAdapter();
    const { library, progress } = sampleData();
    library.patterns[0].name = 'Renamed';
    await a.saveLibrary(library);
    await a.saveProgress(progress);
    await a.savePrefs({ lang: 'is', dark: true, leftHanded: true });
    const d = await new LocalStorageAdapter().load();
    expect(d.library.patterns[0].name).toBe('Renamed');
    expect(d.prefs).toEqual({ lang: 'is', dark: true, leftHanded: true });
    expect(d.progress).toEqual(progress);
  });
  it('backs up corrupt data before falling back', async () => {
    localStorage.setItem('garnprjon.library', '{not json');
    await new LocalStorageAdapter().load();
    const backupKeys = Object.keys(localStorage).filter((k) =>
      k.startsWith('garnprjon.library.corrupt.'),
    );
    expect(backupKeys).toHaveLength(1);
    expect(localStorage.getItem(backupKeys[0])).toBe('{not json');
  });
  it('treats a future schema version as corrupt (backup + fallback)', async () => {
    localStorage.setItem('garnprjon.library', JSON.stringify({ v: SCHEMA_VERSION + 1, data: {} }));
    const d = await new LocalStorageAdapter().load();
    expect(d.library.patterns).toHaveLength(0); // seeded empty
    expect(Object.keys(localStorage).some((k) => k.startsWith('garnprjon.library.corrupt.'))).toBe(
      true,
    );
  });
  it('runs registered migrations on older versions', async () => {
    // Convention: an envelope at version v needs MIGRATIONS[store][v], [v+1], …,
    // [SCHEMA_VERSION - 1] applied in order. With SCHEMA_VERSION = 1, a v:0 envelope
    // runs MIGRATIONS[store][0] only.
    localStorage.setItem('garnprjon.prefs', JSON.stringify({ v: 0, data: { language: 'is' } }));
    MIGRATIONS.prefs.push((old) => ({ lang: (old as { language: string }).language, dark: false }));
    try {
      const d = await new LocalStorageAdapter().load();
      // Migration output is spread over DEFAULT_PREFS, so new fields fill in.
      expect(d.prefs).toEqual({ lang: 'is', dark: false, leftHanded: false });
    } finally {
      MIGRATIONS.prefs.length = 0;
    }
  });
});

describe('meta store', () => {
  it('load() returns {} when no meta stored', async () => {
    const data = await new LocalStorageAdapter().load();
    expect(data.meta).toEqual({});
  });
  it('round-trips meta through its own key', async () => {
    const a = new LocalStorageAdapter();
    await a.saveMeta({ p1: { startedAt: 'S', updatedAt: 'U' } });
    const raw = JSON.parse(localStorage.getItem('garnprjon.meta')!);
    expect(raw.v).toBe(1);
    const data = await a.load();
    expect(data.meta).toEqual({ p1: { startedAt: 'S', updatedAt: 'U' } });
  });
  it('corrupt meta degrades to {} without touching the library', async () => {
    const a = new LocalStorageAdapter();
    await a.saveLibrary({ patterns: [], activePatternId: null });
    localStorage.setItem('garnprjon.meta', 'not json');
    const data = await a.load();
    expect(data.meta).toEqual({});
    expect(data.library.patterns).toEqual([]);
  });
});

describe('wizard draft', () => {
  it('round-trips a draft and clears it', async () => {
    const a = new LocalStorageAdapter();
    const draft = {
      ...initialWizard(),
      screen: 'basics' as const,
      basics: { name: 'Half Sock', size: '', notes: '' },
    };
    await a.saveWizardDraft(draft);
    expect(await new LocalStorageAdapter().loadWizardDraft()).toEqual(draft);
    await a.clearWizardDraft();
    expect(await a.loadWizardDraft()).toBeNull();
  });
  it('returns null when nothing is stored', async () => {
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
  });
  it('backs up corrupt draft JSON, then returns null', async () => {
    localStorage.setItem('garnprjon.wizardDraft', '{nope');
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
    expect(
      Object.keys(localStorage).some((k) => k.startsWith('garnprjon.wizardDraft.corrupt.')),
    ).toBe(true);
  });
  it('discards a well-formed envelope whose payload is not a WizardState', async () => {
    localStorage.setItem('garnprjon.wizardDraft', JSON.stringify({ v: 1, data: { hello: 1 } }));
    expect(await new LocalStorageAdapter().loadWizardDraft()).toBeNull();
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull();
  });
});
