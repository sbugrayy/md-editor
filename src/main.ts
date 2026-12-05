import './styles/app.css';
import './styles/markdown.css';
import { DocState } from './document/state';
import { FileWatcher } from './document/watch';
import { Tabs } from './document/tabs';
import { renderTabBar } from './view/tabbar';
import { buildMenus, type MenuContext } from './view/menu';
import { clampSplit } from './view/split';
import { mountMenuBar } from './view/menubar';
import { addRecent, loadPrefs, removeRecent, savePrefs, stepZoom, type Prefs, ZOOM_STEPS } from './prefs';
import { renderMermaidBlocks, rerenderMermaid, resetMermaidTheme } from './markdown/mermaid';
import { renderMarkdown } from './markdown/render';
import type { FormatCommand, LiveEditor } from './editor/types';
import type { Platform } from './platform/types';
import { applyLocale, strings } from './strings';
import { needsCheck, parseLatestRelease, SNOOZE_MS, updateToShow } from './update';
import { addCopyButtons, copyText } from './view/codecopy';
import { rewriteLocalImages } from './view/images';
import { classifyLink, findAnchor } from './view/links';
import {
  activeIndex,
  clampOutlineWidth,
  type Heading,
  headingsFromDom,
  headingsFromSource,
  renderOutline,
  setActive,
} from './view/outline';
import { clearHighlight, findAll, highlight } from './view/search';
import { elementForLine, pixelOffsetForLine, topSourceLine } from './view/position';
import { renderRecent } from './view/recent';
import { isReloadKey, matchShortcut } from './view/shortcuts';
import { ISSUES_URL, REPO_URL } from './links';
import { applyTheme, type ThemePref, watchSystemTheme } from './theme';
import { hydrateIcons, icon } from './ui/icons';
import { countStats } from './view/stats';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

