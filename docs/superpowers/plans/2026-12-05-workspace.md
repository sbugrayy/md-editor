# Workspace (tabs, menu bar, split view) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Multi-tab windows, an in-app menu bar and a split source/preview view, without new dependencies or permissions.

**Architecture:** Pure, tested modules (`document/tabs.ts`, `view/menu.ts`, `view/split.ts`) hold the logic; `main.ts` stays the DOM/platform glue. One CodeMirror view swaps per-tab `EditorState`.

**Tech Stack:** TypeScript, Vite, CodeMirror 6, Vitest, Playwright (mock platform), Rust (Tauri 2).

**Spec:** `docs/superpowers/specs/2026-12-05-workspace-design.md`

## Global Constraints

- No new dependencies, no new Tauri permissions, no new IPC commands; installers < 10,000,000 bytes.
- Existing ids (`#toggle`, `#source`, `#outline`, `#editor`, `#viewer`…) and the 190 unit / 73 e2e tests keep passing, except Ctrl+W (now closes the tab).
- Ctrl+W closes the tab (last tab closed → welcome screen, window stays); Ctrl+Shift+W closes the window; Ctrl+Tab / Ctrl+Shift+Tab / Ctrl+1…9 switch tabs; Ctrl+\ toggles split.
- Dark-first tokens only (`src/styles/tokens.css`); DOM from file names via `textContent`.

## Review Focus

- Switching tabs must not lose unsaved text, undo history or scroll.
- External change on a background tab must not touch another tab.
- Same file opened twice focuses the existing tab.
- Dropping several files opens all of them.
- Narrow window in split mode falls back to edit and back.

---

### Task 1: Tabs model (pure)

**Files:** Create `src/document/tabs.ts`, `tests/document/tabs.test.ts`.

**Produces:** `class Tabs<T extends { id: number; path: string | null }>` with `list: T[]`, `activeId: number | null`, `active(): T | null`, `add(t: T): void` (appends and activates), `findByPath(path: string): T | undefined`, `activate(id: number): void`, `next(dir: 1 | -1): void` (wraps), `byIndex(n: number): void` (1-based, ignores out of range), `close(id: number): T | undefined` (activates the right neighbour, else the left, else null).

- [ ] Test: add/activate/close selection, wrap-around `next`, `byIndex(9)` ignored with 3 tabs, `findByPath`.
- [ ] Implement; run `npx vitest run tests/document/tabs.test.ts`.
- [ ] Commit.

### Task 2: Controller extraction + per-tab state in `main.ts`

**Files:** Modify `src/main.ts`, `src/editor/live.ts`, `src/editor/types.ts`, `src/document/watch.ts` (if needed).

**Interfaces:** `Tab = { id, doc: DocState, mode: 'read'|'edit'|'split', editorState: unknown | null, readScroll: number, editScroll: number, stamp: Stamp | null }`. `LiveEditor` gains `saveState(): unknown` and `restoreState(s: unknown | null, text: string): void` (null → fresh state with `text`; history starts over).

- [ ] `main.ts`: replace `doc`/`mode` with `tabs.active()`; `loadPath` adds or focuses a tab; `confirmLeave(tab)` per tab; `closeTab(id)`; window close asks each dirty tab in order.
- [ ] Switching tab: save editor state + scroll of the old tab, restore the new tab (render or `restoreState`), update chrome/title/stats/outline.
- [ ] One `FileWatcher` per tab (stamp per tab); check the active tab every 2 s and all tabs on window focus; an outside change on a background tab reloads (clean) or asks (dirty) only that tab.
- [ ] Drop opens every markdown file; links, recent, Ctrl+O, new document open tabs.
- [ ] Rust: `windows.rs` remembers the last focused window; `open_document_window(Some(path))` emits `load-file` to it when one exists (a pristine window still wins), else creates one. Pure `pick_target(focused, windows)` unit-tested.
- [ ] Run typecheck, vitest, existing e2e; commit.

