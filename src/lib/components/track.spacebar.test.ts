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
      name: 'Space Socks',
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

describe('spacebar row marking', () => {
  it('marks the current row done', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.keyboard(' ');
    expect(app.progress['p1']).toEqual(['a1']);
  });
  it('still marks the current row after a mouse click on a section header', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Cuff/i }));
    // The click must not leave focus on the header button — a focused button
    // swallows the spacebar (and would natively re-toggle the section).
    expect(document.activeElement?.closest('button')).toBeNull();
    await user.keyboard(' ');
    expect(app.progress['p1']).toEqual(['a1']);
  });
});
