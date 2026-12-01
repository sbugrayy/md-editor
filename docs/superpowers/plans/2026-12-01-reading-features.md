# Reading Features (v0.2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a heading outline, in-document search, text zoom, remembered window geometry, reload-on-change, code copy buttons, recent files, a Turkish UI and three small fixes to md-editor.

**Architecture:** Each feature is a small, DOM-level module under `src/view/` (or `src/document/`) with pure helpers that are unit-tested in jsdom; `src/main.ts` only wires them. Rust gains a file-stamp command and window-geometry persistence. Preferences live in `localStorage` behind a tolerant `prefs` module.

**Tech Stack:** Existing stack only (Tauri 2, TypeScript, Vite, Vitest/jsdom, Playwright). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-reading-features-design.md` (plus the v0.1 spec `2026-12-01-md-editor-design.md`)

## Global Constraints

- No new npm or Rust dependencies. Every installer stays ≤ 10,000,000 bytes.
- All user-visible text comes from `src/strings.ts`, in both `en` and `tr`. Turkish is used when `navigator.language` starts with `tr` (case-insensitive).
- Shortcut labels show `Cmd` on macOS and `Ctrl` elsewhere.
- Shortcuts use the primary modifier (Cmd on macOS, Ctrl elsewhere): `F` find, `B` outline, `+`/`=` zoom in, `-` zoom out, `0` zoom reset. Existing `S/E/O/W` stay as they are.
- Outline: H1–H3; shown only with ≥ 2 headings; fixed width 240 px. Below 720 px window width it starts closed and opens as an overlay that closes after a pick. Its open/closed state is remembered (default open).
- Zoom steps are 70, 80, 90, 100, 110, 125, 150, 175, 200 (%). Zoom applies to `.markdown-body` and `#editor` only.
- Recent files: at most 8, newest first, no duplicates.
- File-change check runs every 2000 ms and on window focus, comparing (modified time, size).
- Copy feedback lasts 1500 ms. No copy button on `.front-matter` or mermaid blocks.
- New-window offset when the saved spot is taken: +30 px x and y.
- Existing security rules are unchanged: CSP, sanitizer, navigation guard, write allow-list.

## Review Focus

1. **Turkish I forms in search:** `i`, `ı`, `I` and `İ` all match one another, and match offsets stay correct, since `İ`.toLowerCase() is two characters. Test in Task 5 (`folds all Turkish I forms and keeps offsets`).
2. **The app's own save never triggers "file changed".** Test in Task 9 (`acknowledged stamp does not fire`).
3. **A saved window position on a disconnected monitor:** the window is centred on the primary monitor and shrunk to fit. Test in Task 8 (`offscreen saved position is centred and clamped`).
4. **`#` lines inside fenced code** (e.g. bash comments) are not headings in the edit-mode outline. Test in Task 4 (`ignores headings inside fenced code`).
5. **Regex characters in a search query** (`a.b (c)*`) are matched literally. Test in Task 5 (`treats query literally`).

---

## File Structure

```
src/strings.ts                 en + tr dictionaries, applyLocale()
src/prefs.ts                   Prefs load/save, zoom steps, recent list
src/document/model.ts          (modify) mixed line endings
src/document/watch.ts          FileWatcher (stamp polling)
src/view/shortcuts.ts          (modify) find/outline/zoom shortcuts
src/view/outline.ts            heading extraction, active heading, outline DOM
src/view/search.ts             text folding, find, highlight
src/view/codecopy.ts           copy buttons
src/view/recent.ts             recent-files list DOM
src/markdown/mermaid.ts        (modify) keep source, re-render on theme change
src/platform/{types,tauri,mock}.ts   (modify) new Platform members
src/main.ts, index.html, src/styles/app.css, src/styles/markdown.css   (modify) wiring + styles
src-tauri/src/files.rs         (modify) stamp()
src-tauri/src/commands.rs      (modify) document_stamp
src-tauri/src/geometry.rs      window geometry placement + persistence
src-tauri/src/windows.rs, lib.rs   (modify) apply/save geometry
README.md, docs/manual-test.md (modify)
```

