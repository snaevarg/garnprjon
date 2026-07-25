import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AppState } from './app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import { SCHEMA_VERSION } from '../storage/adapter';
import { createPattern } from '../model/ops';
import { initialWizard } from '../wizard/types';
import { sampleData } from '../model/fixtures';

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

async function boot(): Promise<AppState> {
  // Pre-populate with sample data so tests have patterns to work with
  const { library, progress } = sampleData();
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: SCHEMA_VERSION, data: library }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: SCHEMA_VERSION, data: progress }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  return app;
}

describe('AppState.mutate', () => {
  it('applies the edit, persists it, and sets canUndo', async () => {
    const app = await boot();
    expect(app.canUndo).toBe(false);
    app.mutate((lib) => {
      lib.patterns[0].name = 'Renamed';
    });
    expect(app.library.patterns[0].name).toBe('Renamed');
    expect(app.canUndo).toBe(true);
    const reloaded = await new LocalStorageAdapter().load();
    expect(reloaded.library.patterns[0].name).toBe('Renamed');
  });
  it('with undoable: false leaves canUndo false', async () => {
    const app = await boot();
    app.mutate(
      (lib) => {
        lib.activePatternId = lib.patterns[1].id;
      },
      { undoable: false },
    );
    expect(app.library.activePatternId).toBe(app.library.patterns[1].id);
    expect(app.canUndo).toBe(false);
  });
  it('returning false changes nothing', async () => {
    const app = await boot();
    const before = JSON.stringify($state.snapshot(app.library));
    app.mutate((lib) => {
      lib.patterns[0].name = 'Nope';
      return false;
    });
    expect(JSON.stringify($state.snapshot(app.library))).toBe(before);
    expect(app.canUndo).toBe(false);
  });
});

describe('AppState.undo', () => {
  it('restores library and progress and shows the Undone toast', async () => {
    const app = await boot();
    const libBefore = JSON.stringify($state.snapshot(app.library));
    const progBefore = JSON.stringify($state.snapshot(app.progress));
    const pid = app.library.patterns[0].id;
    app.mutate((lib, prog) => {
      lib.patterns[0].name = 'Changed';
      prog[pid] = [];
    });
    app.undo();
    expect(JSON.stringify($state.snapshot(app.library))).toBe(libBefore);
    expect(JSON.stringify($state.snapshot(app.progress))).toBe(progBefore);
    expect(app.toast).toEqual({ msg: app.t.undone, undoable: false });
    expect(app.canUndo).toBe(false);
  });
  it('caps the stack at 40', async () => {
    const app = await boot();
    for (let i = 1; i <= 45; i++) {
      app.mutate((lib) => {
        lib.patterns[0].name = `Name ${i}`;
      });
    }
    for (let i = 0; i < 45; i++) app.undo();
    expect(app.library.patterns[0].name).toBe('Name 5');
    expect(app.canUndo).toBe(false);
  });
});

describe('AppState dialogs', () => {
  it('confirm resolves true when confirmed and clears the dialog', async () => {
    const app = await boot();
    const p = app.confirm('Sure?', { confirmLabel: 'Yes', danger: true });
    expect(app.dialog).toMatchObject({ kind: 'confirm', message: 'Sure?', danger: true });
    app.closeDialog(true);
    expect(app.dialog).toBeNull();
    await expect(p).resolves.toBe(true);
  });
  it('confirm resolves false when cancelled', async () => {
    const app = await boot();
    const p = app.confirm('Sure?');
    app.closeDialog(false);
    await expect(p).resolves.toBe(false);
  });
  it('prompt resolves the entered string, or null on cancel', async () => {
    const app = await boot();
    const p1 = app.prompt('Name?', 'initial');
    expect(app.dialog).toMatchObject({ kind: 'prompt', initial: 'initial' });
    app.closeDialog('typed');
    await expect(p1).resolves.toBe('typed');
    const p2 = app.prompt('Name?');
    app.closeDialog(null);
    await expect(p2).resolves.toBeNull();
  });
});

