import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from '../../App.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';

beforeEach(() => localStorage.clear());

async function renderApp() {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return { app };
}

describe('privacy policy modal', () => {
  it('opens from the sidebar account menu and closes again', async () => {
    const { app } = await renderApp();
    const user = userEvent.setup();
    await user.click(screen.getByText('Not signed in')); // open account menu
    await user.click(screen.getByRole('button', { name: 'Privacy policy' }));
    expect(app.privacyOpen).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('What is stored')).toBeInTheDocument();
    // Standalone page stays reachable from the modal footer.
    expect(screen.getByRole('link', { name: /page/i })).toHaveAttribute('href', 'privacy.html');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(app.privacyOpen).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
