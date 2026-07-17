<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import type { Pattern, Section } from '../model/types';
  import {
    addRow,
    deleteRow,
    deleteSection,
    duplicateRow,
    moveRow,
    moveSection,
    repeatRows,
    setRowText,
  } from '../model/ops';
  import { pruneDone } from '../model/progress';
  import { fmt } from '../i18n/strings';

  let {
    section,
    si,
    patternId,
  }: {
    section: Section;
    si: number;
    patternId: string;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);

  // Repeat inputs are local per-section UI state, cleared on apply.
  let rx = $state('');
  let ry = $state('');
  let rn = $state('');

  // On narrow screens the focused row input expands to full width (see the
  // media query below). Collapse is delayed past blur so that a tap on one of
  // the row's icon buttons lands before the layout snaps back.
  let focusedRow = $state<number | null>(null);
  let blurTimer: ReturnType<typeof setTimeout> | undefined;

  function onRowFocus(ri: number) {
    clearTimeout(blurTimer);
    focusedRow = ri;
  }

  function onRowBlur() {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => (focusedRow = null), 250);
  }

  /** Applies a pure pattern op inside app.mutate, pruning stale done-ids.
   *  Returns false when the op was a no-op (edge move, invalid range). */
  function patch(fn: (p: Pattern) => Pattern | null, opts?: { undoable?: boolean }): boolean {
    let applied = false;
    app.mutate((lib, prog) => {
      const i = lib.patterns.findIndex((x) => x.id === patternId);
      if (i < 0) return false;
      const next = fn(lib.patterns[i]);
      if (next === null || next === lib.patterns[i]) return false;
      lib.patterns[i] = next;
      prog[patternId] = pruneDone(next, prog[patternId] ?? []);
      applied = true;
    }, opts);
    return applied;
  }

  function onName(value: string) {
    app.mutate(
      (lib) => {
        const p = lib.patterns.find((x) => x.id === patternId);
        if (!p) return false;
        p.sections[si].name = value;
      },
      { undoable: false },
    );
  }

  function onNote(value: string) {
    app.mutate(
      (lib) => {
        const p = lib.patterns.find((x) => x.id === patternId);
        if (!p) return false;
        if (value.trim()) p.sections[si].note = value;
        else delete p.sections[si].note;
      },
      { undoable: false },
    );
  }

  function onRowText(ri: number, value: string) {
    patch((p) => setRowText(p, si, ri, value), { undoable: false });
  }

  async function onDeleteSection() {
    if (section.rows.length) {
      const ok = await app.confirm(
        fmt(t.confirmDelSec, { name: section.name, n: section.rows.length }),
        { title: t.delete, confirmLabel: t.delete, danger: true },
      );
      if (!ok) return;
    }
    patch((p) => deleteSection(p, si));
    app.showToast(t.secDel, true);
  }

  async function onDupN(ri: number) {
    const answer = await app.prompt(fmt(t.promptCopies, { r: ri + 1 }), '4', {
      title: t.dupRowN,
      confirmLabel: t.apply,
    });
    const n = parseInt(answer ?? '', 10);
    if (!n || n < 1) return;
    patch((p) => duplicateRow(p, si, ri, n));
    app.showToast(fmt(t.addedCopies, { n }), true);
  }

  function onDeleteRow(ri: number) {
    patch((p) => deleteRow(p, si, ri));
    app.showToast(t.rowDel, true);
  }

  function onRepeat() {
    const x = parseInt(rx, 10);
    const y = parseInt(ry, 10);
    const n = parseInt(rn, 10);
    if (!patch((p) => repeatRows(p, si, x, y, n))) {
      app.showToast(t.invalidRange, false);
      return;
    }
    app.showToast(fmt(t.addedRows, { n: n * (y - x + 1) }), true);
    rx = '';
    ry = '';
    rn = '';
  }
</script>

