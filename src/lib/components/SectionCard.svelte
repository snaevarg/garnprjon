<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import type { Section } from '../model/types';
  import type { RowPos } from '../model/progress';
  import { sectionTotals } from '../model/progress';

  let {
    section,
    si,
    pos,
    onMarkDone,
    onFrog,
    onMarkAhead,
  }: {
    section: Section;
    si: number;
    pos: RowPos | null;
    onMarkDone: () => void;
    onFrog: (rowId: string) => void;
    onMarkAhead: (rowId: string) => void;
  } = $props();

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const done = $derived(app.activeDone);
  const st = $derived(sectionTotals(section, done));
  const isCurSec = $derived(pos !== null && pos.si === si);
  const expanded = $derived(app.expanded[section.id] ?? isCurSec);

  function toggle(e: MouseEvent) {
    app.expanded = { ...app.expanded, [section.id]: !expanded };
    // A pointer click leaves focus on the header, so a later spacebar would
    // re-toggle the section instead of marking the current row. Keyboard
    // activation (detail === 0) keeps focus for accessibility.
    if (e.detail > 0 && e.currentTarget instanceof HTMLElement) e.currentTarget.blur();
  }
</script>

<div class="card">
  <button class="cardhead" onclick={toggle}>
    <div class="headrow">
      <div class="badge" class:complete={st.complete} class:cur={isCurSec && !st.complete}>
        {st.complete ? '✓' : ''}
      </div>
      <div class="nameswrap">
        <div class="secname">{section.name}</div>
      </div>
      <div class="seclabel">{st.done}/{st.total} {t.rows}</div>
      <div class="chevron">{expanded ? '▾' : '▸'}</div>
    </div>
    {#if section.note}
      <div class="secnote">{section.note}</div>
    {/if}
    <div class="bartrack">
      <div class="bar" class:complete={st.complete} style:width="{st.pct}%"></div>
    </div>
  </button>

  {#if expanded}
    <div class="rows">
      {#each section.rows as row, ri (row.id)}
        {@const isCur = pos !== null && pos.si === si && pos.ri === ri}
        {@const isDone = done.has(row.id)}
        <button
          class="row"
          class:cur={isCur}
          class:frogable={isDone}
          class:aheadable={!isCur && !isDone}
          data-row-id={row.id}
          onclick={isCur ? onMarkDone : isDone ? () => onFrog(row.id) : () => onMarkAhead(row.id)}
        >
          <span class="num" class:done={isDone} class:cur={isCur}>{ri + 1}</span>
          <span class="text" class:done={isDone} class:cur={isCur}>{row.text}</span>
          {#if isCur}
            <span class="pill">{t.current}</span>
          {/if}
          {#if isDone}
            <span class="check">✓</span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .card {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    margin-bottom: 14px;
    overflow: hidden;
    box-shadow: var(--shadow);
    transition:
      transform 0.2s cubic-bezier(0.4, 0, 0.2, 1),
      box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .card:hover {
    transform: translateY(-2px);
    box-shadow: var(--lift);
  }
  .cardhead {
    width: 100%;
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 14px 16px 13px;
    font-family: inherit;
    text-align: left;
    display: block;
  }
  .headrow {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .badge {
    width: 30px;
    height: 30px;
    border-radius: 9999px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    font-weight: 700;
    background: var(--track);
    color: var(--dash);
    border: none;
  }
  .badge.complete {
    background: var(--green);
    color: var(--ongreen);
  }
  .badge.cur {
    background: var(--accent-faint);
    color: var(--accent);
    border: 2px solid var(--accent);
    box-shadow: 0 0 12px var(--accent-glow);
  }
  .nameswrap {
    flex: 1;
    min-width: 0;
  }
  .secname {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 18.5px;
    line-height: 1.3;
    color: var(--ink);
  }
  .secnote {
    font-size: 13.5px;
    color: var(--mut);
    font-style: italic;
    margin-top: 6px;
    white-space: pre-line;
    text-align: left;
  }
  .seclabel {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--mut);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .chevron {
    color: var(--faint);
    font-size: 13px;
    width: 14px;
    text-align: center;
  }
  .bartrack {
    height: 6px;
    border-radius: 9999px;
    background: var(--track);
    margin-top: 10px;
    overflow: hidden;
  }
  .bar {
    height: 100%;
    background: var(--accent);
    border-radius: 9999px;
    transition: width 0.3s ease;
  }
  .bar.complete {
    background: var(--green);
  }
  .rows {
    border-top: 1px solid var(--line2);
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
    cursor: default;
    font-family: inherit;
    background: transparent;
    box-shadow: none;
  }
  /* The card clips its children to 16px-radius corners (2px border → 14px
   * inner radius); without matching radii here the current-row inset ring
   * would be drawn square and get its bottom corners clipped off. */
  .row:last-child {
    border-bottom: none;
    border-bottom-left-radius: 14px;
    border-bottom-right-radius: 14px;
  }
  .row.cur {
    cursor: pointer;
    background: var(--accent-soft);
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .row.frogable {
    cursor: pointer;
  }
  .row.frogable:hover {
    background: var(--mantle);
  }
  .row.aheadable {
    cursor: pointer;
  }
  .row.aheadable:hover {
    background: var(--mantle);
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
  .num.done {
    background: var(--greenbg);
    color: var(--green);
  }
  .num.cur {
    background: var(--accent);
    color: var(--on-accent);
  }
  .text {
    flex: 1;
    font-size: 18px;
    line-height: 1.5;
    color: var(--ink);
    font-weight: 400;
    align-self: center;
  }
  .text.done {
    color: var(--donetext);
    text-decoration: line-through;
  }
  .text.cur {
    font-weight: 700;
  }
  .pill {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--on-accent);
    background: var(--accent);
    border-radius: 9999px;
    padding: 4px 10px;
    align-self: center;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    flex-shrink: 0;
    box-shadow: 0 0 12px var(--accent-glow);
  }
  .check {
    color: var(--green);
    font-size: 16px;
    align-self: center;
  }
</style>
