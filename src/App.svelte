<script lang="ts">
  import { setContext } from 'svelte';
  import type { AppState } from './lib/state/app.svelte';
  import type { AccountState } from './lib/state/account.svelte';
  import { sendMagicLink, signInWithGoogle } from './lib/auth/auth';
  import Sidebar from './lib/components/Sidebar.svelte';
  import AuthSheet from './lib/components/AuthSheet.svelte';
  import TrackView from './lib/components/TrackView.svelte';
  import EditorView from './lib/components/EditorView.svelte';
  import WizardView from './lib/components/WizardView.svelte';
  import PasteModal from './lib/components/PasteModal.svelte';
  import PrivacyModal from './lib/components/PrivacyModal.svelte';
  import Dialog from './lib/components/Dialog.svelte';
  import Toast from './lib/components/Toast.svelte';

  let { app, account = null }: { app: AppState; account?: AccountState | null } = $props();
  // The AppState instance is injected once at mount and never replaced.
  // svelte-ignore state_referenced_locally
  setContext('app', app);
  // svelte-ignore state_referenced_locally
  setContext('account', account);

  $effect(() => {
    document.documentElement.dataset.theme = app.prefs.dark ? 'dark' : 'light';
    document.documentElement.lang = app.prefs.lang;
  });

  $effect(() => {
    const onOnline = () => account?.requestSync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  });

  $effect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const onChange = () => (app.isWide = mq.matches);
    app.isWide = mq.matches;
    app.sidebarOpen = mq.matches;
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  });

  function onDocClick() {
    if (app.menuFor || app.accountMenu) {
      app.menuFor = null;
      app.accountMenu = false;
    }
  }
</script>

<svelte:document onclick={onDocClick} />

<div class="shell">
  {#if !app.isWide && app.sidebarOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="scrim" onclick={() => (app.sidebarOpen = false)}></div>
  {/if}

  <Sidebar />

  <div class="main">
    {#if app.view === 'track'}
      <TrackView />
    {:else if app.view === 'wizard'}
      <WizardView />
    {:else}
      <EditorView />
    {/if}
  </div>

  {#if app.pasteOpen}
    <PasteModal />
  {/if}

  {#if account?.sheetOpen}
    <AuthSheet
      onGoogle={signInWithGoogle}
      onEmail={sendMagicLink}
      onClose={() => (account.sheetOpen = false)}
    />
  {/if}

  <PrivacyModal />
  <Dialog />

  {#if app.toast}
    <Toast />
  {/if}
</div>

<style>
  .shell {
    display: flex;
    height: 100dvh;
    overflow: hidden;
    background: var(--bg);
    color: var(--ink);
  }
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(35, 38, 52, 0.5);
    z-index: 40;
    animation: fadeIn 0.2s;
  }
  .main {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
</style>