### Task 3: Tab bar UI + shortcuts

**Files:** Modify `index.html`, `src/styles/app.css`, `src/strings.ts`, `src/view/shortcuts.ts`, `main.ts`; Create `src/view/tabbar.ts`, `tests/view/tabbar.test.ts`; Modify `tests/view/shortcuts.test.ts`.

**Produces:** `renderTabBar(host: HTMLElement, tabs: { id: number; name: string; dirty: boolean; active: boolean }[], on: { select(id): void; close(id): void }): void` (`role=tablist`, `role=tab`, `aria-selected`, close button `aria-label`, middle-click closes, names via `textContent`). `Shortcut` gains `'closeWindow' | 'nextTab' | 'prevTab' | 'tab1'…'tab9' | 'split'`; `'close'` now means close tab.

- [ ] Tests for `renderTabBar` (names escaped, dirty dot, select/close callbacks) and shortcut matching (Ctrl+W, Ctrl+Shift+W, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+3, Ctrl+\).
- [ ] Implement, wire in `main.ts`, add `--tabs-h` to the layout variables.
- [ ] e2e: open 2 files → 2 tabs, switch keeps typed text and undo; dirty close dialog; same file twice → one tab; Ctrl+W on last tab → welcome.
- [ ] Commit.

### Task 4: Menu bar

**Files:** Create `src/view/menu.ts`, `tests/view/menu.test.ts`; Modify `index.html`, `app.css`, `strings.ts`, `main.ts`.

**Produces:** `type MenuItem = { id: string; label: string; shortcut?: string; disabled?: boolean; submenu?: MenuItem[]; separator?: boolean }`, `buildMenus(ctx: { isMac: boolean; hasDoc: boolean; editing: boolean; recent: string[] }): { id: string; label: string; items: MenuItem[] }[]`, `mountMenuBar(host: HTMLElement, getMenus: () => ReturnType<typeof buildMenus>, run: (id: string) => void): void` (`role=menubar`, arrow-key navigation, Esc closes, Alt+letter opens).

- [ ] Unit tests: item lists, disabled states (no doc → Save disabled), shortcut text (`Ctrl+S` vs `⌘S`), recent submenu capped at 8.
- [ ] Implement; wire command ids to existing functions; About dialog (version, GPL-3.0, repo link); "Check for updates" calls the existing check.
- [ ] e2e: keyboard open/navigate/activate; Open menu → recent entry opens a tab.
- [ ] Commit.

### Task 5: Split view

**Files:** Create `src/view/split.ts`, `tests/view/split.test.ts`; Modify `main.ts`, `index.html`, `app.css`, `prefs.ts`, `strings.ts`.

**Produces:** `clampSplit(ratio: number, width: number): number` (min 25 %, max 75 %), `canSplit(width: number): boolean` (≥ 720). `Prefs.splitRatio: number` (default 0.5).

- [ ] Unit tests for `clampSplit`, `canSplit`, prefs round trip.
- [ ] Split layout: editor (source mode on) left, `#viewer` right, draggable/keyboard divider, dblclick → 50 %; preview re-rendered 150 ms after edits via the existing `renderSeq`; scroll sync via `topSourceLine` / `elementForLine` with a re-entrancy flag.
- [ ] Menu + topbar button + Ctrl+\ toggle; narrow window falls back to edit and returns.
- [ ] e2e: typing updates the preview, divider keyboard resize, narrow fallback.
- [ ] Commit.

### Task 6: Docs and final checks

- [ ] README Features/Shortcuts, CHANGELOG (Unreleased), refresh screenshots, `npm run notices` check.
- [ ] `npm run typecheck`, `npx vitest run`, `npm run build`, `cargo test`, e2e with the Chromium path workaround (temporary config, not committed).
- [ ] Push `claude/workspace`; open the PR.
