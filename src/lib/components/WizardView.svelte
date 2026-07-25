<script lang="ts">
  import { getContext, onMount } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { fmt } from '../i18n/strings';
  import { parsePaste } from '../model/parse';
  import { uid } from '../model/ids';
  import { addAnother, back, canAdvance, next } from '../wizard/machine';
  import { expandSection } from '../wizard/expand';
  import { initialWizard } from '../wizard/types';
  import type { SectionShape, WizardState } from '../wizard/types';
  import PatternReview from './PatternReview.svelte';
  import WizardRowsEntry from './WizardRowsEntry.svelte';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);

  let phase = $state<'loading' | 'resume' | 'active'>('loading');
  let s = $state<WizardState>(initialWizard());
  let pendingDraft = $state<WizardState | null>(null);

  onMount(async () => {
    const draft = await app.loadWizardDraft();
    if (draft && draft.screen !== 'entry') {
      pendingDraft = draft;
      phase = 'resume';
    } else {
      phase = 'active';
    }
  });

  // Autosave every change once past the entry screen. $state proxies are deep,
  // so reading the snapshot inside $effect tracks all nested edits.
  $effect(() => {
    const snap = $state.snapshot(s) as WizardState;
    if (phase === 'active' && snap.screen !== 'entry') app.saveWizardDraft(snap);
  });

  const cur = $derived(s.screen === 'section' ? s.sections[s.si] : null);
  const stepLabel = $derived(
    s.screen === 'basics'
      ? t.stepBasics
      : s.screen === 'review'
        ? t.stepReview
        : s.screen === 'section'
          ? fmt(t.stepSection, { n: s.si + 1 }) + (cur?.name.trim() ? ` · ${cur.name.trim()}` : '')
          : t.newPatternTitle,
  );

  const shapes: { shape: SectionShape; title: string; sub: string }[] = $derived([
    { shape: 'unique', title: t.shapeUnique, sub: t.shapeUniqueSub },
    { shape: 'repeat', title: t.shapeRepeat, sub: t.shapeRepeatSub },
    { shape: 'setupRepeat', title: t.shapeSetupRepeat, sub: t.shapeSetupRepeatSub },
    { shape: 'until', title: t.shapeUntil, sub: t.shapeUntilSub },
  ]);

  function goBack() {
    const prev = back($state.snapshot(s) as WizardState);
    if (prev === null) close();
    else s = prev;
  }
  function close() {
    app.view = 'track'; // draft (if any) is silently kept — autosave already ran
  }
  function resume() {
    if (pendingDraft) s = pendingDraft;
    phase = 'active';
  }
  function discard() {
    app.clearWizardDraft();
    s = initialWizard();
    phase = 'active';
  }
  function chooseGuided() {
    s = { ...($state.snapshot(s) as WizardState), screen: 'basics', source: 'guided' };
  }
  function choosePaste() {
    s = { ...($state.snapshot(s) as WizardState), screen: 'paste', source: 'paste' };
  }
  function continuePaste() {
    const secs = parsePaste(s.pasteText, t.importedSec);
    if (!secs.length) {
      app.showToast(t.nothingImport, false);
      return;
    }
    s = {
      ...($state.snapshot(s) as WizardState),
      screen: 'review',
      review: { id: uid(), name: t.untitled, size: '', notes: '', sections: secs },
    };
  }
  function advance() {
    s = next($state.snapshot(s) as WizardState);
  }
  function pickShape(shape: SectionShape) {
    if (!cur) return;
    cur.shape = shape;
    advance(); // the tap is the decision
  }
  function anotherSection() {
    s = addAnother($state.snapshot(s) as WizardState);
  }
  function savePattern() {
    if (!s.review) return;
    app.addPattern(structuredClone($state.snapshot(s.review)));
    app.clearWizardDraft();
    app.showToast(t.patternCreated, true);
  }

  function autofocus(node: HTMLElement) {
    node.focus();
  }
</script>

