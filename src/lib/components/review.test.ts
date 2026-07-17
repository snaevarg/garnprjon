import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import PatternReview from './PatternReview.svelte';
import Dialog from './Dialog.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Pattern } from '../model/types';

// Harness: PatternReview + Dialog need the 'app' context (i18n + prompt service).
// @testing-library/svelte supports passing a context Map directly.
beforeEach(() => localStorage.clear());

const fixture = (): Pattern => ({
  id: 'p1',
  name: 'Socks',
  size: '',
  notes: '',
  sections: [
    {
      id: 's1',
      name: 'Cuff',
      rows: [
        { id: 'r1', text: 'Cast on 64' },
        { id: 'r2', text: 'K2 p2' },
      ],
    },
    { id: 's2', name: 'Leg', note: 'switch to 3mm', rows: [{ id: 'r3', text: 'Knit' }] },
  ],
});

async function harness(pattern: Pattern) {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  const changes: Pattern[] = [];
  let saved = 0;
  const context = new Map([['app', app]]);
  render(PatternReview, {
    props: {
      pattern,
      onChange: (p: Pattern) => changes.push(p),
      onSave: () => saved++,
      saveLabel: 'Save pattern',
    },
    context,
  });
  render(Dialog, { context }); // dialogs render from app.dialog state
  return { app, changes, saved: () => saved };
}

describe('PatternReview', () => {
  it('renders every row expanded with numbers, notes, and counts', async () => {
    await harness(fixture());
    expect(screen.getByText('Cast on 64')).toBeInTheDocument();
    expect(screen.getByText('switch to 3mm')).toBeInTheDocument();
    expect(screen.getByText(/2\s*rows/i)).toBeInTheDocument();
  });

  it('edits a row through the prompt dialog and emits a new Pattern', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    await user.click(screen.getByText('K2 p2'));
    await user.click(screen.getByRole('button', { name: /edit row/i }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'K1 p1 rib');
    await user.click(within(dialog).getByRole('button', { name: /^ok$/i }));
    expect(changes.at(-1)!.sections[0].rows[1].text).toBe('K1 p1 rib');
  });

  it('splits a section at a row', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    await user.click(screen.getByText('K2 p2'));
    await user.click(screen.getByRole('button', { name: /split section here/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /apply/i }));
    const next = changes.at(-1)!;
    expect(next.sections).toHaveLength(3);
    expect(next.sections[1].rows.map((r) => r.text)).toEqual(['K2 p2']);
  });

  it('applies the repeat tool and clears its inputs', async () => {
    const { changes } = await harness(fixture());
    const user = userEvent.setup();
    const cuff = screen.getByText('Cuff').closest('.card') as HTMLElement;
    const nums = within(cuff).getAllByRole('spinbutton');
    await user.type(nums[0], '1');
    await user.type(nums[1], '2');
    await user.type(nums[2], '2');
    await user.click(within(cuff).getByRole('button', { name: /apply/i }));
    expect(changes.at(-1)!.sections[0].rows).toHaveLength(6);
    expect(nums[0]).toHaveValue(null);
  });

  it('save button fires onSave', async () => {
    const h = await harness(fixture());
    await userEvent.setup().click(screen.getByRole('button', { name: /save pattern/i }));
    expect(h.saved()).toBe(1);
  });
});