describe('AppState.toggleLeftHanded', () => {
  it('flips the pref and persists it', async () => {
    const app = await boot();
    expect(app.prefs.leftHanded).toBe(false);
    app.toggleLeftHanded();
    expect(app.prefs.leftHanded).toBe(true);
    const reloaded = await new LocalStorageAdapter().load();
    expect(reloaded.prefs.leftHanded).toBe(true);
  });
  it('prefs saved before the field existed load with the default', async () => {
    localStorage.setItem(
      'garnprjon.prefs',
      JSON.stringify({ v: 1, data: { lang: 'is', dark: true } }),
    );
    const app = await boot();
    expect(app.prefs).toEqual({ lang: 'is', dark: true, leftHanded: false });
  });
});

describe('AppState wizard integration', () => {
  it('addPattern appends, activates, persists, and shows the tracker', async () => {
    const app = await boot();
    app.view = 'wizard';
    const p = createPattern('Wizard Socks', 'Cuff');
    app.addPattern(p);
    expect(app.activePattern?.id).toBe(p.id);
    expect(app.view).toBe('track');
    expect(app.canUndo).toBe(true);
    const reloaded = await new LocalStorageAdapter().load();
    expect(reloaded.library.patterns.map((x) => x.name)).toContain('Wizard Socks');
  });

  it('wizard draft passthrough reaches storage', async () => {
    const app = await boot();
    app.saveWizardDraft({ ...initialWizard(), screen: 'basics' });
    expect((await app.loadWizardDraft())?.screen).toBe('basics');
    app.clearWizardDraft();
    expect(await app.loadWizardDraft()).toBeNull();
  });
});

describe('meta maintenance', () => {
  it('mutate() reconciles meta and persists it', async () => {
    const app = await boot();
    const pid = app.library.patterns[0].id;
    const rowId = app.library.patterns[0].sections[0].rows[0].id;
    app.mutate((lib, prog) => {
      prog[pid] = [rowId];
    });
    expect(app.meta[pid].startedAt).toBeTruthy();
    expect(app.meta[pid].updatedAt).toBeTruthy();
    const reloaded = await new LocalStorageAdapter().load();
    expect(reloaded.meta).toEqual($state.snapshot(app.meta)); // adapter received the write
  });
  it('completing every row sets justCompleted and completedAt; undo clears both', async () => {
    const app = await boot();
    const p = app.library.patterns[0];
    const allIds = p.sections.flatMap((s) => s.rows.map((r) => r.id));
    app.mutate((lib, prog) => {
      prog[p.id] = allIds;
    });
    expect(app.justCompleted).toBe(p.id);
    expect(app.meta[p.id].completedAt).toBeTruthy();
    app.undo();
    expect(app.justCompleted).toBeNull();
    expect(app.meta[p.id].completedAt).toBeUndefined();
  });
  it('deleting a pattern drops its meta', async () => {
    const app = await boot();
    const pid = app.library.patterns[0].id;
    app.mutate((lib, prog) => {
      lib.patterns = lib.patterns.filter((x) => x.id !== pid);
      delete prog[pid];
    });
    expect(app.meta[pid]).toBeUndefined();
  });
  it('replaceAllData rebuilds meta from scratch with fresh timestamps', async () => {
    const app = await boot();
    const lib = $state.snapshot(app.library);
    app.replaceAllData({ library: lib, progress: {}, prefs: $state.snapshot(app.prefs) });
    expect(Object.keys(app.meta).sort()).toEqual(lib.patterns.map((p) => p.id).sort());
    expect(app.justCompleted).toBeNull();
  });
});

describe('duplicateFresh', () => {
  it('creates a zero-progress copy named with a counter, active, in track view', async () => {
    const app = await boot();
    const src = app.library.patterns[0];
    const count = app.library.patterns.length;
    app.mutate((lib, prog) => {
      prog[src.id] = [src.sections[0].rows[0].id];
    });
    app.view = 'edit';
    app.duplicateFresh(src.id);
    expect(app.library.patterns).toHaveLength(count + 1);
    const copy = app.library.patterns[1]; // inserted right after the source
    expect(copy.name).toBe(`${src.name} (2)`);
    expect(app.progress[copy.id] ?? []).toEqual([]);
    expect(app.library.activePatternId).toBe(copy.id);
    expect(app.view).toBe('track');
    expect(copy.sections[0].rows[0].id).not.toBe(src.sections[0].rows[0].id); // fresh ids
  });
});