<div class="view">
  {#if phase !== 'loading' && phase !== 'resume'}
    <div class="header">
      <button class="undobtn" onclick={goBack}>‹ {t.backBtn}</button>
      <div class="title">{stepLabel}</div>
      <button class="close" aria-label={t.cancel} onclick={close}>✕</button>
    </div>
  {/if}

  <div class="scroll">
    <div class="inner">
      {#if phase === 'resume'}
        <div class="resumewrap">
          <div class="card resumecard">
            <div class="cardtitle">{t.resumeTitle}</div>
            <div class="cardbody">
              {fmt(t.resumeBody, { name: pendingDraft?.basics.name || t.untitled })}
            </div>
            <button class="primary full" onclick={resume}>{t.resumeContinue}</button>
            <button class="bordered full" onclick={discard}>{t.resumeDiscard}</button>
          </div>
        </div>
      {:else if phase === 'active'}
        {#if s.screen === 'entry'}
          <div class="heading center">{t.entryHow}</div>
          <button class="option" onclick={chooseGuided}>
            <span class="opttitle">{t.entryGuided}</span>
            <span class="optsub">{t.entryGuidedSub}</span>
          </button>
          <button class="option" onclick={choosePaste}>
            <span class="opttitle">{t.entryPaste}</span>
            <span class="optsub">{t.entryPasteSub}</span>
          </button>
        {:else if s.screen === 'paste'}
          <div class="hint">{t.pasteHint}</div>
          <textarea class="pastebox" rows="12" bind:value={s.pasteText} placeholder={t.phPaste}
          ></textarea>
          <div class="footer">
            <button class="primary full" onclick={continuePaste}>{t.continueBtn}</button>
          </div>
        {:else if s.screen === 'basics'}
          <div class="metacard">
            <input class="namein" bind:value={s.basics.name} placeholder={t.phName} use:autofocus />
            <input class="sizein" bind:value={s.basics.size} placeholder={t.phSize} />
            <textarea class="notesin" bind:value={s.basics.notes} placeholder={t.phNotes} rows="2"
            ></textarea>
          </div>
          <div class="footer">
            <button class="primary full" disabled={!canAdvance(s)} onclick={advance}
              >{t.continueBtn}</button
            >
          </div>
        {:else if s.screen === 'section' && cur}
          {#if s.sub === 'name'}
            <div class="heading">{t.askSectionName}</div>
            <form
              onsubmit={(e) => {
                e.preventDefault();
                advance();
              }}
            >
              <input class="bigin" bind:value={cur.name} placeholder={t.phSection} use:autofocus />
            </form>
            <div class="footer">
              <button class="primary full" disabled={!canAdvance(s)} onclick={advance}
                >{t.continueBtn}</button
              >
            </div>
          {:else if s.sub === 'shape'}
            <div class="heading">{t.askShape}</div>
            {#each shapes as sh (sh.shape)}
              <button
                class="option"
                class:active={cur.shape === sh.shape}
                onclick={() => pickShape(sh.shape)}
              >
                <span class="opttitle">{sh.title}</span>
                <span class="optsub">{sh.sub}</span>
              </button>
            {/each}
          {:else if s.sub === 'rows'}
            {#if cur.shape === 'unique'}
              <WizardRowsEntry
                label={t.typeRows}
                rows={cur.rows}
                onAdd={(x) => cur.rows.push(x)}
                onRemove={(i) => cur.rows.splice(i, 1)}
              />
            {:else if cur.shape === 'repeat'}
              <WizardRowsEntry
                label={t.typeRepeatRows}
                rows={cur.rows}
                onAdd={(x) => cur.rows.push(x)}
                onRemove={(i) => cur.rows.splice(i, 1)}
              />
              <label class="countrow">
                <span>{t.repeatTimesTotal}</span>
                <input type="number" min="1" bind:value={cur.repeatCount} />
              </label>
            {:else if cur.shape === 'setupRepeat'}
              <WizardRowsEntry
                label={t.typeSetupRows}
                rows={cur.setupRows}
                onAdd={(x) => cur.setupRows.push(x)}
                onRemove={(i) => cur.setupRows.splice(i, 1)}
              />
              <WizardRowsEntry
                label={t.typeRepeatRows}
                rows={cur.rows}
                onAdd={(x) => cur.rows.push(x)}
                onRemove={(i) => cur.rows.splice(i, 1)}
              />
              <label class="countrow">
                <span>{t.repeatTimesTotal}</span>
                <input type="number" min="1" bind:value={cur.repeatCount} />
              </label>
            {:else}
              <div class="heading">{t.untilPrompt}</div>
              <input
                class="bigin"
                value={cur.rows[0] ?? ''}
                oninput={(e) => (cur.rows = [e.currentTarget.value])}
                placeholder={t.untilPlaceholder}
              />
            {/if}
            <div class="footer">
              <button class="primary full" disabled={!canAdvance(s)} onclick={advance}
                >{t.continueBtn}</button
              >
            </div>
          {:else if s.sub === 'note'}
            <div class="heading">{t.askNote}</div>
            <textarea class="notesin" rows="2" bind:value={cur.note} placeholder={t.phSectionNote}
            ></textarea>
            <div class="footer">
              <button class="primary full" onclick={advance}>{t.continueBtn}</button>
            </div>
          {:else if s.sub === 'another'}
            <div class="card summarycard">
              {fmt(t.sectionAddedSummary, {
                name: cur.name,
                n: expandSection($state.snapshot(cur)).rows.length,
              })}
            </div>
            <button class="bordered full" onclick={anotherSection}>{t.addAnotherSection}</button>
            <button class="primary full" onclick={advance}>✓ {t.finishReview}</button>
          {/if}
        {:else if s.screen === 'review' && s.review}
          <PatternReview
            pattern={s.review}
            onChange={(p) => (s.review = p)}
            onSave={savePattern}
            saveLabel={t.savePattern}
          />
        {/if}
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
  .title {
    flex: 1;
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 20px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
  .close {
    border: none;
    background: transparent;
    color: var(--mut);
    font-size: 18px;
    cursor: pointer;
    padding: 6px;
    border-radius: 8px;
    flex-shrink: 0;
  }
  .close:hover {
    background: var(--mantle);
  }
  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 16px 14px 0;
  }
  .inner {
    max-width: 680px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .heading {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 21px;
    color: var(--ink);
  }
  .heading.center {
    text-align: center;
    margin-top: 12px;
  }
  .hint {
    font-size: 14px;
    color: var(--mut);
    line-height: 1.5;
  }
  .option {
    width: 100%;
    text-align: left;
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--shadow);
    cursor: pointer;
    font-family: inherit;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .option:hover {
    border-color: var(--faint);
  }
  .option.active {
    border: 2px solid var(--accent);
    background: var(--accent-faint);
  }
  .opttitle {
    font-size: 17px;
    font-weight: 700;
    color: var(--ink);
  }
  .optsub {
    font-size: 14px;
    color: var(--mut);
  }
  .pastebox {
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
  .bigin {
    width: 100%;
    font-size: 17px;
    padding: 12px;
    border: 2px solid var(--line);
    border-radius: 12px;
    background: var(--inputbg);
    color: var(--ink);
    font-family: inherit;
  }
  .countrow {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
    flex-wrap: wrap;
  }
  .countrow input {
    width: 72px;
    padding: 9px 6px;
    border: 2px solid var(--line);
    border-radius: 10px;
    font-size: 15px;
    text-align: center;
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    background: var(--inputbg);
    color: var(--ink);
  }
  .card {
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--shadow);
  }
  .summarycard {
    font-size: 16px;
    font-weight: 600;
    color: var(--ink);
  }
  .resumewrap {
    display: flex;
    justify-content: center;
    padding-top: 40px;
  }
  .resumecard {
    width: 100%;
    max-width: 420px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .cardtitle {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 21px;
    color: var(--ink);
  }
  .cardbody {
    font-size: 15.5px;
    color: var(--mut);
    line-height: 1.5;
  }
  .footer {
    position: sticky;
    bottom: 0;
    z-index: 10;
    background: var(--bg);
    padding: 12px 0 16px;
  }
  .primary {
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
  .primary:disabled {
    opacity: 0.5;
    cursor: default;
    box-shadow: none;
  }
  .bordered {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    padding: 13px 18px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .bordered:hover {
    border-color: var(--faint);
  }
  .full {
    width: 100%;
  }
</style>
