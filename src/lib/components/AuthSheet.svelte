<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { fmt } from '../i18n/strings';

  let {
    onGoogle,
    onEmail,
    onClose,
  }: {
    onGoogle: () => Promise<void>;
    onEmail: (email: string) => Promise<void>;
    onClose: () => void;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  let email = $state('');
  let sentTo = $state<string | null>(null);
  let busy = $state(false);

  async function google() {
    try {
      await onGoogle(); // redirects away on success
    } catch {
      app.showToast(t.authFailed, false);
    }
  }
  async function send(e: Event) {
    e.preventDefault();
    const addr = email.trim();
    if (!addr || busy) return;
    busy = true;
    try {
      await onEmail(addr);
      sentTo = addr;
    } catch {
      app.showToast(t.authFailed, false);
    } finally {
      busy = false;
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={onClose}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card" onclick={(e) => e.stopPropagation()}>
    <div class="title">{t.signInTitle}</div>
    <div class="hint">{t.signInSub}</div>
    {#if sentTo}
      <div class="sent">{fmt(t.linkSent, { email: sentTo })}</div>
      <div class="buttons"><button class="cancel" onclick={onClose}>{t.close}</button></div>
    {:else}
      <button class="primary full" onclick={google}>{t.googleBtn}</button>
      <div class="hint sep">{t.emailLabel}</div>
      <form onsubmit={send}>
        <input type="email" bind:value={email} placeholder={t.phEmail} required />
        <div class="buttons">
          <button type="button" class="cancel" onclick={onClose}>{t.cancel}</button>
          <button type="submit" class="primary" disabled={busy}>{t.sendLink}</button>
        </div>
      </form>
    {/if}
    <a class="privacy" href="privacy.html" target="_blank" rel="noreferrer">{t.privacyPolicy}</a>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(35, 38, 52, 0.55);
    z-index: 80;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    animation: fadeIn 0.15s;
  }
  .card {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    width: 100%;
    max-width: 520px;
    padding: 20px;
    box-shadow: var(--lift);
  }
  .title {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 20px;
    margin-bottom: 6px;
    color: var(--ink);
  }
  .hint {
    font-size: 14px;
    color: var(--mut);
    margin-bottom: 12px;
    line-height: 1.5;
  }
  .buttons {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 14px;
  }
  .cancel {
    border: 2px solid var(--line);
    background: transparent;
    border-radius: 12px;
    padding: 10px 16px;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--mut);
    cursor: pointer;
    font-family: inherit;
  }
  .cancel:hover {
    border-color: var(--faint);
  }
  .primary {
    border: none;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 12px;
    padding: 10px 18px;
    font-size: 14.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    box-shadow: 0 3px 12px var(--accent-shadow);
  }
  .full {
    width: 100%;
  }
  .sep {
    margin-top: 14px;
  }
  .sent {
    font-size: 15.5px;
    color: var(--ink);
    padding: 12px 0;
  }
  input[type='email'] {
    width: 100%;
    font-size: 15.5px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  .privacy {
    display: block;
    margin-top: 12px;
    font-size: 13px;
    color: var(--mut);
    text-align: center;
  }
</style>
