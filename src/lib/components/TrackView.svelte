<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { currentPos, frogBackTo, markThroughTo, totals } from '../model/progress';
  import { fmt } from '../i18n/strings';
  import SectionCard from './SectionCard.svelte';
  import CompletionOverlay from './CompletionOverlay.svelte';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const pat = $derived(app.activePattern);
  const pos = $derived(pat ? currentPos(pat, app.activeDone) : null);
  const tot = $derived(pat ? totals(pat, app.activeDone) : { done: 0, total: 0, pct: 0 });
  const complete = $derived(tot.total > 0 && tot.done === tot.total);

  let scrollEl: HTMLDivElement | undefined = $state();

  // Keep the current row visible: on mount and whenever it changes. Skips when
  // the row is already in view clear of the FAB, or its section is collapsed.
  $effect(() => {
    const rowId = pos?.rowId;
    if (!rowId || !scrollEl) return;
    const el = scrollEl.querySelector(`[data-row-id="${CSS.escape(rowId)}"]`);
    if (!(el instanceof HTMLElement)) return;
    const c = scrollEl.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const fabClearance = 120;
    if (r.top >= c.top && r.bottom <= c.bottom - fabClearance) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  });

  const overallLabel = $derived(
    tot.total
      ? complete
        ? t.finished
        : `${tot.done} ${t.of} ${tot.total} ${t.rows} · ${tot.pct}%`
      : '—',
  );

  function markCurrentDone() {
    if (!pat || !pos) return;
    const pid = pat.id;
    const rowId = pos.rowId;
    const sectionName = pat.sections[pos.si].name;
    const rowNum = pos.ri + 1;
    app.mutate((lib, prog) => {
      prog[pid] = [...(prog[pid] ?? []), rowId];
    });
    app.showToast(`${sectionName} · ${t.row} ${rowNum} ${t.rowDone}`, true);
  }

  async function frog(rowId: string) {
    if (!pat) return;
    const pid = pat.id;
    const next = frogBackTo($state.snapshot(pat), app.progress[pid] ?? [], rowId);
    if (next === null) return;
    const n = (app.progress[pid] ?? []).length - next.length;
    const ok = await app.confirm(fmt(t.frogConfirm, { n }), {
      title: t.frogTitle,
      confirmLabel: t.frogBtn,
      danger: true,
    });
    if (!ok) return;
    app.mutate((lib, prog) => {
      prog[pid] = next;
    });
    app.showToast(fmt(t.frogged, { n }), true);
  }

  async function markAhead(rowId: string) {
    if (!pat) return;
    const pid = pat.id;
    const cur = app.progress[pid] ?? [];
    const next = markThroughTo($state.snapshot(pat), cur, rowId);
    if (next === null) return;
    const n = next.length - cur.length;
    if (n >= 3) {
      const ok = await app.confirm(fmt(t.markAheadConfirm, { n }), {
        title: t.markAheadTitle,
        confirmLabel: t.markAheadBtn,
      });
      if (!ok) return;
    }
    app.mutate((lib, prog) => {
      prog[pid] = next;
    });
    app.showToast(fmt(t.markedAhead, { n }), true);
  }

  /** Spacebar marks the current row done — but never while typing, while a
   *  modal is open, or when an interactive element would handle the key. */
  function onKeydown(e: KeyboardEvent) {
    if (e.key !== ' ' || e.repeat) return;
    if (app.pasteOpen || app.dialog || app.privacyOpen) return;
    const el = e.target;
    if (
      el instanceof HTMLElement &&
      (el.isContentEditable || el.closest('input, textarea, select, button, a'))
    ) {
      return;
    }
    e.preventDefault();
    markCurrentDone();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="view">
  <div class="header">
    <div class="headrow">
      <button class="burger" onclick={() => (app.sidebarOpen = !app.sidebarOpen)}>☰</button>
      <div class="titles">
        <h1 class="patname">{pat ? pat.name : t.noPattern}</h1>
        <div class="patmeta">
          {pat ? [pat.size, pat.notes].filter(Boolean).join(' · ') : t.createToStart}
        </div>
      </div>
      {#if app.canUndo}
        <button class="undobtn" onclick={() => app.undo()}>↩ {t.undo}</button>
      {/if}
      <button class="editbtn" onclick={() => (app.view = 'edit')}>{t.edit}</button>
    </div>
    <div class="progressrow">
      <div class="bartrack">
        <div class="bar" class:complete style:width="{tot.pct}%"></div>
      </div>
      <div class="proglabel">{overallLabel}</div>
    </div>
  </div>

  <div class="scroll" bind:this={scrollEl}>
    <div class="inner">
      {#if !pat || tot.total === 0}
        <div class="empty">
          <div class="emptytitle">{t.emptyTitle}</div>
          <div class="emptybody">{t.emptyBody}</div>
          {#if pat}
            <button class="primary" onclick={() => (app.view = 'edit')}>{t.openEditor}</button>
          {:else}
            <button class="primary" onclick={() => (app.view = 'wizard')}>{t.newPattern}</button>
          {/if}
        </div>
      {:else}
        {#each pat.sections as section, si (section.id)}
          <SectionCard
            {section}
            {si}
            {pos}
            onMarkDone={markCurrentDone}
            onFrog={frog}
            onMarkAhead={markAhead}
          />
        {/each}
      {/if}
    </div>
  </div>

  {#if pos}
    <!-- Left-handed mode: FAB is fixed, so keep it clear of the open sidebar. -->
    <button
      class="fab"
      class:lefty={app.prefs.leftHanded}
      style:left={app.prefs.leftHanded && app.isWide && app.sidebarOpen ? '312px' : undefined}
      onclick={markCurrentDone}
    >
      <span class="fabcheck">✓</span>
      <span>{t.row} {pos.ri + 1} {t.rowDone}</span>
    </button>
  {/if}

  {#if pat && app.justCompleted === pat.id}
    <CompletionOverlay />
  {/if}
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
    padding: 12px 16px 14px;
  }
  .headrow {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .burger {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    width: 42px;
    height: 42px;
    font-size: 17px;
    cursor: pointer;
    color: var(--ink);
    flex-shrink: 0;
  }
  .burger:hover {
    border-color: var(--faint);
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  .patname {
    margin: 0;
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 22px;
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .patmeta {
    font-size: 13.5px;
    color: var(--mut);
    margin-top: 1px;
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
    flex-shrink: 0;
  }
  .undobtn:hover {
    border-color: var(--faint);
  }
  .editbtn {
    border: none;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 12px;
    padding: 9px 16px;
    font-size: 14.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    box-shadow: 0 3px 12px var(--accent-shadow);
    flex-shrink: 0;
  }
  .editbtn:hover {
    transform: translateY(-2px);
  }
  .progressrow {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 12px;
  }
  .bartrack {
    flex: 1;
    height: 8px;
    border-radius: 9999px;
    background: var(--track);
    overflow: hidden;
  }
  .bar {
    height: 100%;
    background: linear-gradient(90deg, var(--accent), var(--accent-cc));
    border-radius: 9999px;
    transition: width 0.3s ease;
  }
  .bar.complete {
    background: var(--green);
  }
  .proglabel {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--mut);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 14px 130px;
  }
  .inner {
    max-width: 680px;
    margin: 0 auto;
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
    margin-bottom: 18px;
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
  .fab {
    position: fixed;
    right: 20px;
    bottom: 24px;
    z-index: 45;
    display: flex;
    align-items: center;
    gap: 10px;
    background: var(--accent);
    color: var(--on-accent);
    border: none;
    border-radius: 9999px;
    padding: 17px 26px;
    font-size: 18px;
    font-weight: 700;
    font-family: inherit;
    box-shadow: 0 8px 28px var(--accent-glow);
    cursor: pointer;
  }
  .fab.lefty {
    right: auto;
    left: 20px;
  }
  .fab:hover {
    transform: translateY(-3px);
  }
  .fabcheck {
    font-size: 20px;
    line-height: 1;
  }
</style>