describe('choose dialog', () => {
  it('resolves confirm / alt / null according to closeDialog', async () => {
    const app = await boot();
    const p1 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog(true);
    expect(await p1).toBe('confirm');
    const p2 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog('alt');
    expect(await p2).toBe('alt');
    const p3 = app.choose('m', { title: 't', confirmLabel: 'A', altLabel: 'B' });
    app.closeDialog(null);
    expect(await p3).toBeNull();
  });
});

describe('resetLocalData / setLocalOnly', () => {
  it('resetLocalData empties all three stores, undo stack, and persists', async () => {
    const app = await boot();
    app.mutate((lib, prog) => {
      prog[app.library.patterns[0].id] = [app.library.patterns[0].sections[0].rows[0].id];
    });
    let fired = 0;
    app.afterMutate = () => fired++;
    const before = fired;
    app.resetLocalData();
    expect(app.library.patterns).toEqual([]);
    expect(app.progress).toEqual({});
    expect(app.meta).toEqual({});
    expect(app.canUndo).toBe(false);
    expect(fired).toBe(before); // afterMutate NOT fired
    const reloaded = await new LocalStorageAdapter().load();
    expect(reloaded.library.patterns).toEqual([]); // no reseed on reload
  });
  it('setLocalOnly toggles the meta flag without touching content', async () => {
    const app = await boot();
    const pid = app.library.patterns[0].id;
    app.setLocalOnly([pid], true);
    expect(app.meta[pid].localOnly).toBe(true);
    app.setLocalOnly([pid], false);
    expect(app.meta[pid].localOnly).toBeUndefined();
  });
});

describe('AppState.showToast', () => {
  it('replaces an existing toast', async () => {
    const app = await boot();
    app.showToast('first', false);
    app.showToast('second', true);
    expect(app.toast).toEqual({ msg: 'second', undoable: true });
  });
  it('clears after 4000 ms', async () => {
    vi.useFakeTimers();
    const app = await boot();
    app.showToast('hi', false);
    vi.advanceTimersByTime(3999);
    expect(app.toast).toEqual({ msg: 'hi', undoable: false });
    vi.advanceTimersByTime(1);
    expect(app.toast).toBeNull();
  });
});

describe('AppState.appendImportData', () => {
  it('appends new patterns undoably, fires afterMutate, and keeps prefs', async () => {
    const app = await boot();
    const before = app.library.patterns.length;
    const prefsBefore = JSON.stringify($state.snapshot(app.prefs));
    let synced = 0;
    app.afterMutate = () => synced++;
    const imported = sampleData(); // fresh uids — all new
    const n = app.appendImportData({ ...imported, prefs: { ...app.prefs, dark: true } });
    expect(n).toBe(2);
    expect(app.library.patterns.length).toBe(before + 2);
    expect(app.canUndo).toBe(true);
    expect(synced).toBe(1);
    expect(JSON.stringify($state.snapshot(app.prefs))).toBe(prefsBefore);
    // meta was reconciled for the appended patterns
    for (const p of imported.library.patterns) {
      expect(app.meta[p.id]?.updatedAt).toBeTruthy();
    }
  });
  it('is a no-op (no undo entry, no afterMutate) when every id already exists', async () => {
    const app = await boot();
    let synced = 0;
    app.afterMutate = () => synced++;
    const existing = {
      library: $state.snapshot(app.library),
      progress: $state.snapshot(app.progress),
      prefs: $state.snapshot(app.prefs),
    };
    const n = app.appendImportData(existing);
    expect(n).toBe(0);
    expect(app.canUndo).toBe(false);
    expect(synced).toBe(0);
  });
});

describe('AppState.replaceAllData', () => {
  it('fires afterMutate so a signed-in import syncs promptly', async () => {
    const app = await boot();
    let called = 0;
    app.afterMutate = () => called++;
    app.replaceAllData({ ...sampleData(), prefs: $state.snapshot(app.prefs) });
    expect(called).toBe(1);
  });
});
