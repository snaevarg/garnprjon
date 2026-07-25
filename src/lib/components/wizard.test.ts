import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import { SCHEMA_VERSION } from '../storage/adapter';
import { initialWizard } from '../wizard/types';
import { sampleData } from '../model/fixtures';

beforeEach(() => localStorage.clear());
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

describe('wizard', () => {
  it('guided path creates a pattern and lands in the tracker', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /walk me through it/i }));
    await user.type(screen.getByPlaceholderText('Pattern name'), 'Test Mittens');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.type(screen.getByPlaceholderText('Section name'), 'Cuff');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /unique rows/i }));
    const rowIn = screen.getByPlaceholderText('Row instructions');
    await user.type(rowIn, 'Cast on 40 sts{enter}');
    await user.type(rowIn, 'K2, p2 rib{enter}');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // skip note
    await user.click(screen.getByRole('button', { name: /finish/i }));
    expect(screen.getByText('Cast on 40 sts')).toBeInTheDocument(); // review shows expanded rows
    // Review edits must work on the wizard's reactive draft ($state proxy),
    // not just on the plain objects the component tests pass in.
    await user.click(screen.getByText('K2, p2 rib'));
    await user.click(screen.getByRole('button', { name: /edit row/i }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'K1, p1 rib');
    await user.click(within(dialog).getByRole('button', { name: /^ok$/i }));
    expect(screen.getByText('K1, p1 rib')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.map((p) => p.name)).toContain('Test Mittens');
    expect(app.view).toBe('track');
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull(); // draft cleared
  });

  it('repeat shape expands to individual trackable rows in review', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /walk me through it/i }));
    await user.type(screen.getByPlaceholderText('Pattern name'), 'Rib Scarf');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.type(screen.getByPlaceholderText('Section name'), 'Body');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /repeated rows/i }));
    await user.type(screen.getByPlaceholderText('Row instructions'), 'K2 p2{enter}');
    const count = screen.getByRole('spinbutton');
    await user.clear(count);
    await user.type(count, '3');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    await user.click(screen.getByRole('button', { name: /^continue$/i })); // skip note
    await user.click(screen.getByRole('button', { name: /finish/i }));
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.find((p) => p.name === 'Rib Scarf')!.sections[0].rows).toHaveLength(
      3,
    );
  });

  it('paste path parses into review', async () => {
    const app = await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /paste the whole pattern/i }));
    await user.type(screen.getByRole('textbox'), 'Cuff:\nCast on 64 sts\nK2, p2 rib');
    await user.click(screen.getByRole('button', { name: /^continue$/i }));
    expect(screen.getByText('Cast on 64 sts')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save pattern/i }));
    expect(app.library.patterns.at(-1)!.sections[0].name).toBe('Cuff');
  });

  it('offers resume for a stored draft and restores its data', async () => {
    const draft = {
      ...initialWizard(),
      screen: 'basics' as const,
      basics: { name: 'Half Sock', size: '', notes: '' },
    };
    localStorage.setItem('garnprjon.wizardDraft', JSON.stringify({ v: 1, data: draft }));
    await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /continue where i left off/i }));
    expect(screen.getByPlaceholderText('Pattern name')).toHaveValue('Half Sock');
  });

  it('discarding a draft clears storage and starts at the entry screen', async () => {
    localStorage.setItem(
      'garnprjon.wizardDraft',
      JSON.stringify({ v: 1, data: { ...initialWizard(), screen: 'basics' as const } }),
    );
    await boot();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /new pattern/i }));
    await user.click(await screen.findByRole('button', { name: /discard and start fresh/i }));
    expect(screen.getByRole('button', { name: /walk me through it/i })).toBeInTheDocument();
    expect(localStorage.getItem('garnprjon.wizardDraft')).toBeNull();
  });
});
