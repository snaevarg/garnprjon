import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import Sidebar from './Sidebar.svelte';
import { AppState } from '../state/app.svelte';
import type { AccountState } from '../state/account.svelte';
import { LocalStorageAdapter } from '../storage/local';
import type { Library, MetaMap, Pattern } from '../model/types';

beforeEach(() => localStorage.clear());

const mkPattern = (id: string, name: string): Pattern => ({
  id,
  name,
  size: '',
  notes: '',
  sections: [{ id: `${id}-s`, name: 'Cuff', rows: [{ id: `${id}-r1`, text: 'k' }] }],
});

function makeFakeAccount(over: Partial<AccountState> = {}): AccountState {
  return {
    session: null,
    tier: 'anonymous',
    syncStatus: 'idle',
    overLimit: [],
    sheetOpen: false,
    importOfferPending: false,
    importDevicePatterns: vi.fn(),
    signOutFlow: vi.fn(async () => {}),
    deleteAccountFlow: vi.fn(async () => {}),
    ...over,
  } as unknown as AccountState;
}

async function renderSidebar(opts: {
  account: AccountState | null;
  patterns?: number;
  localOnly?: boolean;
}) {
  const n = opts.patterns ?? 1;
  const patterns = Array.from({ length: n }, (_, i) => mkPattern(`p${i}`, `Pattern ${i}`));
  const lib: Library = { patterns, activePatternId: patterns[0]?.id ?? null };
  const meta: MetaMap = opts.localOnly
    ? { [patterns[0].id]: { updatedAt: 'T0', localOnly: true } }
    : {};
  localStorage.setItem('garnprjon.library', JSON.stringify({ v: 1, data: lib }));
  localStorage.setItem('garnprjon.progress', JSON.stringify({ v: 1, data: {} }));
  localStorage.setItem('garnprjon.meta', JSON.stringify({ v: 1, data: meta }));
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  app.sidebarOpen = true;
  render(Sidebar, {
    context: new Map<string, unknown>([
      ['app', app],
      ['account', opts.account],
    ]),
  });
  return { app, user: userEvent.setup() };
}

describe('account corner', () => {
  it('signed out with auth available: shows Sign in row; menu has local-storage note', async () => {
    const { user } = await renderSidebar({ account: makeFakeAccount({ session: null }) });
    expect(screen.getByText('Not signed in')).toBeInTheDocument();
    await user.click(screen.getByText('Not signed in'));
    expect(screen.getByText(/live only in this browser/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
  it('auth unavailable (no env): no sign-in button, note still present', async () => {
    const { user } = await renderSidebar({ account: null });
    await user.click(screen.getByText('Not signed in'));
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export data' })).toBeInTheDocument();
  });
  it('signed in: email, plan, sync status, sign out and delete entries', async () => {
    const { user } = await renderSidebar({
      account: makeFakeAccount({
        session: { userId: 'u1', email: 'a@b.is' },
        tier: 'free',
        syncStatus: 'idle',
      }),
    });
    await user.click(screen.getByText('a@b.is'));
    expect(screen.getByText('Synced ✓')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument();
  });
  it('hint card shows for anonymous users with 2+ patterns and dismisses into prefs', async () => {
    const { app, user } = await renderSidebar({ account: null, patterns: 2 });
    expect(screen.getByText('Knitting on more than one device?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(app.prefs.hintAccountDismissed).toBe(true);
    expect(screen.queryByText('Knitting on more than one device?')).not.toBeInTheDocument();
  });
  it('device-only badge renders for localOnly patterns', async () => {
    await renderSidebar({ account: null, patterns: 1, localOnly: true });
    expect(screen.getByText('Device only')).toBeInTheDocument();
  });
});
