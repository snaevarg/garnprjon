<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { PRIVACY } from '../i18n/strings';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const sections = $derived(PRIVACY[app.prefs.lang]);

  let closeEl: HTMLButtonElement | undefined = $state();

  $effect(() => {
    if (app.privacyOpen) closeEl?.focus();
  });

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      app.privacyOpen = false;
    }
  }
</script>

{#if app.privacyOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="overlay"
    onclick={() => (app.privacyOpen = false)}
    onkeydown={onKeydown}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="card" onclick={(e) => e.stopPropagation()}>
      <div class="title">{t.privacyPolicy}</div>
      <div class="body">
        {#each sections as s (s.heading)}
          <h3>{s.heading}</h3>
          <p>{s.body}</p>
        {/each}
      </div>
      <div class="buttons">
        <a class="pagelink" href="privacy.html" target="_blank" rel="noreferrer">{t.privacyPage}</a>
        <button bind:this={closeEl} class="primary" onclick={() => (app.privacyOpen = false)}>
          {t.close}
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
    max-width: 480px;
    max-height: 85dvh;
    display: flex;
    flex-direction: column;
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
  .body {
    overflow-y: auto;
    min-height: 0;
  }
  .body h3 {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 16px;
    color: var(--ink);
    margin: 14px 0 4px;
  }
  .body p {
    font-size: 14.5px;
    color: var(--mut);
    line-height: 1.5;
    margin: 0;
  }
  .buttons {
    display: flex;
    gap: 10px;
    justify-content: space-between;
    align-items: center;
    margin-top: 16px;
  }
  .pagelink {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--mut);
    text-decoration: none;
  }
  .pagelink:hover {
    color: var(--ink);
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
</style>
