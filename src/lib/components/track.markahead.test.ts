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
      name: 'Ahead Socks',
      size: '',
      notes: '',
      sections: [
        {
          id: 's1',
          name: 'Cuff',
          rows: [
            { id: 'a1', text: 'Row A1 text' },
            { id: 'a2', text: 'Row A2 text' },
            { id: 'a3', text: 'Row A3 text' },
          ],
        },
        { id: 's2', name: 'Leg', rows: [{ id: 'b1', text: 'Row B1 text' }] },
      ],
    },
  ],
  activePatternId: 'p1',
};

async function renderTrack(done: string[] = []) {
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: 1, data: fixtureLib }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: 1, data: { p1: done } }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return { app };
}

describe('mark ahead', () => {
  it('a jump of 2 rows marks instantly without a dialog', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /2.*Row A2 text/i }));
    expect(app.progress['p1']).toEqual(['a1', 'a2']);
    expect(app.dialog).toBeNull();
    expect(app.canUndo).toBe(true);
  });
  it('a jump of 3+ rows confirms first, then marks through the target', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Leg/i })); // expand future section
    await user.click(screen.getByRole('button', { name: /1.*Row B1 text/i }));
    expect(screen.getByText(/4 rows will be marked/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mark done' }));
    expect(app.progress['p1']).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(app.canUndo).toBe(true);
  });
  it('cancelling the dialog changes nothing', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Leg/i }));
    await user.click(screen.getByRole('button', { name: /1.*Row B1 text/i }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(app.progress['p1']).toEqual([]);
  });
});
