<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import type { Pattern } from '../model/types';
  import {
    addRow,
    deleteRow,
    deleteSection,
    mergeSectionWithNext,
    repeatRows,
    setRowText,
    splitSection,
  } from '../model/ops';
  import { fmt } from '../i18n/strings';

  let {
    pattern, // Pattern — the draft to review; render purely from this prop
    onChange, // (p: Pattern) => void — every edit emits a NEW Pattern
    onSave, // () => void — the sticky save button
    saveLabel, // string — button label (wizard passes t.savePattern)
  }: {
    pattern: Pattern;
    onChange: (p: Pattern) => void;
    onSave: () => void;
    saveLabel: string;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  let selected = $state<{ si: number; ri: number } | null>(null); // row with open action bar
  let menuFor = $state<string | null>(null); // section id whose ⋯ menu is open
  // Per-section repeat-tool inputs, keyed by section id (cleared on apply):
  let repeatInputs = $state<Record<string, { x: string; y: string; n: string }>>({});

  /** Apply a pure op; emit the result through onChange. Null/no-op results are
   * ignored. The prop may be a $state proxy (the wizard's draft), which
   * structuredClone-based ops cannot clone — snapshot to a plain object first. */
  function apply(fn: (p: Pattern) => Pattern | null): boolean {
    const plain = $state.snapshot(pattern) as Pattern;
    const next = fn(plain);
    if (next === null || next === plain) return false;
    onChange(next);
    return true;
  }

  function setMeta(field: 'name' | 'size' | 'notes', value: string) {
    apply((p) => ({ ...structuredClone(p), [field]: value }));
  }

  function toggleRow(si: number, ri: number) {
    selected = selected?.si === si && selected?.ri === ri ? null : { si, ri };
  }

  function toggleMenu(id: string) {
    menuFor = menuFor === id ? null : id;
  }

  async function renameSection(si: number) {
    const name = await app.prompt('', pattern.sections[si].name, {
      title: t.rename,
      confirmLabel: t.rename,
      placeholder: t.phSection,
    });
    if (name?.trim())
      apply((p) => {
        const q = structuredClone(p);
        q.sections[si].name = name.trim();
        return q;
      });
  }

  async function editNote(si: number) {
    const note = await app.prompt('', pattern.sections[si].note ?? '', {
      title: t.editNote,
      confirmLabel: t.ok,
      placeholder: t.phSectionNote,
    });
    if (note === null) return;
    apply((p) => {
      const q = structuredClone(p);
      if (note.trim()) q.sections[si].note = note.trim();
      else delete q.sections[si].note;
      return q;
    });
  }

  async function editRow(si: number, ri: number) {
    const text = await app.prompt('', pattern.sections[si].rows[ri].text, {
      title: t.editRowText,
      confirmLabel: t.ok,
      placeholder: t.phRow,
    });
    if (text !== null && text.trim()) apply((p) => setRowText(p, si, ri, text.trim()));
    selected = null;
  }

  async function splitAt(si: number, ri: number) {
    const name = await app.prompt(t.newSectionName, t.newSection, {
      title: t.splitHere,
      confirmLabel: t.apply,
      placeholder: t.phSection,
    });
    if (name?.trim()) apply((p) => splitSection(p, si, ri, name.trim()));
    selected = null;
  }

  function removeRow(si: number, ri: number) {
    // No confirm — review is pre-save scratch; mistakes are re-editable.
    apply((p) => deleteRow(p, si, ri));
    selected = null;
  }

  async function addRowTo(si: number) {
    const text = await app.prompt('', '', {
      title: t.addRow,
      confirmLabel: t.ok,
      placeholder: t.phRow,
    });
    if (text?.trim())
      apply((p) => {
        const q = addRow(p, si);
        return setRowText(q, si, q.sections[si].rows.length - 1, text.trim());
      });
  }

  function applyRepeat(si: number, secId: string) {
    const inp = repeatInputs[secId] ?? { x: '', y: '', n: '' };
    const ok = apply((p) =>
      repeatRows(p, si, parseInt(inp.x, 10), parseInt(inp.y, 10), parseInt(inp.n, 10)),
    );
    if (!ok) {
      app.showToast(t.invalidRange, false);
      return;
    }
    repeatInputs = { ...repeatInputs, [secId]: { x: '', y: '', n: '' } };
  }

  async function removeSection(si: number) {
    const s = pattern.sections[si];
    if (s.rows.length) {
      const ok = await app.confirm(fmt(t.confirmDelSec, { name: s.name, n: s.rows.length }), {
        title: t.delete,
        confirmLabel: t.delete,
        danger: true,
      });
      if (!ok) return;
    }
    apply((p) => deleteSection(p, si));
  }
</script>

<svelte:document onclick={() => (menuFor = null)} />

<div class="review">
  <div class="hint">{t.reviewHint}</div>

  <div class="metacard">
    <input
      class="namein"
      value={pattern.name}
      oninput={(e) => setMeta('name', e.currentTarget.value)}
      placeholder={t.phName}
    />
    <input
      class="sizein"
      value={pattern.size}
      oninput={(e) => setMeta('size', e.currentTarget.value)}
      placeholder={t.phSize}
    />
    <textarea
      class="notesin"
      value={pattern.notes}
      oninput={(e) => setMeta('notes', e.currentTarget.value)}
      placeholder={t.phNotes}
      rows="2"></textarea>
  </div>

  {#each pattern.sections as section, si (section.id)}
    <div class="card">
      <div class="sechead">
        <div class="secname">{section.name}</div>
        <div class="seclabel">{section.rows.length} {t.rows}</div>
        <button class="dots" onclick={(e) => (e.stopPropagation(), toggleMenu(section.id))}
          >⋯</button
        >
        {#if menuFor === section.id}
          <div class="menu">
            <button class="menuitem" onclick={() => renameSection(si)}>{t.rename}</button>
            <button class="menuitem" onclick={() => editNote(si)}>{t.editNote}</button>
            {#if si < pattern.sections.length - 1}
              <button class="menuitem" onclick={() => apply((p) => mergeSectionWithNext(p, si))}
                >{t.mergeNext}</button
              >
            {/if}
            <button class="menuitem danger" onclick={() => removeSection(si)}>{t.delete}</button>
          </div>
        {/if}
      </div>
      {#if section.note}
        <div class="secnote">{section.note}</div>
      {/if}

      <div class="rows">
        {#each section.rows as row, ri (row.id)}
          <button
            class="row"
            class:sel={selected?.si === si && selected?.ri === ri}
            onclick={() => toggleRow(si, ri)}
          >
            <span class="num">{ri + 1}</span>
            <span class="text">{row.text}</span>
          </button>
          {#if selected?.si === si && selected?.ri === ri}
            <div class="actionbar">
              <button class="action" onclick={() => editRow(si, ri)}>✏ {t.editRowText}</button>
              {#if ri >= 1}
                <button class="action" onclick={() => splitAt(si, ri)}>✂ {t.splitHere}</button>
              {/if}
              <button class="action danger" onclick={() => removeRow(si, ri)}>✕ {t.delete}</button>
            </div>
          {/if}
        {/each}
      </div>

      <div class="secfoot">
        <button class="addrow" onclick={() => addRowTo(si)}>{t.addRow}</button>
        <div class="repeat">
          <span>{t.repeatRows}</span>
          <input
            type="number"
            min="1"
            value={repeatInputs[section.id]?.x ?? ''}
            oninput={(e) =>
              (repeatInputs[section.id] = {
                ...(repeatInputs[section.id] ?? { x: '', y: '', n: '' }),
                x: e.currentTarget.value,
              })}
          />
          <span>–</span>
          <input
            type="number"
            min="1"
            value={repeatInputs[section.id]?.y ?? ''}
            oninput={(e) =>
              (repeatInputs[section.id] = {
                ...(repeatInputs[section.id] ?? { x: '', y: '', n: '' }),
                y: e.currentTarget.value,
              })}
          />
          <input
            type="number"
            min="1"
            placeholder="N"
            value={repeatInputs[section.id]?.n ?? ''}
            oninput={(e) =>
              (repeatInputs[section.id] = {
                ...(repeatInputs[section.id] ?? { x: '', y: '', n: '' }),
                n: e.currentTarget.value,
              })}
          />
          <span>{t.times}</span>
          <button class="applybtn" onclick={() => applyRepeat(si, section.id)}>{t.apply}</button>
        </div>
      </div>
    </div>
  {/each}

  <div class="savebar">
    <button class="primary save" onclick={onSave}>✓ {saveLabel}</button>
  </div>
</div>

<style>
  .review {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .hint {
    font-size: 14px;
    color: var(--mut);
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
  .sizein,
  .notesin {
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
    resize: vertical;
  }
  .card {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    box-shadow: var(--shadow);
    overflow: visible;
  }
  .sechead {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px 0;
  }
  .secname {
    flex: 1;
    min-width: 0;
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 18.5px;
    color: var(--ink);
  }
  .seclabel {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--mut);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .dots {
    border: none;
    background: transparent;
    color: var(--mut);
    font-size: 18px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 8px;
  }
  .dots:hover {
    background: var(--mantle);
  }
  .menu {
    position: absolute;
    right: 10px;
    top: 44px;
    z-index: 60;
    background: var(--card);
    border: 2px solid var(--line);
    border-radius: 12px;
    box-shadow: var(--lift);
    overflow: hidden;
    min-width: 150px;
  }
  .menuitem {
    display: block;
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
    padding: 11px 16px;
    font-size: 15px;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .menuitem:hover {
    background: var(--mantle);
  }
  .menuitem.danger {
    color: var(--red);
  }
  .secnote {
    font-size: 13.5px;
    color: var(--mut);
    font-style: italic;
    margin: 6px 16px 0;
    white-space: pre-line;
    text-align: left;
  }
  .rows {
    border-top: 1px solid var(--line2);
    margin-top: 12px;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: 100%;
    text-align: left;
    padding: 14px 16px;
    min-height: 56px;
    border: none;
    border-bottom: 1px solid var(--line2);
    cursor: pointer;
    font-family: inherit;
    background: transparent;
    box-shadow: none;
  }
  .row.sel {
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .num {
    min-width: 40px;
    height: 28px;
    border-radius: 9999px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    margin-top: 1px;
    font-variant-numeric: tabular-nums;
    background: var(--track);
    color: var(--mut);
  }
  .text {
    flex: 1;
    font-size: 18px;
    line-height: 1.5;
    color: var(--ink);
    font-weight: 400;
    align-self: center;
  }
  .actionbar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    padding: 10px 16px;
    border-bottom: 1px solid var(--line2);
    background: var(--mantle);
  }
  .action {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 13.5px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .action:hover {
    border-color: var(--faint);
  }
  .action.danger {
    color: var(--red);
  }
  .secfoot {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
    padding: 12px 16px 14px;
  }
  .addrow {
    border: 2px dashed var(--dash);
    background: transparent;
    border-radius: 12px;
    padding: 9px 14px;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--mut);
    cursor: pointer;
    font-family: inherit;
  }
  .addrow:hover {
    background: var(--mantle);
  }
  .repeat {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
    color: var(--mut);
    flex-wrap: wrap;
  }
  .repeat input {
    width: 56px;
    padding: 8px 6px;
    border: 2px solid var(--line);
    border-radius: 10px;
    font-size: 14.5px;
    text-align: center;
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    background: var(--inputbg);
    color: var(--ink);
  }
  .applybtn {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 14px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .applybtn:hover {
    border-color: var(--faint);
  }
  .savebar {
    position: sticky;
    bottom: 0;
    z-index: 10;
    background: var(--card);
    border-top: 2px solid var(--line2);
    padding: 12px;
    margin: 0 -14px -80px;
  }
  .primary.save {
    width: 100%;
    border: none;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 12px;
    padding: 14px 18px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    box-shadow: 0 3px 12px var(--accent-shadow);
  }
</style>