async function loadPlatform(): Promise<Platform> {
  if (import.meta.env.DEV && !('__TAURI_INTERNALS__' in window)) {
    return (await import('./platform/mock')).createMockPlatform();
  }
  return (await import('./platform/tauri')).createTauriPlatform();
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const NARROW_PX = 720;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isMarkdownPath = (p: string) => /\.(md|markdown)$/i.test(p);

function startApp(platform: Platform): void {
  applyLocale(navigator.language, platform.isMac);
  hydrateIcons();
  const toggleBtn = $<HTMLButtonElement>('#toggle');
  const sourceBtn = $<HTMLButtonElement>('#source');
  const topbar = $('#topbar');
  const toolbar = $('#toolbar');
  const statusbar = $('#statusbar');
  const welcome = $('#welcome');
  const viewer = $('#viewer');
  const article = $('.markdown-body');
  const editorHost = $('#editor');
  /** The live editor, created the first time the user switches to edit mode. */
  let live: LiveEditor | null = null;
  const outlineNav = $('#outline');
  const outlineList = $('#outline ul');
  const outlineBtn = $<HTMLButtonElement>('#outline-toggle');
  const splitBtn = $<HTMLButtonElement>('#split-toggle');
  const splitDivider = $('#split-divider');

  const findbar = $('#findbar');
  const findInput = $<HTMLInputElement>('#find-input');
  const findCount = $('#find-count');

  const prefs: Prefs = loadPrefs(storage());
  /** Saves only the fields that changed, on top of what other windows may have saved since. */
  function persist(patch: Partial<Prefs>): void {
    Object.assign(prefs, patch);
    savePrefs(storage(), { ...loadPrefs(storage()), ...patch });
  }

  function applyZoom(): void {
    document.documentElement.style.setProperty('--doc-zoom', String(prefs.zoom / 100));
    $('#zoom-value').textContent = `${prefs.zoom}%`;
    $<HTMLButtonElement>('#zoom-out').disabled = prefs.zoom <= ZOOM_STEPS[0];
    $<HTMLButtonElement>('#zoom-in').disabled = prefs.zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1];
  }
  function zoom(dir: 1 | -1 | 0): void {
    persist({ zoom: stepZoom(prefs.zoom, dir) });
    editTops = null;
    applyZoom();
    live?.remeasure();
    requestAnimationFrame(() => live?.remeasure()); // once the new size is laid out
    scheduleSpy();
  }
  applyZoom();

  function showRecent(): void {
    renderRecent($('#recent'), prefs.recent, (path) => void openRecent(path));
  }

  async function openRecent(path: string): Promise<void> {
    if (!(await loadPath(path, true))) {
      persist({ recent: removeRecent(loadPrefs(storage()).recent, path) });
      showRecent();
    }
  }

  /** One open document: its text, view state and file watcher. */
  interface Tab {
    id: number;
    path: string;
    doc: DocState;
    mode: 'read' | 'edit' | 'split';
    /** Whether the editor showed the source before the split view forced it on. */
    sourceBeforeSplit: boolean;
    /** Editor snapshot (text, selection, undo history, scroll), kept while another tab is shown. */
    editorState: unknown | null;
    readScroll: number;
    watcher: FileWatcher;
    /** The file changed on disk while this tab was in the background. */
    pendingChange: boolean;
  }
  const tabs = new Tabs<Tab>();
  let nextTabId = 1;
  /** Mirrors of the active tab, so the rest of this file reads as before. */
  let doc: DocState | null = null;
  let mode: 'read' | 'edit' | 'split' = 'read';
  /** The tab whose text the shared editor currently holds. */
  let editorOwner: Tab | null = null;
  let renderSeq = 0;
  let headings: Heading[] = [];
  let overlayOpen = false; // narrow windows: outline shown over the content
  let spyPausedUntil = 0;

  // ---- Static labels ---------------------------------------------------------

  const setText = (sel: string, text: string) => void ($(sel).textContent = text);
  setText('#wl-title', strings.welcomeTitle);
  setText('#wl-desc', strings.welcomeDesc);
  setText('#drop-title', strings.dropTitle);
  setText('#drop-hint', strings.dropHint);
  setText('#open-label', strings.openFile);
  setText('#new-label', strings.newDocument);
  setText('#drop-overlay-text', strings.dropToOpen);
  setText('#set-theme-title', strings.theme);
  setText('#set-size-title', strings.textSize);
  setText('#set-about-title', strings.about);
  $('#open').title = strings.openTooltip;
  $('#welcome-settings').title = strings.settingsTooltip;
  $('#welcome-settings').setAttribute('aria-label', strings.settings);
  $('#settings-btn').title = strings.settingsTooltip;
  $('#settings-btn').setAttribute('aria-label', strings.settings);
  $('#settings-panel').setAttribute('aria-label', strings.settings);
  const splitTip = `${strings.splitView} (${platform.isMac ? 'Cmd' : 'Ctrl'}+\\)`;
  splitBtn.title = splitTip;
  splitBtn.setAttribute('aria-label', strings.splitView);
  splitDivider.setAttribute('aria-label', strings.splitView);
  $('#find-open').title = strings.findTooltip;
  $('#find-open').setAttribute('aria-label', strings.find);
  for (const [id, label] of [['#zoom-out', strings.zoomOutLabel], ['#zoom-in', strings.zoomInLabel]] as const) {
    $(id).title = label;
    $(id).setAttribute('aria-label', label);
  }
  toolbar.setAttribute('aria-label', strings.formatting);
  const themeLabels: Record<ThemePref, string> = { system: strings.themeSystem, dark: strings.themeDark, light: strings.themeLight };
  document.querySelectorAll<HTMLElement>('[data-theme-pref]').forEach((b) => {
    b.querySelector('.seg-label')!.textContent = themeLabels[b.dataset.themePref as ThemePref];
  });
  const toolLabels: Record<FormatCommand, [string, string]> = {
    bold: [strings.fmtBold, strings.boldTooltip],
    italic: [strings.fmtItalic, strings.italicTooltip],
    strike: [strings.fmtStrike, strings.fmtStrike],
    code: [strings.fmtCodeBlock, strings.fmtCodeBlock],
    heading: [strings.fmtHeading, strings.fmtHeading],
    link: [strings.fmtLink, strings.linkTooltip],
    image: [strings.fmtImage, strings.fmtImage],
    quote: [strings.fmtQuote, strings.fmtQuote],
    codeBlock: [strings.fmtCodeBlock, strings.fmtCodeBlock],
    bulletList: [strings.fmtBullets, strings.fmtBullets],
    numberedList: [strings.fmtNumbers, strings.fmtNumbers],
    table: [strings.fmtTable, strings.fmtTable],
  };
  toolbar.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach((b) => {
    const [label, tip] = toolLabels[b.dataset.cmd as FormatCommand];
    b.title = tip;
    b.setAttribute('aria-label', label);
    b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection and focus in the text
    b.addEventListener('click', () => live?.runCommand(b.dataset.cmd as FormatCommand));
  });
  for (const [id, text, url] of [
    ['#link-issues', strings.reportIssue, ISSUES_URL],
    ['#link-project', strings.projectPage, REPO_URL],
    ['#set-issues', strings.reportIssue, ISSUES_URL],
    ['#set-project', strings.projectPage, REPO_URL],
  ] as const) {
    const btn = $(id);
    btn.textContent = text;
    btn.addEventListener('click', () => platform.openUrl(url).catch(reportError));
  }
  void platform.appVersion().then((v) => {
    setText('#welcome-version', `Mdot ${v}`);
    setText('#set-version', strings.version(v));
  });

  // ---- Theme and settings ------------------------------------------------------

  function showThemeChoice(): void {
    document.querySelectorAll<HTMLElement>('[data-theme-pref]').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.themePref === prefs.theme));
    });
  }
  function setTheme(pref: ThemePref): void {
    persist({ theme: pref });
    applyTheme(pref);
    showThemeChoice();
    resetMermaidTheme();
    if (mode === 'read') void rerenderMermaid(article);
  }
  applyTheme(prefs.theme);
  showThemeChoice();
  // Following the system: re-apply when the OS switches between light and dark.
  watchSystemTheme(() => {
    if (prefs.theme === 'system') setTheme('system');
  });
  document.querySelectorAll<HTMLElement>('[data-theme-pref]').forEach((b) =>
    b.addEventListener('click', () => setTheme(b.dataset.themePref as ThemePref)),
  );
  $('#zoom-out').addEventListener('click', () => zoom(-1));
  $('#zoom-in').addEventListener('click', () => zoom(1));

  const settingsPanel = $('#settings-panel');
  let settingsAnchor: HTMLElement | null = null;
  function closeSettings(restoreFocus = true): void {
    if (settingsPanel.hidden) return;
    settingsPanel.hidden = true;
    settingsAnchor?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) settingsAnchor?.focus();
  }
  function openSettings(anchor: HTMLElement): void {
    if (!settingsPanel.hidden && settingsAnchor === anchor) return closeSettings();
    settingsAnchor?.setAttribute('aria-expanded', 'false');
    settingsAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    const r = anchor.getBoundingClientRect();
    settingsPanel.style.top = `${r.bottom + 6}px`;
    settingsPanel.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    settingsPanel.hidden = false;
    applyZoom();
    settingsPanel.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }
  for (const id of ['#settings-btn', '#welcome-settings']) {
    $(id).addEventListener('click', (e) => {
      e.stopPropagation();
      openSettings(e.currentTarget as HTMLElement);
    });
  }
  settingsPanel.addEventListener('click', (e) => e.stopPropagation());
  window.addEventListener('click', () => closeSettings(false));
  window.addEventListener('resize', () => closeSettings(false));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !settingsPanel.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeSettings();
    }
  });

  // ---- Title, save state and counts ----------------------------------------------

  let statsTimer = 0;
  function updateStats(now = false): void {
    clearTimeout(statsTimer);
    const run = () => {
      if (!doc) return;
      const st = countStats(doc.body);
      setText('#status-words', strings.words(st.words));
      setText('#status-chars', strings.characters(st.characters));
      setText('#status-lines', strings.lines(st.lines));
    };
    if (now) run();
    else statsTimer = window.setTimeout(run, 150);
  }

  function renderChrome(): void {
    const name = doc?.fileName ?? '';
    const nameEl = $('#doc-name');
    nameEl.textContent = name || strings.appName;
    nameEl.title = doc?.path ?? '';
    $('#dirty-dot').hidden = !doc?.dirty;
    const state = saving ? 'saving' : doc?.dirty ? 'unsaved' : 'saved';
    const saveEl = $('#status-save');
    saveEl.dataset.state = state;
    saveEl.textContent = { saved: strings.statusSaved, unsaved: strings.statusUnsaved, saving: strings.statusSaving }[state];
    setText('#status-type', name.match(/\.[^.]+$/)?.[0] ?? '.md');
    renderTabs();
  }

  function updateTitle(): void {
    const name = doc?.fileName;
    const title = name ? `${doc!.dirty ? '• ' : ''}${name} — ${strings.appName}` : strings.appName;
    document.title = title;
    void platform.setTitle(title);
    renderChrome();
  }

  function showMode(): void {
    const hasDoc = doc !== null;
    const active = tabs.active();
    if (active) active.mode = mode;
    tabbar.hidden = !hasDoc;
    welcome.hidden = hasDoc;
    topbar.hidden = !hasDoc;
    statusbar.hidden = !hasDoc;
    const editing = hasDoc && mode !== 'read';
    const split = hasDoc && splitActive();
    toolbar.hidden = !editing;
    document.body.classList.toggle('has-doc', hasDoc);
    document.body.classList.toggle('mode-edit', editing);
    document.body.classList.toggle('mode-split', split);
    toggleBtn.hidden = !hasDoc;
    viewer.hidden = !hasDoc || (mode !== 'read' && !split);
    editorHost.hidden = !hasDoc || mode === 'read';
    sourceBtn.hidden = !editing || split;
    splitBtn.hidden = !hasDoc;
    splitBtn.setAttribute('aria-pressed', String(mode === 'split'));
    splitDivider.hidden = !split;
    shownSplit = split;
    applySplitRatio();
    setText('#source-label', strings.sourceView);
    sourceBtn.title = strings.sourceViewTooltip;
    setText('#toggle-label', mode === 'read' ? strings.edit : strings.preview);
    $('#toggle-icon').replaceChildren(icon(mode === 'read' ? 'pencil' : 'eye'));
    toggleBtn.title = mode === 'read' ? strings.editTooltip : strings.previewTooltip;
    updateOutlineVisibility();
    renderChrome();
    updateStats(true);
  }

  // ---- Outline -------------------------------------------------------------

  const isNarrow = () => window.innerWidth < NARROW_PX;

  function updateOutlineVisibility(): void {
    const available = doc !== null && headings.length >= 2;
    const open = available && (isNarrow() ? overlayOpen : prefs.outlineOpen);
    outlineBtn.hidden = !available;
    outlineBtn.title = strings.outlineTooltip;
    outlineBtn.setAttribute('aria-label', strings.outlineToggle);
    outlineBtn.setAttribute('aria-expanded', String(open));
    outlineNav.hidden = !open;
    outlineNav.setAttribute('aria-label', strings.outline);
    document.body.classList.toggle('outline-open', open && !isNarrow());
    document.body.classList.toggle('outline-overlay', open && isNarrow());
    applySplitRatio();
  }

  function toggleOutline(): void {
    if (!doc) return;
    if (isNarrow()) overlayOpen = !overlayOpen;
    else persist({ outlineOpen: !prefs.outlineOpen });
    updateOutlineVisibility();
    updateActiveHeading();
  }

  function setHeadings(list: Heading[]): void {
    headings = list;
    editTops = null;
    renderOutline(outlineList, headings, selectHeading);
    updateOutlineVisibility();
    updateActiveHeading();
  }

  /** Content-space tops of the outline headings in the editor (cached until text or layout changes). */
  let editTops: number[] | null = null;
  function headingTopsInEditor(): number[] {
    // Not cached: the editor refines line heights as it scrolls, and cached tops drift.
    editTops = live ? live.lineTops(headings.map((h) => h.line ?? 0)) : [];
    return editTops;
  }

  function selectHeading(h: Heading, index: number): void {
    spyPausedUntil = Date.now() + 400;
    setActive(outlineList, index);
    if (mode === 'read') {
      article.querySelectorAll('h1, h2, h3')[index]?.scrollIntoView({ block: 'start' });
    } else if (h.line !== undefined && live) {
      live.scrollToLine(h.line, { caret: true, margin: 24 });
      live.focus();
    }
    if (isNarrow()) {
      overlayOpen = false;
      updateOutlineVisibility();
    }
  }

  function updateActiveHeading(): void {
    if (outlineNav.hidden || Date.now() < spyPausedUntil) return;
    const scrollTop = mode === 'read' ? viewer.scrollTop : (live?.scrollTop() ?? 0);
    if (scrollTop < 1) {
      setActive(outlineList, headings.length ? 0 : -1); // at the very top the first heading is current
      return;
    }
    if (mode === 'read') {
      const base = viewer.getBoundingClientRect().top;
      const tops = [...article.querySelectorAll('h1, h2, h3')].map((el) => el.getBoundingClientRect().top - base);
      setActive(outlineList, activeIndex(tops, viewer.clientHeight * 0.3));
    } else {
      const tops = headingTopsInEditor().map((t) => t - scrollTop);
      setActive(outlineList, activeIndex(tops, (live?.viewportHeight() ?? 0) * 0.3));
    }
  }

  let spyFrame = 0;
  const scheduleSpy = () => {
    if (spyFrame) return;
    spyFrame = requestAnimationFrame(() => {
      spyFrame = 0;
      updateActiveHeading();
    });
  };
  viewer.addEventListener('scroll', scheduleSpy);
  window.addEventListener('resize', () => {
    editTops = null;
    updateOutlineVisibility();
    scheduleSpy();
  });
  outlineBtn.addEventListener('click', toggleOutline);

  // ---- Find ----------------------------------------------------------------

  let marks: HTMLElement[] = [];
  let textHits: number[] = [];
  let current = 0;

  function findLabels(): void {
    findInput.placeholder = strings.findPlaceholder;
    findInput.setAttribute('aria-label', strings.find);
    $('#find-prev').title = strings.previous;
    $('#find-next').title = strings.next;
    $('#find-close').title = strings.closeFind;
  }

  function hitCount(): number {
    return mode === 'read' ? marks.length : textHits.length;
  }

  function showCurrent(scroll: boolean): void {
    const n = hitCount();
    findCount.textContent = !findInput.value ? '' : n === 0 ? strings.noMatches : `${current + 1} / ${n}`;
    if (n === 0) return;
    if (mode === 'read') {
      marks.forEach((m, i) => m.classList.toggle('current', i === current));
      if (scroll) marks[current].scrollIntoView({ block: 'center' });
    } else {
      // The editor draws its selection even while the find box has focus.
      const start = textHits[current];
      live?.select(start, start + findInput.value.length, scroll);
    }
  }

  /** Recount matches after the text changed, without moving the caret. */
  function refreshEditHits(): void {
    if (findbar.hidden || mode === 'read') return;
    textHits = findAll(live?.getText() ?? '', findInput.value);
    current = Math.min(current, Math.max(0, textHits.length - 1));
    const n = textHits.length;
    findCount.textContent = !findInput.value ? '' : n === 0 ? strings.noMatches : `${current + 1} / ${n}`;
  }

  function runSearch(scroll = true): void {
    clearHighlight(article);
    marks = [];
    textHits = [];
    current = 0;
    if (findbar.hidden) return;
    const q = findInput.value;
    if (mode === 'read') marks = highlight(article, q);
    else textHits = findAll(live?.getText() ?? '', q);
    showCurrent(scroll);
  }

  function step(dir: 1 | -1): void {
    const n = hitCount();
    if (n === 0) return;
    current = (current + dir + n) % n;
    showCurrent(true);
  }

  function openFind(): void {
    if (!doc) return;
    findLabels();
    findbar.hidden = false;
    const selected = mode !== 'read' ? (live?.selectedText() ?? '') : '';
    if (selected && !selected.includes('\n')) findInput.value = selected;
    findInput.focus();
    findInput.select();
    runSearch();
  }

  function closeFind(): void {
    findbar.hidden = true;
    clearHighlight(article);
    marks = [];
    textHits = [];
    if (mode !== 'read') live?.focus();
  }

  let findTimer = 0;
  findInput.addEventListener('input', () => {
    clearTimeout(findTimer);
    findTimer = window.setTimeout(() => {
      findTimer = 0;
      runSearch();
    }, 150);
  });
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(findTimer);
      if (findTimer) {
        findTimer = 0;
        runSearch(false);
      }
      step(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeFind();
    }
  });
  $('#find-prev').addEventListener('click', () => step(-1));
  $('#find-next').addEventListener('click', () => step(1));
  $('#find-close').addEventListener('click', closeFind);
  $('#find-open').addEventListener('click', () => (findbar.hidden ? openFind() : closeFind()));

  // ---- Outline width ---------------------------------------------------------

  const resizer = $('#outline-resizer');
  function applyOutlineWidth(width: number): void {
    document.documentElement.style.setProperty('--outline-w', `${clampOutlineWidth(width, window.innerWidth)}px`);
    editTops = null;
  }
  applyOutlineWidth(prefs.outlineWidth);
  resizer.tabIndex = 0;
  resizer.setAttribute('aria-label', strings.outline);
  resizer.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const width = clampOutlineWidth(prefs.outlineWidth + (e.key === 'ArrowRight' ? 16 : -16), window.innerWidth);
    persist({ outlineWidth: Math.max(160, width) });
    applyOutlineWidth(width);
  });
  resizer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // left button only
    e.preventDefault();
    resizer.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const left = outlineNav.getBoundingClientRect().left;
    let width = prefs.outlineWidth;
    const move = (ev: PointerEvent) => {
      width = clampOutlineWidth(ev.clientX - left, window.innerWidth);
      applyOutlineWidth(width);
    };
    const up = () => {
      resizer.removeEventListener('pointermove', move);
      resizer.removeEventListener('pointerup', up);
      resizer.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing');
      persist({ outlineWidth: Math.max(160, width) }); // narrow windows may clamp below the saved minimum
      scheduleSpy();
    };
    resizer.addEventListener('pointermove', move);
    resizer.addEventListener('pointerup', up);
    resizer.addEventListener('pointercancel', up);
  });
  resizer.addEventListener('dblclick', () => {
    persist({ outlineWidth: 240 });
    applyOutlineWidth(240);
  });
  window.addEventListener('resize', () => applyOutlineWidth(prefs.outlineWidth));

  let sourceTimer = 0;
  function refreshSourceHeadings(): void {
    clearTimeout(sourceTimer);
    sourceTimer = window.setTimeout(() => setHeadings(headingsFromSource(live?.getText() ?? '')), 300);
  }

  async function render(): Promise<void> {
    if (!doc) return;
    const seq = ++renderSeq;
    const html = await renderMarkdown(doc.body);
    if (seq !== renderSeq) return; // a newer render started meanwhile
    article.innerHTML = html;
    if (doc.path) rewriteLocalImages(article, doc.path, platform.imageUrl);
    addCopyButtons(article, copyText);
    setHeadings(headingsFromDom(article));
    if (!findbar.hidden) runSearch(false);
    await renderMermaidBlocks(article);
  }

  // ---- Tabs --------------------------------------------------------------------

  const tabbar = $('#tabbar');
  let tabSig = '';
  function renderTabs(): void {
    const infos = tabs.list.map((t) => ({
      id: t.id,
      name: t.doc.fileName ?? strings.appName,
      title: t.path,
      dirty: t.doc.dirty,
      active: t.id === tabs.activeId,
    }));
    const sig = JSON.stringify(infos);
    if (sig === tabSig) return; // typing rebuilds nothing until a name, dot or selection changes
    tabSig = sig;
    renderTabBar(tabbar, infos, { select: (id) => void activateTab(id), close: (id) => void closeTab(id), closeLabel: strings.closeTab });
  }

  /** Remembers what the user sees in the tab being left (scroll and the editor snapshot). */
  function saveTabState(tab: Tab | null): void {
    if (!tab) return;
    if (mode === 'read') tab.readScroll = viewer.scrollTop;
    if (live && editorOwner === tab) tab.editorState = live.saveState();
  }

  /** Puts the tab's text into the shared editor (its snapshot when it has one). */
  function attachEditor(ed: LiveEditor, tab: Tab): void {
    if (editorOwner !== tab) {
      ed.restoreState(tab.editorState, tab.doc.body);
      editorOwner = tab;
    } else if (ed.getText() !== tab.doc.body) ed.setText(tab.doc.body);
    else ed.remeasure(); // same text as last time: the undo history stays
  }

  async function showTab(tab: Tab): Promise<void> {
    doc = tab.doc;
    mode = tab.mode;
    showMode();
    updateTitle();
    if (mode === 'read') {
      await render();
      if (tabs.active() !== tab) return;
      viewer.scrollTop = tab.readScroll;
    } else {
      const ed = await ensureEditor();
      if (tabs.active() !== tab) return;
      attachEditor(ed, tab);
      if (mode === 'split') ed.setSourceMode(true);
      setHeadings(headingsFromSource(tab.doc.body));
      if (!findbar.hidden) runSearch(false);
      ed.focus();
      if (mode === 'split') {
        await render();
        syncScroll('editor', true);
      }
    }
    updateActiveHeading();
    void tab.watcher.check();
    if (tab.pendingChange) {
      tab.pendingChange = false;
      await onOutsideChange(tab);
    }
  }

  async function activateTab(id: number): Promise<void> {
    const cur = tabs.active();
    if (!cur || cur.id === id || !tabs.list.some((t) => t.id === id)) return;
    saveTabState(cur);
    tabs.activate(id);
    await showTab(tabs.active()!);
  }

  async function closeTab(id: number): Promise<void> {
    const tab = tabs.list.find((t) => t.id === id);
    if (!tab || !(await confirmLeave(tab))) return;
    const wasActive = tabs.activeId === id;
    if (editorOwner === tab) editorOwner = null;
    tabs.close(id);
    if (!wasActive) return renderTabs();
    const next = tabs.active();
    if (next) return showTab(next);
    doc = null;
    mode = 'read';
    findbar.hidden = true;
    showMode();
    updateTitle();
    showRecent();
  }

  // ---- Outside changes -------------------------------------------------------

  let saving = false;
  let asking = false;

  async function askReload(tab: Tab): Promise<boolean> {
    if (asking) return false;
    asking = true;
    try {
      return (await platform.confirmReload(tab.doc.fileName ?? strings.appName)) === 'reload';
    } finally {
      asking = false;
    }
  }

  /** `confirmed`: the user already agreed to drop their edits. */
  async function reloadFromDisk(tab: Tab, confirmed: boolean): Promise<void> {
    const before = tab.doc.body;
    let raw: string;
    try {
      raw = await platform.readDocument(tab.path);
    } catch {
      return; // gone or unreadable: keep what is on screen
    }
    if (!tabs.list.includes(tab)) return; // closed meanwhile
    if (tabs.active() !== tab) {
      tab.pendingChange = true; // another tab was shown meanwhile: look again when this one is back
      return;
    }
    // Typed while we were reading? Then those edits must not vanish silently.
    if (!confirmed && tab.doc.body !== before && !(await askReload(tab))) return;
    tab.editorState = null; // its undo history refers to the old text
    if (mode === 'read') {
      const ratio = scrollRatio(viewer);
      tab.doc.load(tab.path, raw);
      await render();
      applyRatio(viewer, ratio);
    } else {
      tab.doc.load(tab.path, raw);
      live?.setText(tab.doc.body); // keeps selection (clamped) and scroll; history starts over
      setHeadings(headingsFromSource(tab.doc.body));
      refreshEditHits(); // find offsets refer to the old text
      if (mode === 'split') await render();
    }
    updateTitle();
    updateStats(true);
  }

  async function onOutsideChange(tab: Tab): Promise<void> {
    if (saving || asking) return;
    const confirmed = tab.doc.dirty;
    if (confirmed && !(await askReload(tab))) return;
    await reloadFromDisk(tab, confirmed);
  }

  /** The file of `tab` changed on disk: handle it now when shown, otherwise when its tab is next opened. */
  function onTabFileChanged(tab: Tab): void {
    if (!tabs.list.includes(tab)) return;
    if (tabs.active() === tab) void onOutsideChange(tab);
    else tab.pendingChange = true;
  }

  window.setInterval(() => void tabs.active()?.watcher.check(), 2000);

  /** Opens `path` in a tab (or shows the tab that already has it); resolves false if it could not be read. */
  async function loadPath(path: string, fromRecent = false): Promise<boolean> {
    const open = tabs.findByPath(path);
    if (open) {
      await activateTab(open.id);
      return true;
    }
    // Stamp first: a change made while we read is then noticed by the next check.
    const stamp = await platform.documentStamp(path).catch(() => null);
    let raw: string;
    try {
      raw = await platform.readDocument(path);
    } catch (e) {
      await platform.showError((fromRecent ? strings.fileMissing + path + '\n\n' : strings.openFailed) + errorText(e));
      return false;
    }
    const raced = tabs.findByPath(path); // the same file was opened while we were reading
    if (raced) {
      await activateTab(raced.id);
      return true;
    }
    persist({ recent: addRecent(loadPrefs(storage()).recent, path) });
    saveTabState(tabs.active());
    const tab: Tab = {
      id: nextTabId++,
      path,
      doc: new DocState(path, raw),
      mode: 'read',
      sourceBeforeSplit: false,
      editorState: null,
      readScroll: 0,
      pendingChange: false,
      watcher: new FileWatcher(
        (p) => platform.documentStamp(p),
        () => onTabFileChanged(tab),
      ),
    };
    tabs.add(tab);
    tab.watcher.watch(path, stamp);
    doc = tab.doc;
    mode = 'read';
    showMode();
    viewer.scrollTop = 0;
    updateTitle();
    await platform.documentLoaded();
    await render();
    return true;
  }

  async function save(tab: Tab | null = tabs.active()): Promise<boolean> {
    if (!tab) return false;
    saving = true;
    renderChrome();
    try {
      await tab.doc.save(platform.saveDocument);
      tab.watcher.acknowledge(await platform.documentStamp(tab.path).catch(() => null));
      updateTitle();
      return true;
    } catch (e) {
      await platform.showError(strings.saveFailed + errorText(e));
      return false;
    } finally {
      saving = false;
      renderChrome();
    }
  }

  /** Resolves true when it is fine to close this tab. */
  async function confirmLeave(tab: Tab): Promise<boolean> {
    if (!tab.doc.dirty) return true;
    if (tabs.activeId !== tab.id) await activateTab(tab.id); // show what is being asked about
    const answer = await platform.confirmUnsaved(tab.doc.fileName ?? strings.appName);
    if (answer === 'save') return save(tab);
    return answer === 'discard';
  }

  /** Resolves true when every tab may close (the window is closing). */
  async function confirmAllLeave(): Promise<boolean> {
    for (const tab of [...tabs.list]) if (!(await confirmLeave(tab))) return false;
    return true;
  }

  const isAtBottom = (el: HTMLElement) => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop <= 1;

  function scrollRatio(el: HTMLElement): number {
    const max = el.scrollHeight - el.clientHeight;
    return max > 0 ? el.scrollTop / max : 0;
  }
  function applyRatio(el: HTMLElement, ratio: number): void {
    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
  }

  let editorLoading: Promise<LiveEditor> | null = null;
  /** The editor, loaded once (two quick Ctrl+E presses must not create two). */
  function ensureEditor(): Promise<LiveEditor> {
    editorLoading ??= loadEditor();
    return editorLoading;
  }

  async function loadEditor(): Promise<LiveEditor> {
    const { createLiveEditor } = await import('./editor/live');
    const ed = createLiveEditor(editorHost, {
      imageUrl: platform.imageUrl,
      docPath: () => doc?.path ?? null,
      openLink: (href) => openHref(href),
    });
    ed.onChange((text) => {
      editorOwner?.doc.setBody(text);
      updateTitle();
      updateStats();
      editTops = null;
      refreshSourceHeadings();
      refreshEditHits();
      schedulePreview();
    });
    ed.onScroll(() => {
      scheduleSpy();
      syncScroll('editor');
    });
    ed.onSourceModeChange((on) => sourceBtn.setAttribute('aria-pressed', String(on)));
    live = ed;
    if (import.meta.env.DEV) (window as unknown as { __mdTest: { editor: LiveEditor } }).__mdTest.editor = ed;
    return ed;
  }

  let opening = false;
  /** The mode change in progress; the split toggle waits for it instead of being dropped. */
  let modeBusy: Promise<unknown> = Promise.resolve();
  async function toggle(): Promise<void> {
    if (!doc || opening) return; // ignore presses while the editor is opening
    opening = mode === 'read';
    const run = switchMode().finally(() => (opening = false));
    modeBusy = run.catch(() => {});
    await run;
  }

  /** Edit or split view is wanted but the window is too narrow: the editor is shown alone. */
  function splitActive(): boolean {
    return mode === 'split' && !isNarrow();
  }

  /** `target`: which editing view to open when coming from reading. */
  async function switchMode(target: 'edit' | 'split' = 'edit'): Promise<void> {
    if (!doc) return;
    const tab = tabs.active()!;
    if (mode === 'read') {
      // Open the editor at the line that is at the top of the reading view, caret included.
      const line = viewer.scrollTop < 1 ? 0 : topSourceLine(article, viewer.getBoundingClientRect().top);
      const atBottom = isAtBottom(viewer);
      const ed = await ensureEditor();
      mode = target;
      showMode(); // visible first, so the editor can measure its lines
      attachEditor(ed, tab); // same text as last time: keeps the undo history
      if (target === 'split') enterSourceForSplit(ed, tab);
      setHeadings(headingsFromSource(doc.body));
      if (!findbar.hidden) runSearch(false);
      await new Promise(requestAnimationFrame);
      // Leave a little room above the line so the toolbar buttons don't cover it.
      ed.scrollToLine(line, { caret: true, margin: 24 });
      if (atBottom) ed.scrollToBottom();
      ed.focus();
      updateActiveHeading();
    } else {
      const atBottom = !!live && live.atBottom();
      const line = !live || live.scrollTop() < 1 ? 0 : live.lineAtTop();
      if (live) leaveSourceForSplit(live, tab);
      mode = 'read';
      showMode();
      await render();
      const el = line === 0 ? null : elementForLine(article, line);
      viewer.scrollTop = el
        ? viewer.scrollTop + el.getBoundingClientRect().top - viewer.getBoundingClientRect().top + pixelOffsetForLine(el, line)
        : 0;
      if (atBottom) viewer.scrollTop = viewer.scrollHeight;
      updateActiveHeading();
    }
  }

  // ---- Split view ------------------------------------------------------------------

  /** The split shows plain source on the left; remember what the editor showed before. */
  function enterSourceForSplit(ed: LiveEditor, tab: Tab): void {
    tab.sourceBeforeSplit = ed.isSourceMode();
    ed.setSourceMode(true);
  }
  function leaveSourceForSplit(ed: LiveEditor, tab: Tab): void {
    if (mode === 'split') ed.setSourceMode(tab.sourceBeforeSplit);
  }

  async function toggleSplit(): Promise<void> {
    await modeBusy;
    if (!doc) return;
    const tab = tabs.active()!;
    if (mode === 'split') {
      if (live) leaveSourceForSplit(live, tab);
      mode = 'edit';
      showMode();
      live?.remeasure();
      live?.focus();
      return;
    }
    if (isNarrow()) return toast(strings.splitNeedsRoom);
    if (mode === 'read') {
      opening = true;
      const run = switchMode('split').finally(() => (opening = false));
      modeBusy = run.catch(() => {});
      await run;
    } else if (live) {
      enterSourceForSplit(live, tab);
      mode = 'split';
      showMode();
      live.remeasure();
    }
    await render();
    syncScroll('editor', true);
    live?.focus();
  }

  let shownSplit = false;
  function applySplitRatio(): void {
    const avail = window.innerWidth - (document.body.classList.contains('outline-open') ? outlineNav.offsetWidth : 0);
    const ratio = clampSplit(prefs.splitRatio, avail);
    document.body.style.setProperty('--split', String(ratio));
  }

  let previewTimer = 0;
  /** Re-renders the preview shortly after typing stops; an older render is dropped by `renderSeq`. */
  function schedulePreview(): void {
    if (!splitActive()) return;
    clearTimeout(previewTimer);
    previewTimer = window.setTimeout(async () => {
      await render();
      syncScroll('editor', true);
    }, 150);
  }

  let ignoreEditorScrollUntil = 0;
  let ignoreViewerScrollUntil = 0;
  /** Keeps the other pane at the same place in the document. Scrolling one pane scrolls the other, once. */
  function syncScroll(from: 'editor' | 'viewer', force = false): void {
    if (!splitActive() || !live) return;
    const now = performance.now();
    if (from === 'editor') {
      if (!force && now < ignoreEditorScrollUntil) return;
      ignoreViewerScrollUntil = now + 120;
      const line = live.scrollTop() < 1 ? 0 : live.lineAtTop();
      const el = line === 0 ? null : elementForLine(article, line);
      viewer.scrollTop = live.atBottom()
        ? viewer.scrollHeight
        : el
          ? viewer.scrollTop + el.getBoundingClientRect().top - viewer.getBoundingClientRect().top + pixelOffsetForLine(el, line)
          : 0;
    } else {
      if (now < ignoreViewerScrollUntil) return;
      ignoreEditorScrollUntil = now + 120;
      if (viewer.scrollTop < 1) live.scrollToLine(0);
      else if (isAtBottom(viewer)) live.scrollToBottom();
      else live.scrollToLine(topSourceLine(article, viewer.getBoundingClientRect().top));
    }
  }

  splitBtn.addEventListener('click', () => void toggleSplit());
  viewer.addEventListener('scroll', () => syncScroll('viewer'));

  // The divider: drag, arrow keys, double-click for half and half.
  function setSplitRatio(ratio: number, save: boolean): void {
    const avail = window.innerWidth - (document.body.classList.contains('outline-open') ? outlineNav.offsetWidth : 0);
    const clamped = clampSplit(ratio, avail);
    prefs.splitRatio = clamped;
    if (save) persist({ splitRatio: clamped });
    applySplitRatio();
    splitDivider.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    live?.remeasure();
  }
  splitDivider.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setSplitRatio(prefs.splitRatio + (e.key === 'ArrowRight' ? 0.03 : -0.03), true);
  });
  splitDivider.addEventListener('dblclick', () => setSplitRatio(0.5, true));
  splitDivider.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    splitDivider.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing');
    const left = outlineNav.hidden ? 0 : outlineNav.offsetWidth;
    const move = (ev: PointerEvent) => setSplitRatio((ev.clientX - left) / (window.innerWidth - left), false);
    const up = () => {
      splitDivider.removeEventListener('pointermove', move);
      splitDivider.removeEventListener('pointerup', up);
      splitDivider.removeEventListener('pointercancel', up);
      document.body.classList.remove('resizing');
      persist({ splitRatio: prefs.splitRatio });
    };
    splitDivider.addEventListener('pointermove', move);
    splitDivider.addEventListener('pointerup', up);
    splitDivider.addEventListener('pointercancel', up);
  });
  // A window that becomes too narrow shows the editor alone, and the split returns when it widens.
  window.addEventListener('resize', () => {
    if (mode === 'split' && splitActive() !== shownSplit) {
      showMode();
      if (splitActive()) void render();
    } else applySplitRatio();
  });

  async function newDocument(): Promise<void> {
    const path = await platform.createDocument(strings.newDocumentName).catch((e) => (reportError(e), null));
    if (path && (await loadPath(path))) await toggle(); // a new document opens ready to type in
  }

  async function pickAndOpen(): Promise<void> {
    const path = await platform.pickFile();
    if (path) await loadPath(path);
  }

  function switchTabBy(dir: 1 | -1): void {
    const list = tabs.list;
    const i = list.findIndex((t) => t.id === tabs.activeId);
    if (list.length > 1 && i >= 0) void activateTab(list[(i + dir + list.length) % list.length].id);
  }

  toggleBtn.addEventListener('click', () => void toggle());
  sourceBtn.addEventListener('click', () => {
    live?.setSourceMode(!live.isSourceMode());
    live?.focus();
  });
  $('#open').addEventListener('click', () => void pickAndOpen());
  $('#new-doc').addEventListener('click', () => void newDocument());

  window.addEventListener('keydown', (e) => {
    // A reload would silently drop unsaved edits and the open document.
    if (isReloadKey(e)) {
      e.preventDefault();
      return;
    }
    if (e.defaultPrevented) return; // the editor already handled it (e.g. Ctrl+B = bold)
    const shortcut = matchShortcut(e, platform.isMac);
    if (!shortcut) return;
    e.preventDefault();
    if (shortcut === 'save') void save();
    else if (shortcut === 'toggle') void toggle();
    else if (shortcut === 'open') void pickAndOpen();
    else if (shortcut === 'new') void newDocument();
    else if (shortcut === 'close') {
      const id = tabs.activeId;
      if (id === null) void platform.closeWindow();
      else void closeTab(id);
    } else if (shortcut === 'closeWindow') void platform.closeWindow();
    else if (shortcut === 'nextTab' || shortcut === 'prevTab') switchTabBy(shortcut === 'nextTab' ? 1 : -1);
    else if (shortcut.startsWith('tab')) {
      const t = tabs.list[Number(shortcut.slice(3)) - 1];
      if (t) void activateTab(t.id);
    }
    else if (shortcut === 'split') void toggleSplit();
    else if (shortcut === 'outline') toggleOutline();
    else if (shortcut === 'find') openFind();
    else if (shortcut === 'zoomIn') zoom(1);
    else if (shortcut === 'zoomOut') zoom(-1);
    else if (shortcut === 'zoomReset') zoom(0);
  });

  // ---- Menu bar, About and toast ---------------------------------------------------

  function menuContext(): MenuContext {
    return {
      isMac: platform.isMac,
      hasDoc: doc !== null,
      editing: mode !== 'read',
      split: mode === 'split',
      canSplit: !isNarrow(),
      source: live?.isSourceMode() ?? false,
      outlineAvailable: doc !== null && headings.length >= 2,
      outlineOpen: !outlineNav.hidden,
      theme: prefs.theme,
      recent: loadPrefs(storage()).recent,
    };
  }

  function editAction(action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll'): void {
    if (mode !== 'read' && live) return live.runEdit(action);
    if (action === 'copy') document.execCommand('copy');
    else if (action === 'selectAll') {
      const range = document.createRange();
      range.selectNodeContents(article);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  }

  let toastTimer = 0;
  function toast(text: string): void {
    const el = $('#toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (el.hidden = true), 3500);
  }

  const aboutEl = $('#about');
  let aboutReturn: HTMLElement | null = null;
  function closeAbout(): void {
    aboutEl.hidden = true;
    aboutReturn?.focus();
  }
  function showAbout(): void {
    aboutReturn = document.activeElement as HTMLElement | null;
    setText('#about-title', strings.appName);
    setText('#about-desc', strings.aboutDescription);
    setText('#about-license', strings.aboutLicense);
    setText('#about-project', strings.projectPage);
    setText('#about-issues', strings.reportIssue);
    setText('#about-close', strings.closeDialog);
    $('#about-logo').replaceChildren($('.wl-logo').cloneNode(true));
    aboutEl.hidden = false;
    $('#about-close').focus();
  }
  void platform.appVersion().then((v) => setText('#about-version', strings.version(v)));
  $('#about-close').addEventListener('click', closeAbout);
  $('#about-project').addEventListener('click', () => platform.openUrl(REPO_URL).catch(reportError));
  $('#about-issues').addEventListener('click', () => platform.openUrl(ISSUES_URL).catch(reportError));
  aboutEl.addEventListener('mousedown', (e) => {
    if (e.target === aboutEl) closeAbout();
  });
  aboutEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeAbout();
    } else if (e.key === 'Tab') {
      const focusable = [...aboutEl.querySelectorAll<HTMLElement>('button')];
      const i = focusable.indexOf(document.activeElement as HTMLElement);
      const next = focusable[(i + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length];
      e.preventDefault();
      next.focus();
    }
  });

  /** "Check for updates": ignores the once-a-day limit and an earlier "Later". */
  async function checkUpdateNow(): Promise<void> {
    try {
      const latest = parseLatestRelease(await platform.fetchLatestRelease());
      const state = { ...loadPrefs(storage()).update, lastCheck: Date.now(), latest, snoozed: null };
      persist({ update: state });
      appVersion = await platform.appVersion();
      showUpdateBar();
      if (!updateToShow(appVersion, state, Date.now())) toast(strings.upToDate);
    } catch {
      toast(strings.updateCheckFailed);
    }
  }

  function runMenuCommand(id: string): void {
    if (id.startsWith('recent:')) return void openRecent(id.slice('recent:'.length));
    if (id.startsWith('theme:')) return setTheme(id.slice('theme:'.length) as ThemePref);
    switch (id) {
      case 'new': return void newDocument();
      case 'open': return void pickAndOpen();
      case 'save': return void save();
      case 'closeTab': return void (tabs.activeId !== null && closeTab(tabs.activeId));
      case 'newWindow': return void platform.openWindow(null).catch(reportError);
      case 'closeWindow': return void platform.closeWindow();
      case 'undo': case 'redo': case 'cut': case 'copy': case 'paste': case 'selectAll': return editAction(id);
      case 'find': return openFind();
      case 'toggleMode': return void toggle();
      case 'split': return void toggleSplit();
      case 'source': return sourceBtn.click();
      case 'outline': return toggleOutline();
      case 'zoomIn': return zoom(1);
      case 'zoomOut': return zoom(-1);
      case 'zoomReset': return zoom(0);
      case 'about': return showAbout();
      case 'issues': return void platform.openUrl(ISSUES_URL).catch(reportError);
      case 'project': return void platform.openUrl(REPO_URL).catch(reportError);
      case 'update': return void checkUpdateNow();
    }
  }

  mountMenuBar($('#menubar'), {
    getMenus: () => buildMenus(menuContext()),
    run: runMenuCommand,
    mnemonics: platform.isMac ? '' : strings.menuKeys,
  });

  function openHref(href: string): void {
    const action = classifyLink(href, doc?.path ?? null);
    if (action.kind === 'external') platform.openUrl(action.url).catch(reportError);
    else if (action.kind === 'anchor') findAnchor(article, action.id)?.scrollIntoView();
    else if (action.kind === 'markdown') void loadPath(action.path);
  }

  article.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a[href]');
    if (!a) return;
    e.preventDefault();
    openHref(a.getAttribute('href') ?? '');
  });

  function reportError(e: unknown): void {
    void platform.showError(errorText(e));
  }

  // The web view's own context menu offers Reload; keep it only for text editing.
  window.addEventListener('contextmenu', (e) => {
    if (!(e.target as Element).closest?.('#editor')) e.preventDefault();
  });

  window.addEventListener('beforeunload', (e) => {
    if (tabs.list.some((t) => t.doc.dirty)) e.preventDefault();
  });

  // Keep the webview from navigating to a file dropped outside our handler.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  // ---- Update notice -------------------------------------------------------

  async function checkForUpdate(): Promise<void> {
    const now = Date.now();
    let state = loadPrefs(storage()).update;
    if (needsCheck(state, now)) {
      let latest = state.latest;
      try {
        latest = parseLatestRelease(await platform.fetchLatestRelease());
      } catch {
        /* offline or GitHub unavailable: try again tomorrow, show nothing new */
      }
      state = { ...state, lastCheck: now, latest };
      persist({ update: state });
    }
    appVersion = await platform.appVersion();
    showUpdateBar();
  }

  let appVersion = '';
  const SNOOZE = (version: string) => ({ version, until: Date.now() + SNOOZE_MS });

  /** Shows or hides the bar from the saved state (also when another window changed it). */
  function showUpdateBar(): void {
    if (!appVersion) return;
    const info = updateToShow(appVersion, loadPrefs(storage()).update, Date.now());
    const bar = $('#update-bar');
    if (!info) {
      bar.hidden = true;
      document.body.classList.remove('update-shown');
      return;
    }
    $('#update-text').textContent = strings.updateAvailable(info.version);
    const download = $<HTMLButtonElement>('#update-download');
    const later = $<HTMLButtonElement>('#update-later');
    download.textContent = strings.updateDownload;
    later.textContent = strings.updateLater;
    const hide = () => {
      bar.hidden = true;
      document.body.classList.remove('update-shown');
    };
    download.onclick = () => {
      platform.openUrl(info.url).catch(reportError);
      // Don't ask again in every new window while the download/installation is under way.
      persist({ update: { ...loadPrefs(storage()).update, snoozed: SNOOZE(info.version) } });
      hide();
    };
    later.onclick = () => {
      persist({ update: { ...loadPrefs(storage()).update, snoozed: SNOOZE(info.version) } });
      hide();
    };
    bar.hidden = false;
    document.body.classList.add('update-shown');
  }

  // Another window said "Later" or "Download": follow along.
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === 'mdot.prefs') showUpdateBar();
  });

  void (async () => {
    await platform.onLoadFile((path) => void loadPath(path));
    await platform.onFileDrop((paths) => {
      void (async () => {
        for (const p of paths.filter(isMarkdownPath)) await loadPath(p); // every file gets its own tab
      })();
    });
    await platform.onFileDrag((over) => {
      document.body.classList.toggle('dragging', over);
      $('#drop-overlay').hidden = !(over && doc);
    });
    await platform.onCloseRequested(confirmAllLeave);
    await platform.onFocus(() => tabs.list.forEach((t) => void t.watcher.check()));
    showMode();
    updateTitle();
    showRecent();
    const initial = await platform.initialPath();
    if (initial) await loadPath(initial);
    checkForUpdate().catch(() => {});
  })();
}

if (import.meta.env.DEV) (window as unknown as { __mdTest: unknown }).__mdTest = { editor: null };

void loadPlatform().then(startApp);
