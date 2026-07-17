<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';

  let {
    label, // string — heading above the list (e.g. t.typeRows)
    rows, // string[] — current entries (parent-owned)
    onAdd, // (text: string) => void
    onRemove, // (index: number) => void
  }: {
    label: string;
    rows: string[];
    onAdd: (t: string) => void;
    onRemove: (i: number) => void;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);

  let text = $state('');
  let inputEl: HTMLInputElement | undefined = $state();

  // The <form> wrapper makes the mobile keyboard's Enter/Go key add the row.
  function submit(e: SubmitEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    onAdd(v);
    text = '';
    inputEl?.focus();
  }
</script>

<div class="entry">
  <div class="label">{label}</div>
  {#if rows.length}
    <div class="list">
      {#each rows as row, i (i)}
        <div class="rowline">
          <span class="num">{i + 1}</span>
          <span class="text">{row}</span>
          <button class="remove" title={t.delRow} onclick={() => onRemove(i)}>✕</button>
        </div>
      {/each}
    </div>
  {/if}
  <form class="addform" onsubmit={submit}>
    <input bind:this={inputEl} bind:value={text} placeholder={t.phRow} />
    <button type="submit" class="addbtn" aria-label={t.addRow}>＋</button>
  </form>
</div>

<style>
  .entry {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .label {
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
  }
  .list {
    display: flex;
    flex-direction: column;
  }
  .rowline {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 4px 0;
    border-bottom: 1px solid var(--line2);
  }
  .num {
    min-width: 32px;
    height: 24px;
    border-radius: 9999px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    background: var(--track);
    color: var(--mut);
  }
  .text {
    flex: 1;
    min-width: 0;
    font-size: 16px;
    line-height: 1.4;
    color: var(--ink);
    overflow-wrap: anywhere;
  }
  .remove {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 10px;
    cursor: pointer;
    color: var(--mut);
    font-size: 14px;
    padding: 0;
    font-family: inherit;
  }
  .addform {
    display: flex;
    gap: 8px;
  }
  .addform input {
    flex: 1;
    min-width: 0;
    font-size: 16px;
    padding: 11px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  .addbtn {
    width: 46px;
    flex-shrink: 0;
    border: 2px dashed var(--dash);
    background: transparent;
    border-radius: 12px;
    font-size: 18px;
    font-weight: 700;
    color: var(--mut);
    cursor: pointer;
    font-family: inherit;
  }
  .addbtn:hover {
    background: var(--mantle);
  }
</style>