---

### Task 1: Strings (en/tr) and shortcuts

**Files:** Modify `src/strings.ts`, `src/view/shortcuts.ts`. Test `tests/strings.test.ts`, `tests/view/shortcuts.test.ts`.

**Interfaces:**
- Produces:
  - `type Strings` (shape of the `en` object). `export const strings: Strings` is a live object, English by default.
  - `applyLocale(language: string, isMac: boolean): void`: `Object.assign`s `tr` or `en` into `strings`, then sets the tooltips.
  - New keys (en / tr):
    - `outline` Outline / Başlıklar
    - `outlineToggle` Toggle outline / Başlık panelini aç/kapat
    - `find` Find in document / Belgede ara
    - `findPlaceholder` Find / Ara
    - `noMatches` No matches / Sonuç yok
    - `previous` Previous match / Önceki
    - `next` Next match / Sonraki
    - `closeFind` Close / Kapat
    - `copy` Copy / Kopyala
    - `copied` Copied / Kopyalandı
    - `recentFiles` Recent files / Son açılanlar
    - `fileMissing` That file no longer exists:\n / Bu dosya artık yok:\n
    - `changedTitle` File changed on disk / Dosya diskte değişti
    - `changedMessage(name)` / Turkish equivalent
    - `reloadFromDisk` Load disk version / Diskteki sürümü yükle
    - `keepMine` Keep my version / Benim sürümümü koru
  - Turkish for the existing keys:
    - Edit → Düzenle; Preview → Önizle
    - Open a Markdown file → Bir Markdown dosyası aç; or drop one here → ya da buraya sürükle
    - Save → Kaydet; Don't Save → Kaydetme; Cancel → İptal
    - Unsaved changes → Kaydedilmemiş değişiklikler
    - Diagram could not be rendered → Diyagram çizilemedi
    - Could not open the file:\n → Dosya açılamadı:\n; Could not save the file:\n → Dosya kaydedilemedi:\n
  - `editTooltip`, `previewTooltip`, `outlineToggle`, `find` get ` (Cmd+E)`/` (Ctrl+E)`, ` (Cmd+B)`/…, ` (Cmd+F)`/… appended.
  - `type Shortcut = 'save' | 'toggle' | 'open' | 'close' | 'find' | 'outline' | 'zoomIn' | 'zoomOut' | 'zoomReset'`; `matchShortcut` maps `f`, `b`, `+`/`=` (Shift allowed for these two), `-`, `0`.

- [ ] **Step 1: Write failing tests**
  - `picks Turkish for tr-TR and tr`, `English for en-US, de-DE and empty`
  - `every key has a Turkish value that differs from or equals English deliberately`: assert `Object.keys(tr)` equals `Object.keys(en)`
  - `tooltips say Cmd on mac, Ctrl elsewhere` (`applyLocale('en-US', true)` → `strings.editTooltip === 'Edit (Cmd+E)'`; `applyLocale('tr', false)` → `'Düzenle (Ctrl+E)'`)
  - shortcuts:
    - `Ctrl+F is find, Ctrl+B is outline`
    - `Ctrl+= and Ctrl+Shift+= ('+') zoom in`
    - `Ctrl+- zooms out, Ctrl+0 resets`
    - `Ctrl+Shift+F is null`
