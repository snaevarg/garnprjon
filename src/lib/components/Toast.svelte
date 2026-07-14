<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';

  const app = getContext<AppState>('app');
</script>

{#if app.toast}
  <div class="toast">
    <span class="msg">{app.toast.msg}</span>
    {#if app.toast.undoable}
      <button class="undo" onclick={() => app.undo()}>{app.t.undo}</button>
    {/if}
  </div>
{/if}

<style>
  .toast {
    position: fixed;
    bottom: 100px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 90;
    display: flex;
    gap: 6px;
    align-items: center;
    background: var(--toastbg);
    color: var(--toasttext);
    padding: 12px 12px 12px 18px;
    border-radius: 12px;
    box-shadow: var(--lift);
    animation: toastIn 0.2s;
    max-width: 92vw;
  }
  .msg {
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .undo {
    border: none;
    background: rgba(255, 255, 255, 0.14);
    color: var(--accent);
    border-radius: 9999px;
    padding: 8px 14px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
</style>
