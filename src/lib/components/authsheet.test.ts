import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import AuthSheet from './AuthSheet.svelte';
import { AppState } from '../state/app.svelte';
import { LocalStorageAdapter } from '../storage/local';

beforeEach(() => localStorage.clear());

async function renderSheet(
  overrides: Partial<{
    onGoogle: () => Promise<void>;
    onEmail: (email: string) => Promise<void>;
    onClose: () => void;
  }> = {},
) {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(AuthSheet, {
    props: {
      onGoogle: overrides.onGoogle ?? vi.fn(async () => {}),
      onEmail: overrides.onEmail ?? vi.fn(async () => {}),
      onClose: overrides.onClose ?? vi.fn(),
    },
    context: new Map([['app', app]]),
  });
  return { app };
}

describe('AuthSheet', () => {
  it('sends a magic link and shows the sent state', async () => {
    const onEmail = vi.fn(async () => {});
    await renderSheet({ onEmail });
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('you@example.com'), 'a@b.is');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));
    expect(onEmail).toHaveBeenCalledWith('a@b.is');
    expect(screen.getByText(/check your inbox at a@b\.is/)).toBeInTheDocument();
  });
  it('shows an error toast message on failure and stays open', async () => {
    const onEmail = vi.fn(async () => {
      throw new Error('nope');
    });
    const { app } = await renderSheet({ onEmail });
    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('you@example.com'), 'a@b.is');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));
    expect(app.toast?.msg).toBe('Sign-in failed. Please try again.');
  });
  it('has a Google button and a privacy link', async () => {
    await renderSheet();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeInTheDocument();
  });
});
