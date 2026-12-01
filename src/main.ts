import './styles/app.css';
import './styles/markdown.css';
import { DocState } from './document/state';
import { loadPrefs, savePrefs, type Prefs } from './prefs';
import { renderMermaidBlocks } from './markdown/mermaid';
import { renderMarkdown } from './markdown/render';
import type { Platform } from './platform/types';
import { applyLocale, strings } from './strings';
import { rewriteLocalImages } from './view/images';
import { classifyLink, findAnchor } from './view/links';
import {
  activeIndex,
  type Heading,
  headingsFromDom,
  headingsFromSource,
  lineToOffset,
  renderOutline,
  setActive,
} from './view/outline';
import { isReloadKey, matchShortcut } from './view/shortcuts';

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
  const toggleBtn = $<HTMLButtonElement>('#toggle');
  const welcome = $('#welcome');
  const viewer = $('#viewer');
  const article = $('.markdown-body');
  const editor = $<HTMLTextAreaElement>('#editor');
  const outlineNav = $('#outline');
  const outlineList = $('#outline ul');
  const outlineBtn = $<HTMLButtonElement>('#outline-toggle');

  const prefs: Prefs = loadPrefs(storage());
  const persist = () => savePrefs(storage(), prefs);

  let doc: DocState | null = null;
  let mode: 'read' | 'edit' = 'read';
  let renderSeq = 0;
  let headings: Heading[] = [];
  let overlayOpen = false; // narrow windows: outline shown over the content
  let spyPausedUntil = 0;

  $('#open').textContent = strings.openFile;
  $('#drop-hint').textContent = strings.dropHint;

  function updateTitle(): void {
    const name = doc?.fileName;
    const title = name ? `${doc!.dirty ? '• ' : ''}${name} — ${strings.appName}` : strings.appName;
    document.title = title;
    void platform.setTitle(title);
  }

  function showMode(): void {
    const hasDoc = doc !== null;
    welcome.hidden = hasDoc;
    toggleBtn.hidden = !hasDoc;
    viewer.hidden = !hasDoc || mode !== 'read';
    editor.hidden = !hasDoc || mode !== 'edit';
    toggleBtn.textContent = mode === 'read' ? strings.edit : strings.preview;
    toggleBtn.title = mode === 'read' ? strings.editTooltip : strings.previewTooltip;
    updateOutlineVisibility();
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
    if (isNarrow()) overlayOpen = !overlayOpen;
    else {
      prefs.outlineOpen = !prefs.outlineOpen;
      persist();
    }
    updateOutlineVisibility();
    updateActiveHeading();
  }

  function setHeadings(list: Heading[]): void {
    headings = list;
    renderOutline(outlineList, headings, selectHeading);
    updateOutlineVisibility();
    updateActiveHeading();
  }

  function editorLineHeight(): number {
    return parseFloat(getComputedStyle(editor).lineHeight) || 22;
  }

  function selectHeading(h: Heading, index: number): void {
    spyPausedUntil = Date.now() + 400;
    setActive(outlineList, index);
    if (mode === 'read') {
      article.querySelectorAll('h1, h2, h3')[index]?.scrollIntoView({ block: 'start' });
    } else if (h.line !== undefined) {
      const offset = lineToOffset(editor.value, h.line);
      editor.focus();
      editor.setSelectionRange(offset, offset);
      editor.scrollTop = Math.max(0, h.line * editorLineHeight() - 24);
    }
    if (isNarrow()) {
      overlayOpen = false;
      updateOutlineVisibility();
    }
  }

  function updateActiveHeading(): void {
    if (outlineNav.hidden || Date.now() < spyPausedUntil) return;
    if (mode === 'read') {
      const base = viewer.getBoundingClientRect().top;
      const tops = [...article.querySelectorAll('h1, h2, h3')].map((el) => el.getBoundingClientRect().top - base);
      setActive(outlineList, activeIndex(tops, viewer.clientHeight * 0.3));
    } else {
      const lh = editorLineHeight();
      const tops = headings.map((h) => (h.line ?? 0) * lh - editor.scrollTop);
      setActive(outlineList, activeIndex(tops, editor.clientHeight * 0.3));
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
  editor.addEventListener('scroll', scheduleSpy);
  window.addEventListener('resize', () => {
    updateOutlineVisibility();
    scheduleSpy();
  });
  outlineBtn.addEventListener('click', toggleOutline);

  let sourceTimer = 0;
  function refreshSourceHeadings(): void {
    clearTimeout(sourceTimer);
    sourceTimer = window.setTimeout(() => setHeadings(headingsFromSource(editor.value)), 300);
  }

  async function render(): Promise<void> {
    if (!doc) return;
    const seq = ++renderSeq;
    const html = await renderMarkdown(doc.body);
    if (seq !== renderSeq) return; // a newer render started meanwhile
    article.innerHTML = html;
    if (doc.path) rewriteLocalImages(article, doc.path, platform.imageUrl);
    setHeadings(headingsFromDom(article));
    await renderMermaidBlocks(article);
  }

  async function loadPath(path: string): Promise<void> {
    if (doc?.path === path) return;
    let raw: string;
    try {
      raw = await platform.readDocument(path);
    } catch (e) {
      await platform.showError(strings.openFailed + errorText(e));
      return;
    }
    doc = new DocState(path, raw);
    mode = 'read';
    showMode();
    viewer.scrollTop = 0;
    updateTitle();
    await platform.documentLoaded();
    await render();
  }

  async function save(): Promise<boolean> {
    if (!doc?.path) return false;
    try {
      await doc.save(platform.saveDocument);
      updateTitle();
      return true;
    } catch (e) {
      await platform.showError(strings.saveFailed + errorText(e));
      return false;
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

  function scrollRatio(el: HTMLElement): number {
    const max = el.scrollHeight - el.clientHeight;
    return max > 0 ? el.scrollTop / max : 0;
  }
  function applyRatio(el: HTMLElement, ratio: number): void {
    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
  }

  async function toggle(): Promise<void> {
    if (!doc) return;
    if (mode === 'read') {
      const ratio = scrollRatio(viewer);
      editor.value = doc.body;
      mode = 'edit';
      showMode();
      setHeadings(headingsFromSource(editor.value));
      applyRatio(editor, ratio);
      editor.focus();
    } else {
      const ratio = scrollRatio(editor);
      mode = 'read';
      showMode();
      await render();
      applyRatio(viewer, ratio);
    }
  }

  async function pickAndOpen(): Promise<void> {
    const path = await platform.pickFile();
    if (path) await openOther(path);
  }

  toggleBtn.addEventListener('click', () => void toggle());
  $('#open').addEventListener('click', () => void pickAndOpen());

  editor.addEventListener('input', () => {
    doc?.setBody(editor.value);
    updateTitle();
    refreshSourceHeadings();
  });

  window.addEventListener('keydown', (e) => {
    // A reload would silently drop unsaved edits and the open document.
    if (isReloadKey(e)) {
      e.preventDefault();
      return;
    }
    const shortcut = matchShortcut(e, platform.isMac);
    if (!shortcut) return;
    e.preventDefault();
    if (shortcut === 'save') void save();
    else if (shortcut === 'toggle') void toggle();
    else if (shortcut === 'open') void pickAndOpen();
    else if (shortcut === 'close') void platform.closeWindow();
    else if (shortcut === 'outline') toggleOutline();
  });

  article.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a[href]');
    if (!a) return;
    e.preventDefault();
    const action = classifyLink(a.getAttribute('href') ?? '', doc?.path ?? null);
    if (action.kind === 'external') platform.openUrl(action.url).catch(reportError);
    else if (action.kind === 'anchor') findAnchor(article, action.id)?.scrollIntoView();
    else if (action.kind === 'markdown') platform.openWindow(action.path).catch(reportError);
  });

  function reportError(e: unknown): void {
    void platform.showError(errorText(e));
  }

  // The web view's own context menu offers Reload; keep it only for text editing.
  window.addEventListener('contextmenu', (e) => {
    if (e.target !== editor) e.preventDefault();
  });

  window.addEventListener('beforeunload', (e) => {
    if (doc?.dirty) e.preventDefault();
  });

  // Keep the webview from navigating to a file dropped outside our handler.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  void (async () => {
    await platform.onLoadFile((path) => void openOther(path));
    await platform.onFileDrop((paths) => {
      const first = paths.find(isMarkdownPath);
      if (first) void openOther(first);
    });
    await platform.onCloseRequested(confirmLeave);
    showMode();
    updateTitle();
    const initial = await platform.initialPath();
    if (initial) await loadPath(initial);
  })();
}

void loadPlatform().then(startApp);
