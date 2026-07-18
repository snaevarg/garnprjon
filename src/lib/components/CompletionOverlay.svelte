<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import { totals } from '../model/progress';
  import { fmt } from '../i18n/strings';

  const app = getContext<AppState>('app');
  const t = $derived(app.t);
  const pat = $derived(app.activePattern);
  const tot = $derived(pat ? totals(pat, app.activeDone) : { done: 0, total: 0, pct: 0 });
  const m = $derived(pat ? app.meta[pat.id] : undefined);
  const df = $derived(new Intl.DateTimeFormat(app.prefs.lang, { dateStyle: 'medium' }));
  const fmtDate = (iso: string) => df.format(new Date(iso));
  // 14 gentle strands falling once; colors from the existing palette only.
  const strands = Array.from({ length: 14 }, (_, i) => ({
    left: 4 + ((i * 37) % 92),
    delay: (i % 7) * 0.18,
    hue: ['var(--accent)', 'var(--green)', 'var(--faint)'][i % 3],
  }));
  function close() {
    app.justCompleted = null;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={close}>
  <div class="confetti" aria-hidden="true">
    {#each strands as s, i (i)}
      <span
        class="strand"
        style:left="{s.left}%"
        style:animation-delay="{s.delay}s"
        style:background={s.hue}
      ></span>
    {/each}
  </div>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="card"
    role="dialog"
    aria-label={t.finishedTitle}
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
  >
    <div class="bigcheck">✓</div>
    <div class="title">{t.finishedTitle}</div>
    <div class="body">{t.finishedBody}</div>
    <div class="stats">
      <div class="stat">{fmt(t.statRows, { n: tot.total })}</div>
      {#if m?.startedAt}<div class="stat">
          {fmt(t.statStarted, { d: fmtDate(m.startedAt) })}
        </div>{/if}
      {#if m?.completedAt}<div class="stat">
          {fmt(t.statFinished, { d: fmtDate(m.completedAt) })}
        </div>{/if}
    </div>
    <button class="primary full" onclick={() => pat && app.duplicateFresh(pat.id)}
      >{t.duplicateFresh}</button
    >
    <button class="bordered full" onclick={close}>{t.close}</button>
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
    overflow: hidden;
  }
  .confetti {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .strand {
    position: absolute;
    top: -24px;
    width: 5px;
    height: 18px;
    border-radius: 9999px;
    opacity: 0;
    animation: fall 2.6s ease-in forwards;
  }
  @keyframes fall {
    0% {
      transform: translateY(0) rotate(0deg);
      opacity: 0.9;
    }
    100% {
      transform: translateY(105vh) rotate(240deg);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .strand {
      display: none;
    }
  }
  .card {
    position: relative;
    background: linear-gradient(135deg, var(--card), var(--mantle));
    border: 2px solid var(--line);
    border-radius: 16px;
    width: 100%;
    max-width: 420px;
    padding: 28px 24px 20px;
    box-shadow: var(--lift);
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: center;
  }
  .bigcheck {
    width: 56px;
    height: 56px;
    margin: 0 auto;
    border-radius: 9999px;
    background: var(--green);
    color: var(--ongreen);
    font-size: 28px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .title {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 24px;
    color: var(--ink);
  }
  .body {
    font-size: 15.5px;
    color: var(--mut);
    line-height: 1.5;
  }
  .stats {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 0;
    border-top: 1px solid var(--line2);
    border-bottom: 1px solid var(--line2);
  }
  .stat {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--mut);
    font-variant-numeric: tabular-nums;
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
  .bordered {
    border: 2px solid var(--line);
    background: var(--btnbg);
    border-radius: 12px;
    padding: 12px 18px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ink);
    cursor: pointer;
    font-family: inherit;
  }
  .full {
    width: 100%;
  }
</style>
