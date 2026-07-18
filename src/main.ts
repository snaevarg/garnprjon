import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { AccountState } from './lib/state/account.svelte';
import { LocalStorageAdapter } from './lib/storage/local';
import { authAvailable, supabase } from './lib/auth/client';
import * as auth from './lib/auth/auth';
import { deleteAccount, fetchTier } from './lib/auth/api';
import { supabaseTransport } from './lib/sync/supabaseTransport';

const app = new AppState(new LocalStorageAdapter());
await app.init();

const account = authAvailable
  ? new AccountState(app, {
      auth: { onSession: auth.onSession, signOut: auth.signOut },
      transportFor: (userId) => supabaseTransport(supabase!, userId),
      fetchTier: (userId) => fetchTier(supabase!, userId),
      deleteAccount: () => deleteAccount(supabase!),
      online: () => navigator.onLine,
      now: () => new Date().toISOString(),
    })
  : null;
account?.start();

mount(App, { target: document.getElementById('app')!, props: { app, account } });
