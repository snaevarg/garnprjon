import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { tick } from 'svelte';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Library } from '../model/types';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const fixtureLib: Library = {
  patterns: [
    {
      id: 'p1',
      name: 'Scroll Socks',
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
  await tick();
  return { app };
}

describe('auto-scroll to current row', () => {
  it('scrolls the current row into view on mount', async () => {
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView');
    await renderTrack();
    expect(spy).toHaveBeenCalled();
    const el = spy.mock.contexts.at(-1) as HTMLElement;
    expect(el.getAttribute('data-row-id')).toBe('a1');
  });
  it('scrolls again when the current row advances', async () => {
    const spy = vi.spyOn(Element.prototype, 'scrollIntoView');
    await renderTrack();
    const before = spy.mock.calls.length;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Row 1 done/i }));
    await tick();
    expect(spy.mock.calls.length).toBeGreaterThan(before);
    const el = spy.mock.contexts.at(-1) as HTMLElement;
    expect(el.getAttribute('data-row-id')).toBe('a2');
  });
});
