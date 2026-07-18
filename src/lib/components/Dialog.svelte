<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const d = $derived(app.dialog);

  let value = $state('');
  let inputEl: HTMLInputElement | undefined = $state();
  let confirmEl: HTMLButtonElement | undefined = $state();

  // Seed the input and move focus each time a dialog opens.
  $effect(() => {
    if (!d) return;
    value = d.initial;
    if (d.kind === 'prompt') {
      inputEl?.focus();
      inputEl?.select();
    } else {
      confirmEl?.focus();
    }
  });

  function cancel() {
    if (!d) return;
    app.closeDialog(d.kind === 'confirm' ? false : null);
  }

  function confirm() {
    if (!d) return;
    app.closeDialog(d.kind === 'confirm' ? true : value);
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    } else if (e.key === 'Enter' && d?.kind === 'prompt') {
      e.preventDefault();
      confirm();
    }
  }
</script>

{#if d}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="overlay"
    onclick={cancel}
    onkeydown={onKeydown}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="card" onclick={(e) => e.stopPropagation()}>
      {#if d.title}
        <div class="title">{d.title}</div>
      {/if}
      {#if d.message}
        <div class="message">{d.message}</div>
      {/if}
      {#if d.kind === 'prompt'}
        <input bind:this={inputEl} bind:value placeholder={d.placeholder} />
      {/if}
      <div class="buttons">
        <button class="cancelbtn" onclick={cancel}>{t.cancel}</button>
        {#if d.altLabel}
          <button class="cancelbtn" onclick={() => app.closeDialog('alt')}>{d.altLabel}</button>
        {/if}
        <button bind:this={confirmEl} class="primary" class:danger={d.danger} onclick={confirm}>
          {d.confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(35, 38, 52, 0.55);
    z-index: 90;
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
    max-width: 420px;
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
  .message {
    font-size: 15px;
    color: var(--mut);
    line-height: 1.5;
  }
  input {
    width: 100%;
    margin-top: 12px;
    font-size: 15.5px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  .buttons {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
    margin-top: 16px;
  }
  .cancelbtn {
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
  .cancelbtn:hover {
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
  .primary.danger {
    background: var(--red);
    color: var(--on-red);
    box-shadow: 0 3px 12px var(--red-shadow);
  }
</style>