<div class="card">
  <div class="sechead">
    <input
      class="secname"
      value={section.name}
      oninput={(e) => onName(e.currentTarget.value)}
      placeholder={t.phSection}
    />
    <button class="icon" title={t.moveUp} onclick={() => patch((p) => moveSection(p, si, -1))}
      >↑</button
    >
    <button class="icon" title={t.moveDown} onclick={() => patch((p) => moveSection(p, si, 1))}
      >↓</button
    >
    <button class="icon" title={t.delete} onclick={onDeleteSection}>✕</button>
  </div>

  <input
    class="secnote"
    value={section.note ?? ''}
    oninput={(e) => onNote(e.currentTarget.value)}
    placeholder={t.phSectionNote}
  />

  {#each section.rows as row, ri (row.id)}
    <div class="rowline" class:expanded={focusedRow === ri}>
      <div class="rownum">{ri + 1}</div>
      <input
        class="rowtext"
        value={row.text}
        oninput={(e) => onRowText(ri, e.currentTarget.value)}
        onfocus={() => onRowFocus(ri)}
        onblur={onRowBlur}
        placeholder={t.phRow}
      />
      <button class="icon" title={t.moveUp} onclick={() => patch((p) => moveRow(p, si, ri, -1))}
        >↑</button
      >
      <button class="icon" title={t.moveDown} onclick={() => patch((p) => moveRow(p, si, ri, 1))}
        >↓</button
      >
      <button class="icon" title={t.dupRow} onclick={() => patch((p) => duplicateRow(p, si, ri, 1))}
        >⧉</button
      >
      <button class="icon wide" title={t.dupRowN} onclick={() => onDupN(ri)}>×N</button>
      <button class="icon" title={t.delRow} onclick={() => onDeleteRow(ri)}>✕</button>
    </div>
  {/each}

  <div class="secfoot">
    <button class="addrow" onclick={() => patch((p) => addRow(p, si))}>{t.addRow}</button>
    <div class="repeat">
      <span>{t.repeatRows}</span>
      <input type="number" min="1" bind:value={rx} />
      <span>–</span>
      <input type="number" min="1" bind:value={ry} />
      <input type="number" min="1" placeholder="N" bind:value={rn} />
      <span>{t.times}</span>
      <button class="apply" onclick={onRepeat}>{t.apply}</button>
    </div>
  </div>
</div>

<style>
  .card {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    padding: 14px;
    box-shadow: var(--shadow);
  }
  .sechead {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 12px;
  }
  .secname {
    flex: 1;
    min-width: 0;
    font-size: 16.5px;
    font-family: Fraunces, serif;
    font-weight: 600;
    padding: 9px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
  }
  .secnote {
    width: 100%;
    font-size: 14px;
    font-weight: 400;
    padding: 9px 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
    margin-bottom: 12px;
  }
  .icon {
    width: 34px;
    height: 38px;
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
  .icon.wide {
    width: 40px;
    font-weight: 700;
    font-size: 12.5px;
  }
  .rowline {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 6px;
  }
  .rownum {
    width: 26px;
    flex-shrink: 0;
    text-align: right;
    font-size: 13px;
    font-weight: 700;
    color: var(--faint);
    font-variant-numeric: tabular-nums;
  }
  .rowtext {
    flex: 1;
    min-width: 0;
    font-size: 15.5px;
    padding: 9px 11px;
    border: 2px solid var(--line);
    border-radius: 10px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  /* On narrow screens the focused row input takes the full width (next to the
     row number) and the icon buttons wrap to a second line below it. */
  @media (max-width: 640px) {
    .rowline {
      flex-wrap: wrap;
    }
    .rowline.expanded .rowtext {
      flex-basis: calc(100% - 32px);
      font-size: 17px;
      padding: 12px;
    }
    .rowline.expanded .icon:first-of-type {
      margin-left: 32px;
    }
  }
  .secfoot {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 10px;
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
    width: 54px;
    padding: 8px 6px;
    border: 2px solid var(--line);
    border-radius: 10px;
    font-size: 14.5px;
    text-align: center;
    font-family: inherit;
    background: var(--inputbg);
    color: var(--ink);
  }
  .apply {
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
  .apply:hover {
    border-color: var(--faint);
  }
</style>
