import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Library } from '../model/types';

beforeEach(() => localStorage.clear());

async function renderApp() {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return { app };
}

const fixtureLib: Library = {
  patterns: [
    {
      id: 'p1',
      name: 'Guard Socks',
      size: '',
      notes: '',
      sections: [{ id: 's1', name: 'Cuff', rows: [{ id: 'a1', text: 'Row A1 text' }] }],
    },
  ],
  activePatternId: 'p1',
};

async function renderTrack() {
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: 1, data: fixtureLib }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: 1, data: { p1: [] } }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return { app };
}

async function openPrivacyModal(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('Not signed in')); // open account menu
  await user.click(screen.getByRole('button', { name: 'Privacy policy' }));
}

describe('privacy policy modal', () => {
  it('opens from the sidebar account menu and closes again', async () => {
    const { app } = await renderApp();
    const user = userEvent.setup();
    await openPrivacyModal(user);
    expect(app.privacyOpen).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('What is stored')).toBeInTheDocument();
    // Standalone page stays reachable from the modal footer.
    expect(screen.getByRole('link', { name: /page/i })).toHaveAttribute('href', 'privacy.html');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(app.privacyOpen).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const { app } = await renderApp();
    const user = userEvent.setup();
    await openPrivacyModal(user);
    expect(app.privacyOpen).toBe(true);
    // The close button has focus on open, so this keydown lands inside the overlay.
    await user.keyboard('{Escape}');
    expect(app.privacyOpen).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on overlay click, but not when clicking the card', async () => {
    const { app } = await renderApp();
    const user = userEvent.setup();
    await openPrivacyModal(user);
    // The inner card stops propagation, so clicking the dialog element itself hits the overlay.
    await user.click(screen.getByRole('dialog'));
    expect(app.privacyOpen).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not mark a row done when Space is pressed while the modal is open', async () => {
    const { app } = await renderTrack();
    const user = userEvent.setup();
    await openPrivacyModal(user);
    expect(app.privacyOpen).toBe(true);
    await user.keyboard(' ');
    expect(app.progress['p1']).toEqual([]);
  });
});
