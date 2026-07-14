import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';

async function boot() {
  const app = new AppState(new LocalStorageAdapter());
  await app.init();
  render(App, { props: { app } });
  return app;
}
beforeEach(() => localStorage.clear());

describe('app shell', () => {
  it('renders seed patterns in the sidebar', async () => {
    await boot();
    expect(screen.getByText('Winter Socks')).toBeInTheDocument();
    expect(screen.getByText('Chunky Ribbed Beanie')).toBeInTheDocument();
  });
});
