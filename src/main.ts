import './styles/app.css';
import './styles/markdown.css';
import { DocState } from './document/state';
import { FileWatcher } from './document/watch';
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
    if (doc?.path === path || !(await confirmLeave())) return;
    if (!(await loadPath(path, true))) {
      persist({ recent: removeRecent(loadPrefs(storage()).recent, path) });
      showRecent();
    }
  }

  let doc: DocState | null = null;
  let mode: 'read' | 'edit' = 'read';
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
    welcome.hidden = hasDoc;
    topbar.hidden = !hasDoc;
    statusbar.hidden = !hasDoc;
    toolbar.hidden = !hasDoc || mode !== 'edit';
    document.body.classList.toggle('has-doc', hasDoc);
    document.body.classList.toggle('mode-edit', hasDoc && mode === 'edit');
    toggleBtn.hidden = !hasDoc;
    viewer.hidden = !hasDoc || mode !== 'read';
    editorHost.hidden = !hasDoc || mode !== 'edit';
    sourceBtn.hidden = !hasDoc || mode !== 'edit';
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
    if (findbar.hidden || mode !== 'edit') return;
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
    const selected = mode === 'edit' ? (live?.selectedText() ?? '') : '';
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
    if (mode === 'edit') live?.focus();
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

  // ---- Outside changes -------------------------------------------------------

  let saving = false;
  let asking = false;

  async function askReload(): Promise<boolean> {
    if (!doc || asking) return false;
    asking = true;
    try {
      return (await platform.confirmReload(doc.fileName ?? strings.appName)) === 'reload';
    } finally {
      asking = false;
    }
  }

  /** `confirmed`: the user already agreed to drop their edits. */
  async function reloadFromDisk(confirmed: boolean): Promise<void> {
    if (!doc?.path) return;
    const current = doc;
    const before = current.body;
    let raw: string;
    try {
      raw = await platform.readDocument(current.path!);
    } catch {
      return; // gone or unreadable: keep what is on screen
    }
    if (doc !== current) return; // another file was opened meanwhile
    // Typed while we were reading? Then those edits must not vanish silently.
    if (!confirmed && current.body !== before && !(await askReload())) return;
    if (mode === 'read') {
      const ratio = scrollRatio(viewer);
      doc.load(doc.path, raw);
      await render();
      applyRatio(viewer, ratio);
    } else {
      doc.load(doc.path, raw);
      live?.setText(doc.body); // keeps selection (clamped) and scroll; history starts over
      setHeadings(headingsFromSource(doc.body));
      refreshEditHits(); // find offsets refer to the old text
    }
    updateTitle();
    updateStats(true);
  }

  async function onOutsideChange(): Promise<void> {
    if (!doc?.path || saving || asking) return;
    const confirmed = doc.dirty;
    if (confirmed && !(await askReload())) return;
    await reloadFromDisk(confirmed);
  }

  const watcher = new FileWatcher(
    (path) => platform.documentStamp(path),
    () => void onOutsideChange(),
  );
  watcher.start(2000);

  /** Opens `path` in this window; resolves false if it could not be read. */
  async function loadPath(path: string, fromRecent = false): Promise<boolean> {
    if (doc?.path === path) return true;
    // Stamp first: a change made while we read is then noticed by the next check.
    const stamp = await platform.documentStamp(path).catch(() => null);
    let raw: string;
    try {
      raw = await platform.readDocument(path);
    } catch (e) {
      await platform.showError((fromRecent ? strings.fileMissing + path + '\n\n' : strings.openFailed) + errorText(e));
      return false;
    }
    persist({ recent: addRecent(loadPrefs(storage()).recent, path) });
    doc = new DocState(path, raw);
    mode = 'read';
    showMode();
    viewer.scrollTop = 0;
    updateTitle();
    watcher.watch(path, stamp);
    await platform.documentLoaded();
    await render();
    return true;
  }

  async function save(): Promise<boolean> {
    if (!doc?.path) return false;
    saving = true;
    renderChrome();
    try {
      await doc.save(platform.saveDocument);
      watcher.acknowledge(await platform.documentStamp(doc.path).catch(() => null));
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

  /** Resolves true when it is fine to replace or close the current document. */
  async function confirmLeave(): Promise<boolean> {
    if (!doc?.dirty) return true;
    const answer = await platform.confirmUnsaved(doc.fileName ?? strings.appName);
    if (answer === 'save') return save();
    return answer === 'discard';
  }

  async function openOther(path: string): Promise<void> {
    if (doc?.path === path) return;
    if (await confirmLeave()) await loadPath(path);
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
      doc?.setBody(text);
      updateTitle();
      updateStats();
      editTops = null;
      refreshSourceHeadings();
      refreshEditHits();
    });
    ed.onScroll(scheduleSpy);
    ed.onSourceModeChange((on) => sourceBtn.setAttribute('aria-pressed', String(on)));
    live = ed;
    if (import.meta.env.DEV) (window as unknown as { __mdTest: { editor: LiveEditor } }).__mdTest.editor = ed;
    return ed;
  }

  let opening = false;
  async function toggle(): Promise<void> {
    if (!doc || opening) return; // ignore presses while the editor is opening
    opening = mode === 'read';
    try {
      await switchMode();
    } finally {
      opening = false;
    }
  }

  async function switchMode(): Promise<void> {
    if (!doc) return;
    if (mode === 'read') {
      // Open the editor at the line that is at the top of the reading view, caret included.
      const line = viewer.scrollTop < 1 ? 0 : topSourceLine(article, viewer.getBoundingClientRect().top);
      const atBottom = isAtBottom(viewer);
      const ed = await ensureEditor();
      mode = 'edit';
      showMode(); // visible first, so the editor can measure its lines
      // Same text as last time: keep the editor's undo history.
      if (ed.getText() !== doc.body) ed.setText(doc.body);
      else ed.remeasure();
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

  async function newDocument(): Promise<void> {
    if (!(await confirmLeave())) return;
    const path = await platform.createDocument(strings.newDocumentName).catch((e) => (reportError(e), null));
    if (path && (await loadPath(path))) await toggle(); // a new document opens ready to type in
  }

  async function pickAndOpen(): Promise<void> {
    const path = await platform.pickFile();
    if (path) await openOther(path);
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
    else if (shortcut === 'close') void platform.closeWindow();
    else if (shortcut === 'outline') toggleOutline();
    else if (shortcut === 'find') openFind();
    else if (shortcut === 'zoomIn') zoom(1);
    else if (shortcut === 'zoomOut') zoom(-1);
    else if (shortcut === 'zoomReset') zoom(0);
  });

  function openHref(href: string): void {
    const action = classifyLink(href, doc?.path ?? null);
    if (action.kind === 'external') platform.openUrl(action.url).catch(reportError);
    else if (action.kind === 'anchor') findAnchor(article, action.id)?.scrollIntoView();
    else if (action.kind === 'markdown') platform.openWindow(action.path).catch(reportError);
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
    if (doc?.dirty) e.preventDefault();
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
    await platform.onLoadFile((path) => void openOther(path));
    await platform.onFileDrop((paths) => {
      const first = paths.find(isMarkdownPath);
      if (first) void openOther(first);
    });
    await platform.onFileDrag((over) => {
      document.body.classList.toggle('dragging', over);
      $('#drop-overlay').hidden = !(over && doc);
    });
    await platform.onCloseRequested(confirmLeave);
    await platform.onFocus(() => void watcher.check());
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