- [ ] **Step 2:** `npx vitest run tests/strings.test.ts tests/view/shortcuts.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Call `applyLocale(navigator.language, platform.isMac)` at the top of `startApp` (Task 4 wires the rest).
- [ ] **Step 4:** `npm test` and `npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat: Turkish UI strings and new shortcuts`.

---

### Task 2: Preferences

**Files:** Create `src/prefs.ts`. Test `tests/prefs.test.ts`.

**Interfaces:**
- Produces:
  - `interface Prefs { outlineOpen: boolean; zoom: number; recent: string[] }`
  - `DEFAULT_PREFS = { outlineOpen: true, zoom: 100, recent: [] }`
  - `ZOOM_STEPS = [70, 80, 90, 100, 110, 125, 150, 175, 200]`
  - `loadPrefs(storage: Pick<Storage, 'getItem'> | null): Prefs`: key `md-editor.prefs`. Any throw, bad JSON or wrong field type falls back to that field's default. A zoom not in `ZOOM_STEPS` becomes 100.
  - `savePrefs(storage: Pick<Storage, 'setItem'> | null, prefs: Prefs): void`: swallows errors.
  - `stepZoom(current: number, dir: 1 | -1 | 0): number`: dir 0 gives 100; clamps at both ends.
  - `addRecent(list: string[], path: string): string[]`: newest first, dedupes, max 8.
  - `removeRecent(list: string[], path: string): string[]`

- [ ] **Step 1: Write failing tests**
  - `defaults when storage is null, empty, or throws`
  - `ignores corrupt JSON and wrong types per field` (`{"zoom":"big","outlineOpen":false}` → zoom 100, outlineOpen false)
  - `round-trips through save/load`
  - `stepZoom walks the steps and clamps` (100→110, 70→70 on -1, 200→200 on +1, any→100 on 0)
  - `addRecent dedupes, moves to front, keeps 8`
  - `removeRecent`
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS.
- [ ] **Step 5:** Commit `feat: preferences store`.

---

### Task 3: Mixed line endings

**Files:** Modify `src/document/model.ts`. Test `tests/document/model.test.ts`.

**Interfaces:**
- Produces: `DocMeta` gains `original?: { lines: string[]; eols: ('\n' | '\r\n' | '')[] }`. It is present only when the file mixes CRLF and LF; `eols[i]` is line i's original ending, with `''` for a last line that has none. `eol` becomes the majority ending (ties go to the first ending seen). `parseDocument` and `serializeDocument` keep their signatures.

Algorithm for `serializeDocument` when `meta.original` is set: split `body` on `\n`. Lines in the common prefix (index-equal and text-equal from the start) and the common suffix (text-equal from the end, not overlapping the prefix) keep their original endings. Every other line gets `meta.eol`. The last line has no ending if the body doesn't end with `\n`.

- [ ] **Step 1: Write failing tests** (keep the existing ones):
  - `mixed file round-trips unchanged` (`'a\r\nb\nc\r\n'`)
  - `editing one line keeps other lines' endings` (`'a\r\nb\nc\r\n'`, `a` → `A` gives `'A\r\nb\nc\r\n'`)
  - `changed and inserted lines take the majority ending` (`'a\r\nb\nc\r\n'`: insert `x` after `a` gives `'a\r\nx\r\nb\nc\r\n'`)
  - `meta.original absent for uniform files`
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `fix: keep line endings of unchanged lines in mixed files`.

---

### Task 4: Outline panel

**Files:** Create `src/view/outline.ts`. Modify `index.html`, `src/main.ts`, `src/styles/app.css`. Test `tests/view/outline.test.ts`, `tests/e2e/ui.spec.ts`.

