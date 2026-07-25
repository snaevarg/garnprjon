<script lang="ts">
  import { getContext } from 'svelte';
  import type { AppState } from '../state/app.svelte';
  import type { AccountState } from '../state/account.svelte';
  import type { Pattern } from '../model/types';
  import { totals } from '../model/progress';
  import { duplicatePattern } from '../model/ops';
  import { fmt } from '../i18n/strings';
  import { buildExport, parseImport, exportFilename } from '../storage/export';

  const app = getContext<AppState>('app');
  const account = getContext<AccountState | null>('account');
  const t = $derived(app.t);

  const syncLabel = $derived(
    !account || !account.session
      ? ''
      : account.syncStatus === 'syncing'
        ? t.syncing
        : account.syncStatus === 'offline'
          ? t.syncOffline
          : account.syncStatus === 'error'
            ? t.syncError
            : t.syncedOk,
  );
  const hasLocalOnly = $derived(app.library.patterns.some((p) => app.meta[p.id]?.localOnly));
  const showHint = $derived(
    (!account || !account.session) &&
      app.library.patterns.length >= 2 &&
      !app.prefs.hintAccountDismissed,
  );

  let fileInput: HTMLInputElement | undefined = $state();

  function patTotals(p: Pattern) {
    return totals(p, new Set(app.progress[p.id] ?? []));
  }
  function progLabel(p: Pattern) {
    const pt = patTotals(p);
    if (!pt.total) return t.noRows;
    return pt.done === pt.total ? t.finished : `${pt.done}/${pt.total} ${t.rows}`;
  }

  function selectPattern(id: string) {
    app.mutate(
      (lib) => {
        lib.activePatternId = id;
      },
      { undoable: false },
    );
    app.view = 'track';
    app.expanded = {};
    app.menuFor = null;
    app.sidebarOpen = app.isWide;
  }

  function toggleMenu(e: Event, id: string) {
    e.stopPropagation();
    app.menuFor = app.menuFor === id ? null : id;
    app.accountMenu = false;
  }

  async function renamePattern(e: Event, p: Pattern) {
    e.stopPropagation();
    app.menuFor = null;
    const n = await app.prompt('', p.name, {
      title: t.rename,
      confirmLabel: t.rename,
      placeholder: t.phName,
    });
    if (n && n.trim()) {
      app.mutate((lib) => {
        lib.patterns.find((x) => x.id === p.id)!.name = n.trim();
      });
    }
  }

  function duplicate(e: Event, p: Pattern) {
    e.stopPropagation();
    app.menuFor = null;
    app.mutate((lib, prog) => {
      const src = lib.patterns.find((x) => x.id === p.id)!;
      const { pattern, doneIds } = duplicatePattern(src, prog[src.id] ?? [], t.copySuffix);
      lib.patterns.splice(lib.patterns.indexOf(src) + 1, 0, pattern);
      prog[pattern.id] = doneIds;
    });
    app.showToast(t.patDup, true);
  }

  async function deletePattern(e: Event, p: Pattern) {
    e.stopPropagation();
    app.menuFor = null;
    const ok = await app.confirm(fmt(t.confirmDelPat, { name: p.name }), {
      title: t.delete,
      confirmLabel: t.delete,
      danger: true,
    });
    if (!ok) return;
    app.mutate((lib, prog) => {
      lib.patterns = lib.patterns.filter((x) => x.id !== p.id);
      delete prog[p.id];
      if (lib.activePatternId === p.id) {
        lib.activePatternId = lib.patterns.length ? lib.patterns[0].id : null;
      }
    });
    app.showToast(t.patDel, true);
  }

  function newPattern() {
    app.view = 'wizard';
    app.sidebarOpen = app.isWide;
    app.menuFor = null;
  }

  function toggleAccount(e: Event) {
    e.stopPropagation();
    app.accountMenu = !app.accountMenu;
    app.menuFor = null;
  }

  function exportData(e: Event) {
    e.stopPropagation();
    app.accountMenu = false;
    const json = buildExport({
      library: $state.snapshot(app.library),
      progress: $state.snapshot(app.progress),
      prefs: $state.snapshot(app.prefs),
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename(new Date());
    a.click();
    URL.revokeObjectURL(url);
  }

  function pickImportFile(e: Event) {
    e.stopPropagation();
    app.accountMenu = false;
    fileInput?.click();
  }

  async function importFile() {
    const file = fileInput?.files?.[0];
    if (fileInput) fileInput.value = '';
    if (!file) return;
    const text = await file.text();
    // Validate before asking — an invalid file should never open the dialog.
    let data: ReturnType<typeof parseImport>;
    try {
      data = parseImport(text);
    } catch {
      app.showToast(t.importInvalid, false);
      return;
    }
    const r = await app.choose(t.importChoice, {
      title: t.importData,
      confirmLabel: t.importReplace,
      altLabel: t.importAppend,
      danger: true,
    });
    if (r === null) return;
    if (r === 'confirm') {
      app.replaceAllData(data);
      app.showToast(t.importDone, false);
    } else {
      const n = app.appendImportData(data);
      app.showToast(n > 0 ? fmt(t.importedAppended, { n }) : t.nothingImport, n > 0);
    }
  }

  const langs: { code: 'en' | 'is' | 'pl'; label: string }[] = [
    { code: 'en', label: 'EN' },
    { code: 'is', label: 'ÍS' },
    { code: 'pl', label: 'PL' },
  ];
</script>

<div class="container" class:wide={app.isWide} class:open={app.sidebarOpen}>
  <div class="col">
    <div class="header">
      <div class="title">{t.patterns}</div>
      <button class="close" onclick={() => (app.sidebarOpen = false)}>✕</button>
    </div>

    <div class="list">
      {#each app.library.patterns as p (p.id)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div
          class="item"
          class:active={app.activePattern?.id === p.id}
          onclick={() => selectPattern(p.id)}
        >
          <div class="itemrow">
            <div class="itemtext">
              <div class="itemname">{p.name}</div>
              <div class="itemlabel">
                {progLabel(p)}
                {#if app.meta[p.id]?.localOnly}
                  <span class="badge2">{t.deviceOnly}</span>
                {:else if account?.overLimit.includes(p.id)}
                  <span class="badge2">{t.notSyncedCap}</span>
                {/if}
              </div>
            </div>
            <button class="dots" onclick={(e) => toggleMenu(e, p.id)}>⋯</button>
          </div>
          <div class="bartrack">
            <div
              class="bar"
              class:complete={patTotals(p).total > 0 && patTotals(p).done === patTotals(p).total}
              style:width="{patTotals(p).pct}%"
            ></div>
          </div>
          {#if app.menuFor === p.id}
            <div class="menu">
              <button class="menuitem" onclick={(e) => renamePattern(e, p)}>{t.rename}</button>
              <button class="menuitem" onclick={(e) => duplicate(e, p)}>{t.duplicate}</button>
              <button
                class="menuitem"
                onclick={(e) => (
                  e.stopPropagation(),
                  (app.menuFor = null),
                  app.duplicateFresh(p.id)
                )}>{t.duplicateFresh}</button
              >
              <button class="menuitem danger" onclick={(e) => deletePattern(e, p)}
                >{t.delete}</button
              >
            </div>
          {/if}
        </div>
      {/each}

      <button class="newpattern" onclick={newPattern}>{t.newPattern}</button>
      <button class="importpdf" title={t.pdfSoon} onclick={() => app.showToast(t.pdfSoon, false)}>
        <span>{t.importPdf}</span>
        <span class="soon">{t.soon}</span>
      </button>

      {#if showHint}
        <div class="hintcard">
          <div class="hinttitle">{t.hintTitle}</div>
          <div class="hintbody">{t.hintBody}</div>
          <div class="hintrow">
            {#if account}
              <button class="hintsignin" onclick={() => (account.sheetOpen = true)}
                >{t.signIn}</button
              >
            {/if}
            <button class="hintdismiss" onclick={() => app.dismissAccountHint()}>{t.dismiss}</button
            >
          </div>
        </div>
      {/if}
    </div>

    <div class="langbar">
      {#each langs as lg (lg.code)}
        <button
          class="lang"
          class:picked={app.prefs.lang === lg.code}
          onclick={() => app.setLang(lg.code)}>{lg.label}</button
        >
      {/each}
      <div class="spacer"></div>
      <button
        class="togglebtn"
        class:on={app.prefs.leftHanded}
        title={t.leftHanded}
        aria-pressed={app.prefs.leftHanded}
        onclick={() => app.toggleLeftHanded()}
      >
        🫲
      </button>
      <button
        class="togglebtn"
        class:on={app.prefs.dark}
        title={t.darkMode}
        onclick={() => app.toggleDark()}
      >
        {app.prefs.dark ? '☀' : '☾'}
      </button>
    </div>

    <div class="account">
      {#if app.accountMenu}
        <div class="accmenu">
          {#if account?.session}
            <div class="signedin">
              {fmt(t.signedInAsEmail, { email: account.session.email ?? '' })}
            </div>
            <div class="signedin">{syncLabel}</div>
            {#if hasLocalOnly}
              <button
                class="menuitem"
                onclick={(e) => (e.stopPropagation(), account.importDevicePatterns())}
                >{t.importDevice}</button
              >
            {/if}
            <button class="menuitem" onclick={exportData}>{t.exportData}</button>
            <button class="menuitem" onclick={pickImportFile}>{t.importData}</button>
            <button
              class="menuitem"
              onclick={(e) => (
                e.stopPropagation(),
                (app.accountMenu = false),
                account.signOutFlow()
              )}>{t.signOut}</button
            >
            <button
              class="menuitem danger"
              onclick={(e) => (
                e.stopPropagation(),
                (app.accountMenu = false),
                account.deleteAccountFlow()
              )}>{t.deleteAccount}</button
            >
          {:else}
            <div class="signedin">{t.localNote}</div>
            {#if account}
              <button
                class="menuitem"
                onclick={(e) => (
                  e.stopPropagation(),
                  (app.accountMenu = false),
                  (account.sheetOpen = true)
                )}>{t.signIn}</button
              >
            {/if}
            <button class="menuitem" onclick={exportData}>{t.exportData}</button>
            <button class="menuitem" onclick={pickImportFile}>{t.importData}</button>
          {/if}
          <button
            class="menuitem plain"
            onclick={(e) => (
              e.stopPropagation(),
              (app.accountMenu = false),
              (app.privacyOpen = true)
            )}>{t.privacyPolicy}</button
          >
        </div>
      {/if}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="accrow" onclick={toggleAccount}>
        <div class="avatar">{account?.session?.email?.[0]?.toUpperCase() ?? '🧶'}</div>
        <div class="accinfo">
          <div class="accname">
            {account?.session ? (account.session.email ?? '') : t.notSignedIn}
          </div>
          <!-- Free-tier label hidden until there are actual plans to compare. -->
          <div class="accplan">
            {account?.session ? (account.tier === 'paid' ? t.paidPlan : '') : t.localData}
          </div>
        </div>
        <div class="caret">▾</div>
      </div>
      <input
        type="file"
        accept=".json,application/json"
        bind:this={fileInput}
        onchange={importFile}
        style="display:none"
      />
    </div>
  </div>
</div>

<style>
  /* Container logic from DESIGN 567–569 */
  .container {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    width: 292px;
    z-index: 50;
    background: var(--sidebg);
    transform: translateX(-102%);
    transition: transform 0.25s ease;
  }
  .container.open:not(.wide) {
    transform: translateX(0);
    box-shadow: 0 0 40px rgba(35, 38, 52, 0.4);
  }
  .container.wide {
    position: static;
    width: 0;
    overflow: hidden;
    flex-shrink: 0;
    transform: none;
    transition: width 0.25s ease;
    border-right: none;
  }
  .container.wide.open {
    width: 292px;
    border-right: 2px solid var(--line2);
  }
  .col {
    width: 292px;
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 18px 12px;
  }
  .title {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 21px;
    color: var(--ink);
  }
  .close {
    border: none;
    background: transparent;
    color: var(--mut);
    font-size: 18px;
    cursor: pointer;
    padding: 6px;
    border-radius: 8px;
  }
  .close:hover {
    background: var(--sidehover);
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding: 0 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .item {
    position: relative;
    padding: 10px 12px;
    border-radius: 12px;
    cursor: pointer;
    background: transparent;
    border: 2px solid transparent;
  }
  .item:hover {
    background: var(--sidehover);
  }
  .item.active {
    background: var(--sideactive);
    border: 2px solid var(--accent);
  }
  .itemrow {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .itemtext {
    flex: 1;
    min-width: 0;
  }
  .itemname {
    font-family: Fraunces, serif;
    font-weight: 600;
    font-size: 15.5px;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .itemlabel {
    font-size: 13px;
    color: var(--mut);
    margin-top: 2px;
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
    background: var(--sideactive);
  }
  .bartrack {
    height: 5px;
    border-radius: 9999px;
    background: var(--track);
    margin-top: 8px;
    overflow: hidden;
  }
  .bar {
    height: 100%;
    background: var(--accent);
    border-radius: 9999px;
  }
  .bar.complete {
    background: var(--green);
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
  .menuitem.plain {
    text-decoration: none;
  }
  .newpattern {
    margin-top: 6px;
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
  .importpdf {
    margin-top: 2px;
    border: 2px dashed var(--dash);
    background: transparent;
    color: var(--mut);
    border-radius: 12px;
    padding: 11px 12px;
    font-size: 14.5px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .importpdf:hover {
    background: var(--sidehover);
  }
  .soon {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    background: var(--sideactive);
    color: var(--mut);
    border-radius: 9999px;
    padding: 2px 8px;
  }
  .badge2 {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    background: var(--sideactive);
    color: var(--mut);
    border-radius: 9999px;
    padding: 2px 8px;
  }
  .hintcard {
    margin-top: 8px;
    border: 2px dashed var(--dash);
    border-radius: 12px;
    padding: 12px;
  }
  .hinttitle {
    font-weight: 700;
    font-size: 14px;
    color: var(--ink);
  }
  .hintbody {
    font-size: 13px;
    color: var(--mut);
    margin: 4px 0 8px;
  }
  .hintrow {
    display: flex;
    gap: 8px;
  }
  .hintsignin {
    border: none;
    background: var(--accent);
    color: var(--on-accent);
    border-radius: 12px;
    padding: 7px 12px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    box-shadow: 0 3px 12px var(--accent-shadow);
  }
  .hintdismiss {
    border: none;
    border-radius: 9999px;
    padding: 7px 12px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    letter-spacing: 0.04em;
    background: transparent;
    color: var(--mut);
  }
  .langbar {
    border-top: 1px solid var(--sideline);
    padding: 10px 12px;
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .lang {
    border: none;
    border-radius: 9999px;
    padding: 7px 12px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    letter-spacing: 0.04em;
    background: transparent;
    color: var(--mut);
  }
  .lang.picked {
    background: var(--sideactive);
    color: var(--ink);
  }
  .spacer {
    flex: 1;
  }
  .togglebtn {
    border: 2px solid var(--sideline);
    background: transparent;
    color: var(--ink);
    border-radius: 9999px;
    padding: 6px 13px;
    font-size: 15px;
    cursor: pointer;
    font-family: inherit;
  }
  .togglebtn.on {
    background: var(--sideactive);
    border-color: var(--accent);
  }
  .account {
    border-top: 1px solid var(--sideline);
    padding: 12px;
    position: relative;
  }
  .accmenu {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 66px;
    background: var(--card);
    border: 2px solid var(--line);
    border-radius: 12px;
    box-shadow: var(--lift);
    overflow: hidden;
    z-index: 60;
  }
  .signedin {
    padding: 11px 16px;
    font-size: 13px;
    color: var(--mut);
    border-bottom: 1px solid var(--line2);
  }
  .accrow {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    padding: 6px;
    border-radius: 10px;
  }
  .accrow:hover {
    background: var(--sidehover);
  }
  .avatar {
    width: 36px;
    height: 36px;
    border-radius: 9999px;
    background: var(--accent);
    color: var(--on-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 14px;
    flex-shrink: 0;
    box-shadow: 0 0 10px var(--accent-glow);
  }
  .accinfo {
    flex: 1;
  }
  .accname {
    font-weight: 700;
    font-size: 14.5px;
    color: var(--ink);
  }
  .accplan {
    font-size: 12.5px;
    color: var(--mut);
  }
  .caret {
    color: var(--mut);
    font-size: 12px;
  }
</style>
