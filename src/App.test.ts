import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';

async function boot() {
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
    await user.click(screen.getByRole('button', { name: /row 19 done/i })); // seed: leg row 19 is current
    expect(app.activeDone.size).toBe(before + 1);
    await user.click(screen.getAllByRole('button', { name: /^undo$/i })[0]);
    expect(app.activeDone.size).toBe(before);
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
});