**Interfaces:**
- Consumes: `Prefs`, `loadPrefs`, `savePrefs` (Task 2); `strings` (Task 1); `matchShortcut` `'outline'`.
- Produces:
  - `interface Heading { level: 1 | 2 | 3; text: string; id?: string; line?: number }`
  - `headingsFromDom(root: ParentNode): Heading[]`: `h1, h2, h3` in document order; `id` from the element.
  - `headingsFromSource(source: string): Heading[]`: ATX headings `^#{1,3}\s+(.+?)\s*#*\s*$`, skipping fenced code (``` and ~~~) and front matter; `line` is 0-based.
  - `activeIndex(tops: number[], threshold: number): number`: the last index whose top ≤ threshold, else 0; -1 for an empty list.
  - `renderOutline(list: HTMLElement, headings: Heading[], onSelect: (h: Heading, index: number) => void): void`: renders `<li class="lvl-N"><button title=text>text</button></li>`.
  - `setActive(list: HTMLElement, index: number): void`: toggles `.active` and scrolls it into view (`block: 'nearest'`).
  - `lineToOffset(text: string, line: number): number`
- DOM: `<nav id="outline" class="outline"><button id="outline-toggle">☰</button><ul></ul></nav>` before `#viewer`. Body gets the class `outline-open` when visible; `#viewer` and `#editor` get `left: 240px` then. Below 720 px the panel overlays the content.

- [ ] **Step 1: Write failing unit tests**
  - `headingsFromDom picks h1–h3 with ids`
  - `headingsFromSource reads ATX levels 1–3 and line numbers`
  - `ignores headings inside fenced code` (a ```` ```bash\n# comment\n``` ```` block)
  - `ignores front matter`
  - `activeIndex` (`[0, 400, 900]`, threshold 100 → 0; 450 → 1; 2000 → 2; empty → -1)
  - `renderOutline renders levels and calls onSelect`
  - `lineToOffset`
- [ ] **Step 2: Write failing e2e tests** (the README sample in the mock has ≥ 2 headings):
  - `outline lists headings and jumps to one` (click "Diagram", then `#viewer` scrollTop > 0 and that item has `.active`)
  - `Ctrl+B hides and shows the outline, remembered after reload` (`page.reload()` keeps it hidden)
  - `outline in edit mode moves the caret to the heading line` (editor `selectionStart` equals the offset of `## Code`)
- [ ] **Step 3:** run unit + e2e → FAIL.
- [ ] **Step 4: Implement and wire in `main.ts`.**
  - **Building the list:** after each render, build from the DOM. In edit mode, build from the source on `input`, debounced 300 ms.
  - **Selecting a heading:** in read mode, `scrollIntoView` on the heading (`findAnchor` or the element). In edit mode, `editor.setSelectionRange(o, o)`, focus, and scroll so the line is near the top (`line * lineHeight`, using the computed line-height).
  - **Active item:** `viewer` scroll handler, `requestAnimationFrame`-throttled; threshold = 30% of viewer height.
  - **Visibility:** shown when `prefs.outlineOpen && headings.length >= 2 && doc`; at < 720 px it starts closed and closes after a pick.
  - **Persistence:** save the toggle state to prefs.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run e2e` → PASS.
- [ ] **Step 6:** Commit `feat: heading outline panel`.

---

### Task 5: Find in document

**Files:** Create `src/view/search.ts`. Modify `index.html`, `src/main.ts`, `src/styles/app.css`. Test `tests/view/search.test.ts`, e2e.

**Interfaces:**
- Produces:
  - `fold(text: string): string`: the same length as its input. Maps each of `İ I ı` to `i`, then lowercases each character, keeping the original character when its lowercase changes length.
  - `findAll(text: string, query: string): number[]`: start offsets in `text` of non-overlapping matches of `fold(query)` in `fold(text)`. Empty query gives `[]`. The query is literal (no regex).
  - `highlight(root: HTMLElement, query: string): HTMLElement[]`: wraps matches inside text nodes in `<mark class="search-hit">`. Skips `.mermaid-diagram`, `.mermaid-error`, `.katex`, `svg`, `button`. Returns the marks in document order.
  - `clearHighlight(root: HTMLElement): void`: unwraps marks and `normalize()`s.
- DOM: a hidden `<div id="findbar" class="findbar">` holding `input#find-input`, `span#find-count`, `button#find-prev`, `button#find-next` and `button#find-close`.

- [ ] **Step 1: Write failing unit tests**
  - `folds all Turkish I forms and keeps offsets` (`fold('İstanbul ISPARTA ılık')` has the same length; `findAll('İstanbul ve istanbul', 'ISTANBUL')` → `[0, 12]`)
  - `treats query literally` (`findAll('x a.b (c)* y', 'a.b (c)*')` → `[2]`; `findAll('axb', 'a.b')` → `[]`)
  - `highlight wraps matches and skips code-free zones` (text inside `.katex` and `svg` stays unmarked; text in `pre code` is marked)
  - `clearHighlight restores original text nodes`
- [ ] **Step 2: Write failing e2e tests**
  - `Ctrl+F finds and counts matches` (type `markdown` → count shows `1 / N`, N ≥ 2; Enter moves to `2 / N`; Esc hides the bar and removes the marks)
  - `find works in edit mode by selecting text` (editor `selectionStart` advances on Enter)
- [ ] **Step 3:** run → FAIL.
- [ ] **Step 4: Implement and wire.**
  - **Read mode:** `highlight` on input, debounced 150 ms. The active mark gets `.current` and is scrolled to the `center`.
  - **Edit mode:** `findAll` on `editor.value`; the current match is selected with `setSelectionRange` and scrolled into view. The editor keeps focus only when the bar closes.
  - **Counter:** shows `i / n`, or `strings.noMatches` when there are none.
  - **Re-render:** re-run the search after each render while the bar is open.
- [ ] **Step 5:** tests + e2e → PASS. **Step 6:** Commit `feat: find in document`.

---

### Task 6: Copy buttons, zoom, recent files

**Files:** Create `src/view/codecopy.ts`, `src/view/recent.ts`. Modify `src/main.ts`, `index.html`, `src/styles/*.css`, `src/platform/mock.ts`. Test `tests/view/codecopy.test.ts`, `tests/view/recent.test.ts`, e2e.

**Interfaces:**
- Consumes: `Prefs`, `stepZoom`, `addRecent`, `removeRecent` (Task 2); `strings`.
- Produces:
  - `addCopyButtons(root: ParentNode, copy: (text: string) => Promise<void>): void`
    - Adds `button.copy-code` inside each `pre` that has a direct `code` child and is not `.front-matter`.
    - Clicking copies `code.textContent`. The label is `strings.copy`, switching to `strings.copied` for 1500 ms.
  - `copyText(text: string): Promise<void>`: `navigator.clipboard.writeText`, falling back to a hidden textarea plus `document.execCommand('copy')`.
  - `renderRecent(container: HTMLElement, paths: string[], onOpen: (path: string) => void): void`
    - Renders an `<h2>` with `strings.recentFiles`, then `li > button` holding the file name and a muted folder path. An empty list renders nothing.
  - Zoom: a `--doc-zoom` CSS variable (number / 100) on `:root`. `.markdown-body { font-size: calc(16px * var(--doc-zoom)) }` and `#editor` uses `calc(14px * var(--doc-zoom))`.
- Mock platform: `initialPath` returns null for `?welcome`.

- [ ] **Step 1: Write failing unit tests**
  - `adds a button to code blocks but not front matter or mermaid`
  - `click copies text and shows copied label` (fake timers: 1500 ms later the label is back to `Copy`)
  - `renderRecent shows name and folder, calls onOpen`
  - `renderRecent renders nothing for an empty list`
- [ ] **Step 2: Write failing e2e tests**
  - `copy button copies code` (`context.grantPermissions(['clipboard-read','clipboard-write'])`; read via `navigator.clipboard.readText()`)
  - `Ctrl+= enlarges text and Ctrl+0 resets` (the computed font-size of `.markdown-body` goes 16px → 17.6px → 16px)
  - `welcome screen lists recently opened files` (open the README, then `goto('/?welcome')` → the list contains `README.md`; clicking it opens the doc)
- [ ] **Step 3:** run → FAIL.
- [ ] **Step 4:** Implement and wire.
  - `loadPath` success calls `addRecent` and `savePrefs`. A failed open from the recent list calls `removeRecent` and shows `strings.fileMissing`.
  - Zoom shortcuts update prefs and the CSS variable.
- [ ] **Step 5:** tests + e2e → PASS. **Step 6:** Commit `feat: copy buttons, text zoom, recent files`.

---

### Task 7: Mermaid follows theme changes

**Files:** Modify `src/markdown/mermaid.ts`, `src/main.ts`. Test `tests/markdown/mermaid.test.ts`.

**Interfaces:**
- Produces:
  - `renderMermaidBlocks` stores the source on each result holder as `data-mermaid-source`, on both success and error.
  - New `rerenderMermaid(root: ParentNode, render?: MermaidRender): Promise<void>`: replaces every `[data-mermaid-source]` holder with `pre.mermaid` and renders again.
  - New `resetMermaidTheme(): void`: makes the next default render re-`initialize` with the current scheme.
  - `main.ts`: the `matchMedia('(prefers-color-scheme: dark)')` change handler calls `resetMermaidTheme()` and then `rerenderMermaid(article)`.

- [ ] **Step 1: Write failing tests**
  - `keeps the diagram source on the rendered holder`
  - `rerenderMermaid renders each diagram again with the same code` (a fake render called twice with `'graph TD; A-->B'`)
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit `fix: re-render diagrams when the system theme changes`.

---

### Task 8: Rust: file stamp and window geometry

**Files:**
- Modify `src-tauri/src/files.rs`, `commands.rs`, `windows.rs`, `lib.rs`, `capabilities/default.json`
- Create `src-tauri/src/geometry.rs`

**Interfaces:**
- Produces:
  - `files::stamp(path: &Path) -> Option<(u64, u64)>`: modified time in ms since the epoch, and size. `None` if the file is missing.
  - Command `document_stamp(path: String) -> Option<Stamp>`, with `#[derive(Serialize)] struct Stamp { modified: u64, size: u64 }`.
  - `geometry::Geometry { x: f64, y: f64, width: f64, height: f64 }` (logical px, serde).
  - `geometry::Rect` (same fields), for monitors in logical px.
  - `geometry::place(saved: Option<Geometry>, monitors: &[Rect], primary: Rect, taken: &[(f64, f64)]) -> Option<Geometry>`
    - Returns `None` when `saved` is `None`; the caller then keeps the 900×700 centred default.
    - If the saved rect's top-left 100×50 area isn't inside any monitor, centres on `primary` with size clamped to 90% of the primary monitor.
    - While `(x, y)` is in `taken` (within 1 px), adds 30 to both.
  - `geometry::load(dir: &Path) -> Option<Geometry>` and `geometry::save(dir: &Path, g: &Geometry)`: file `window.json` in `app_config_dir`; errors are ignored.
  - `windows.rs`:
    - New windows use `place(...)`, with `position` + `inner_size` when it returns `Some`.
    - On `WindowEvent::Moved` / `Resized`, unless the window is maximized, fullscreen or minimized, store its logical geometry in a `LastGeometry(Mutex<Option<Geometry>>)` state.
    - On `Destroyed`, write the stored geometry to disk.

- [ ] **Step 1: Write failing tests**
  - `stamp_changes_when_file_changes` (write, stamp, sleep 20 ms, write a different length, assert the stamp differs)
  - `stamp_none_for_missing_file`
  - geometry:
    - `none_saved_gives_none`
    - `saved_on_screen_is_kept`
    - `offscreen_saved_position_is_centred_and_clamped` (saved x=5000 with monitors only at 0..1920 → centred on primary, width ≤ 0.9 × 1920)
    - `taken_position_is_offset_by_30`
    - `load_save_round_trip`
    - `load_ignores_corrupt_file`
- [ ] **Step 2:** `cargo test` → FAIL. **Step 3:** implement and register `document_stamp`. **Step 4:** `cargo test` + `cargo clippy --all-targets -- -D warnings` → PASS.
- [ ] **Step 5:** Commit `feat: file stamps and remembered window geometry`.

---

### Task 9: Reload when the file changes

**Files:** Create `src/document/watch.ts`. Modify `src/platform/{types,tauri,mock}.ts`, `src/main.ts`. Test `tests/document/watch.test.ts`, e2e.

**Interfaces:**
- Consumes: the `document_stamp` command (Task 8).
- Produces:
  - `interface Stamp { modified: number; size: number }`
  - `class FileWatcher`:
    - `constructor(getStamp: (path: string) => Promise<Stamp | null>, onChange: (stamp: Stamp) => void)`
    - `watch(path: string | null, stamp: Stamp | null): void`
    - `acknowledge(stamp: Stamp | null): void`: records the stamp as already seen.
    - `check(): Promise<void>`: calls `onChange` once per new non-null stamp that differs from the last seen one, and never for `null` (missing file).
    - `start(intervalMs = 2000): void`; `stop(): void`
  - Platform additions:
    - `documentStamp(path): Promise<Stamp | null>`
    - `confirmReload(name): Promise<'reload' | 'keep'>`: a dialog with `strings.reloadFromDisk` / `strings.keepMine`.
    - `onFocus(cb): Promise<void>`: window focus event.
  - Mock: `window.__mock.writeExternally(path, contents)` updates the file and bumps its stamp.
- `main.ts` behaviour:
  - After `loadPath` and after a successful `save`, fetch the stamp and call `watch` or `acknowledge`.
  - **On a change with a clean document:** re-read, `doc.load`, re-render, and keep the scroll ratio (edit mode: set `editor.value` and keep the selection where possible).
  - **On a change with a dirty document:** `confirmReload`. `reload` loads from disk; `keep` does nothing further (that stamp is now acknowledged).
  - `onFocus` and the 2000 ms interval both call `check`.

- [ ] **Step 1: Write failing unit tests**
  - `fires once for a new stamp`
  - `acknowledged stamp does not fire`
  - `missing file does not fire`
  - `watching a new path resets state`
- [ ] **Step 2: Write failing e2e tests**
  - `clean document reloads after an external change` (`writeExternally` → the new heading appears within 3 s; the title has no `•`)
  - `dirty document asks before reloading` (the mock `confirmReload` records the call and returns `keep`; the editor text is kept)
- [ ] **Step 3:** FAIL. **Step 4:** implement. **Step 5:** PASS (unit, e2e, typecheck).
- [ ] **Step 6:** Commit `feat: reload when the file changes on disk`.

---

### Task 10: Docs and size check

**Files:** Modify `README.md` and `docs/manual-test.md`; refresh the screenshot `docs/images/screenshot-light.png`.

- [ ] **Step 1: README**
  - Add a "Features" list.
  - Add the new shortcuts to the table: `Ctrl/Cmd+F`, `Ctrl/Cmd+B`, `Ctrl/Cmd +/-/0`.
  - Note that Turkish is chosen automatically.
- [ ] **Step 2: `docs/manual-test.md` rows**
  - Outline in both modes.
  - Find, including Turkish `İ`/`ı`.
  - Zoom.
  - Window position remembered, including after unplugging a second monitor.
  - Editing the file in another app, with the document clean and with it dirty.
  - Copy button.
  - Recent files.
  - Turkish system language.
  - Theme switch with a diagram open.
  - A mixed-line-ending file.
- [ ] **Step 3:** Run `npm run build` and `npx tauri build --bundles deb,rpm`, then `node scripts/check-size.mjs src-tauri/target` → every installer ≤ 10 MB. Retake the light screenshot with the outline visible.
- [ ] **Step 4:** Commit `docs: v0.2 features, shortcuts and manual checks`.
