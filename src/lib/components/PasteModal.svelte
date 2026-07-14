<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { parsePaste } from '../model/parse';
  import { fmt } from '../i18n/strings';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);

  function close() {
    app.pasteOpen = false;
  }

  function importPaste() {
    const pat = app.activePattern;
    if (!pat) return;
    const pid = pat.id;
    const secs = parsePaste(app.pasteText || '', t.importedSec);
    if (!secs.length) {
      app.showToast(t.nothingImport, false);
      return;
    }
    app.mutate((lib) => {
      const p = lib.patterns.find((x) => x.id === pid);
      if (!p) return false;
      p.sections.push(...secs);
    });
    app.pasteOpen = false;
    app.pasteText = '';
    const n = secs.reduce((a, s) => a + s.rows.length, 0);
    app.showToast(fmt(t.imported, { s: secs.length, n }), true);
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={close}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card" onclick={(e) => e.stopPropagation()}>
    <div class="title">{t.pasteTitle}</div>
    <div class="hint">{t.pasteHint}</div>
    <textarea
      bind:value={app.pasteText}
      rows="10"
      placeholder={'Cuff:\nCast on 64 sts\nK2, p2 rib to end\nLeg:\nKnit all sts'}></textarea>
    <div class="buttons">
      <button class="cancel" onclick={close}>{t.cancel}</button>
      <button class="primary" onclick={importPaste}>{t.import}</button>
    </div>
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
  textarea {
    width: 100%;
    font-size: 14px;
    padding: 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: ui-monospace, monospace;
    resize: vertical;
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
</style>
