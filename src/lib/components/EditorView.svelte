<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { addSection } from '../model/ops';
  import EditorSection from './EditorSection.svelte';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const pat = $derived(app.activePattern);

  function setMeta(field: 'name' | 'size' | 'notes', value: string) {
    if (!pat) return;
    const pid = pat.id;
    app.mutate(
      (lib) => {
        const p = lib.patterns.find((x) => x.id === pid);
        if (!p) return false;
        p[field] = value;
      },
      { undoable: false },
    );
  }

  function onAddSection() {
    if (!pat) return;
    const pid = pat.id;
    app.mutate((lib) => {
      const i = lib.patterns.findIndex((x) => x.id === pid);
      if (i < 0) return false;
      lib.patterns[i] = addSection(lib.patterns[i], t.newSection);
    });
  }
</script>

<div class="view">
  <div class="header">
    <button class="primary" onclick={() => (app.view = 'track')}>‹ {t.done}</button>
    <div class="title">{t.editPattern}</div>
    {#if app.canUndo}
      <button class="undobtn" onclick={() => app.undo()}>↩ {t.undo}</button>
    {/if}
  </div>

  <div class="scroll">
    <div class="inner">
      {#if pat}
        <div class="metacard">
          <input
            class="namein"
            value={pat.name}
            oninput={(e) => setMeta('name', e.currentTarget.value)}
            placeholder={t.phName}
          />
          <input
            class="sizein"
            value={pat.size}
            oninput={(e) => setMeta('size', e.currentTarget.value)}
            placeholder={t.phSize}
          />
          <textarea
            class="notesin"
            value={pat.notes}
            oninput={(e) => setMeta('notes', e.currentTarget.value)}
            placeholder={t.phNotes}
            rows="2"></textarea>
        </div>

        <div class="actions">
          <button class="primary" onclick={onAddSection}>{t.addSection}</button>
          <button class="pastebtn" onclick={() => (app.pasteOpen = true)}>{t.pasteBtn}</button>
        </div>

        {#each pat.sections as section, si (section.id)}
          <EditorSection {section} {si} patternId={pat.id} sectionCount={pat.sections.length} />
        {/each}
      {:else}
        <div class="empty">
          <div class="emptytitle">{t.noPattern}</div>
          <div class="emptybody">{t.createToStart}</div>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .header {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border-bottom: 2px solid var(--line2);
    padding: 12px 16px;
    display: flex;
    align-items: center;
    gap: 10px;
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
  .title {
    flex: 1;
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 20px;
  }
  .undobtn {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    padding: 9px 14px;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .undobtn:hover {
    border-color: var(--faint);
  }
  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 14px 80px;
  }
  .inner {
    max-width: 680px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .metacard {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-shadow: var(--shadow);
  }
  .namein {
    width: 100%;
    font-size: 20px;
    font-family: Fraunces, serif;
    font-weight: 600;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
  }
  .sizein {
    width: 100%;
    font-size: 15.5px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  .notesin {
    width: 100%;
    font-size: 15.5px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
    resize: vertical;
  }
  .actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  .pastebtn {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    padding: 10px 16px;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .pastebtn:hover {
    border-color: var(--faint);
  }
  .empty {
    text-align: center;
    padding: 60px 20px;
    color: var(--mut);
  }
  .emptytitle {
    font-family: Fraunces, serif;
    font-size: 21px;
    font-weight: 600;
    margin-bottom: 8px;
  }
  .emptybody {
    font-size: 16px;
  }
</style>
