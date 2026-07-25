import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';
import { SCHEMA_VERSION } from './lib/storage/adapter';
import { sampleData } from './lib/model/fixtures';

async function boot() {
  // Pre-populate with sample data so tests have patterns to work with
  const { library, progress } = sampleData();
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: SCHEMA_VERSION, data: library }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: SCHEMA_VERSION, data: progress }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return app;
}
beforeEach(() => localStorage.clear());

describe('app shell', () => {
  it('renders seed patterns in the sidebar', async () => {
    await boot();
    // "Winter Socks" is the active pattern, so it also appears in the tracking header.
    expect(screen.getAllByText('Winter Socks').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Chunky Ribbed Beanie')).toBeInTheDocument();
  });

  it('FAB advances the current row and undo reverts it', async () => {
    const app = await boot();
    const user = userEvent.setup();
    const before = app.activeDone.size;
    await user.click(screen.getByRole('button', { name: /row 2 done/i })); // fixture: cuff row 2 is current
    expect(app.activeDone.size).toBe(before + 1);
    await user.click(screen.getAllByRole('button', { name: /^undo$/i })[0]);
    expect(app.activeDone.size).toBe(before);
  });

  it('spacebar marks the current row done', async () => {
    const app = await boot();
    const user = userEvent.setup();
    const before = app.activeDone.size;
    await user.keyboard(' ');
    expect(app.activeDone.size).toBe(before + 1);
  });

  it('spacebar is inert while a dialog is open', async () => {
    const app = await boot();
    const user = userEvent.setup();
    const before = app.activeDone.size;
    const pending = app.confirm('open');
    await user.keyboard(' ');
    expect(app.activeDone.size).toBe(before);
    app.closeDialog(false);
    await pending;
  });

  it('deleting a pattern goes through the styled dialog', async () => {
    const app = await boot();
    const user = userEvent.setup();
    const count = app.library.patterns.length;
    await user.click(screen.getAllByRole('button', { name: '⋯' })[0]);
    await user.click(screen.getByRole('button', { name: /^delete$/i })); // menu item
    // Styled dialog replaces window.confirm; cancel first, then confirm.
    expect(screen.getByText(/delete “winter socks”\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(app.library.patterns.length).toBe(count);
    await user.click(screen.getAllByRole('button', { name: '⋯' })[0]);
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('dialog').querySelector('.primary') as HTMLElement);
    expect(app.library.patterns.length).toBe(count - 1);
    expect(app.dialog).toBeNull();
  });

  it('editor round-trips a pattern rename', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const nameInput = screen.getByPlaceholderText('Pattern name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Summer Socks');
    await user.click(screen.getByRole('button', { name: /done/i }));
    expect(app.activePattern?.name).toBe('Summer Socks');
    expect(screen.getByRole('heading', { name: 'Summer Socks' })).toBeInTheDocument();
  });
  it('renders a section note in the tracking view', async () => {
    const app = await boot();
    app.mutate((lib) => {
      lib.patterns[0].sections[1].note = 'switch to 3mm needles';
    });
    expect(await screen.findByText('switch to 3mm needles')).toBeInTheDocument();
  });
});
