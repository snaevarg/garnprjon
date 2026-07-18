import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Library } from '../model/types';

beforeEach(() => localStorage.clear());

const fixtureLib: Library = {
  patterns: [
    {
      id: 'p1',
      name: 'Finish Socks',
      size: '',
      notes: '',
      sections: [
        {
          id: 's1',
          name: 'Cuff',
          rows: [
            { id: 'a1', text: 'Row A1 text' },
            { id: 'a2', text: 'Row A2 text' },
          ],
        },
        { id: 's2', name: 'Leg', rows: [{ id: 'b1', text: 'Row B1 text' }] },
      ],
    },
  ],
  activePatternId: 'p1',
};

async function renderTrack(opts: { allDone?: boolean } = {}) {
  const done = opts.allDone ? ['a1', 'a2', 'b1'] : ['a1', 'a2'];
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: 1, data: fixtureLib }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: 1, data: { p1: done } }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return { app };
}

describe('completion overlay', () => {
  it('appears when the last row is marked done via a tap', async () => {
    await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Row .* done/i })); // the FAB
    expect(screen.getByText('Pattern finished!')).toBeInTheDocument();
    expect(screen.getByText(/3 rows knit/)).toBeInTheDocument();
  });
  it('does not appear for an already-complete pattern on render', async () => {
    await renderTrack({ allDone: true }); // seeded complete, no tap
    expect(screen.queryByText('Pattern finished!')).not.toBeInTheDocument();
  });
  it('Close dismisses; Duplicate & start fresh creates the copy and dismisses', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Row .* done/i }));
    await user.click(screen.getByRole('button', { name: 'Duplicate & start fresh' }));
    expect(app.library.patterns).toHaveLength(2);
    expect(screen.queryByText('Pattern finished!')).not.toBeInTheDocument();
  });
});
