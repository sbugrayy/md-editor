# Live Editor (v0.3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the plain `<textarea>` edit mode with a Typora-style live-preview editor (CodeMirror 6) that edits the Markdown text directly.

**Architecture:** A `LiveEditor` adapter interface (`src/editor/types.ts`) decouples `main.ts` from CodeMirror. `src/editor/live.ts` implements it and is lazy-loaded on first edit. Live preview is a pure function `buildDecorations(state)` over the Lezer Markdown tree (StateField), plus widgets that reuse the existing renderers (KaTeX, mermaid, `renderMarkdown` for tables). Formatting commands are pure `EditorState` → `TransactionSpec` functions.

**Tech Stack:** `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-markdown`, `@lezer/markdown` (all MIT). Existing: KaTeX, mermaid, markdown-it, DOMPurify.

**Spec:** `docs/superpowers/specs/2026-12-02-live-editor-design.md`

## Global Constraints

- The file is edited as text: saving may change only what the user changed (DocState handles EOL/BOM as before).
- Shortcuts:
  - Outline toggle becomes `Ctrl/Cmd+Shift+L` in both modes.
  - In the editor: `Ctrl/Cmd+B` bold (`**`), `Ctrl/Cmd+I` italic (`*`), `Ctrl/Cmd+K` link, `` Ctrl/Cmd+` `` inline code, `Ctrl/Cmd+/` source view.
  - Undo/redo use CodeMirror's history.
- The global keydown handler ignores events a focused editor already handled (`e.defaultPrevented`).
- The editor bundle is lazy-loaded; the reading view's startup must not import CodeMirror.
- Installer ≤ 10 MB (CI gate unchanged); the user's hard ceiling is 20 MB.
- All new UI strings go in `src/strings.ts`, `en` + `tr`.
- The plain textarea is removed; "source view" replaces it.

## Review Focus

1. **Undo after a reload from disk:** must not resurrect the old text as an "edit" or lose unsaved state silently. Reload replaces the document and resets history. Test in Task 1 (`setText resets history`).
2. **Front matter `---` / `title:` / `---`:** must not be styled as a setext heading or rule. Test in Task 2 (`front matter is not a heading`).
3. **`*` or `$` inside inline code or fenced code:** must not become emphasis or math widgets. Test in Task 3 (`no math inside code`).
4. **Bold toggle on a selection that is already bold:** unwraps it; on an empty selection it inserts `****` with the caret in the middle. Test in Task 4.
5. **Typing inside a table or math block:** shows raw text while the cursor is inside, and the widget returns when the cursor leaves. Test in Task 3 (`widget hidden while cursor inside`).

---

## File Structure

```
src/editor/types.ts       LiveEditor interface (no CodeMirror imports)
src/editor/live.ts        createLiveEditor(): CodeMirror setup, adapter, keymaps (lazy-loaded)
src/editor/syntax.ts      Lezer extensions: FrontMatter, InlineMath, BlockMath
src/editor/preview.ts     buildDecorations(state, ctx) + StateField
src/editor/widgets.ts     ImageWidget, MathWidget, MermaidWidget, TableWidget, CheckboxWidget
src/editor/format.ts      toggleWrap, insertLink, toggleTask (pure state → spec)
src/editor/editor.css     live preview styles (light/dark, zoom-aware)
src/main.ts, index.html, src/view/shortcuts.ts, src/strings.ts   (modify)
tests/editor/*.test.ts    jsdom unit tests on EditorState (no view needed)
tests/e2e/ui.spec.ts      updated for the new editor (via window.__mdTest.editor in dev)
```

---

### Task 1: CodeMirror editor behind an adapter

**Files:**
- Create `src/editor/types.ts`, `src/editor/live.ts`
- Modify `src/main.ts`, `index.html`, `src/view/shortcuts.ts`, `src/styles/app.css`, `package.json`, the e2e tests
- Test `tests/editor/live.test.ts`, `tests/view/shortcuts.test.ts`, e2e

**Interfaces:**
- Produces `interface LiveEditor` with these members:
  - `getText(): string`
  - `setText(text: string): void`: new state, history reset, selection clamped, scroll kept.
  - `focus(): void`
  - `lineAtTop(): number` (0-based)
  - `scrollToLine(line: number, opts?: { caret?: boolean; margin?: number }): void`
  - `lineTops(lines: number[]): number[]`: content-space tops.
  - `scrollTop(): number`
  - `viewportHeight(): number`
  - `select(from: number, to: number, center?: boolean): void`
  - `selectedText(): string`
  - `setSourceMode(on: boolean): void`
  - `isSourceMode(): boolean`
  - `onChange(cb: (text: string) => void): void`
  - `onScroll(cb: () => void): void`
  - `readonly dom: HTMLElement`
- Produces `createLiveEditor(host: HTMLElement, ctx: { imageUrl(abs: string): string; docPath(): string | null; openLink(href: string): void }): LiveEditor` (`src/editor/live.ts`).
- Shortcut: `'outline'` matches `Ctrl/Cmd+Shift+L` (Shift required). `Ctrl/Cmd+B` is no longer a global shortcut.
- DOM: `#editor` becomes `<div id="editor" class="editor" hidden>`, the host. `#edit-hits` and `src/view/caret.ts` usage in `main.ts` are removed, because CodeMirror draws its selection itself.
- Dev hook: `window.__mdTest.editor` is the active `LiveEditor` (dev builds only).

- [ ] **Step 1:** `npm i @codemirror/state @codemirror/view @codemirror/commands @codemirror/language @codemirror/lang-markdown @lezer/markdown`.
- [ ] **Step 2: Write failing tests**
  - `tests/editor/live.test.ts`, in jsdom with a real `EditorView` (CodeMirror runs in jsdom without layout):
    - `getText returns what setText put in`
    - `setText resets history` (type → `undo` → no-op after setText)
    - `onChange fires with the new text on user input`
    - `select + selectedText`
  - shortcuts:
    - `Ctrl+Shift+L toggles the outline`
    - `Ctrl+B is no longer global`
- [ ] **Step 3: Rewrite the edit-mode e2e helpers.** Use `window.__mdTest.editor.getText()` instead of `toHaveValue`. Type into `.cm-content`. Read the caret via `__mdTest.editor.select…`, or a new dev-only `caretLine()` helper. Expected: these e2e tests fail until wired.
- [ ] **Step 4: Implement**
  - `live.ts`:
    - `EditorView` with `history()`, `drawSelection()`, `EditorView.lineWrapping`, `markdown({ base: markdownLanguage })`, and a minimal highlight style.
    - Keymap: `defaultKeymap`, `historyKeymap`.
    - Update listener → `onChange` (doc changes only, never for `setText`).
  - Wire `main.ts`:
    - lazy `import('./editor/live')` on the first `toggle()`;
    - every `editor.*` textarea use is replaced by the adapter (outline jump/spy, find in edit mode via `select(start, end, true)`, read↔edit position, reload, input → `doc.setBody`);
    - the `contextmenu` guard allows events inside `#editor`;
    - keydown returns early when `e.defaultPrevented`.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run e2e` → PASS, with every previous edit-mode behaviour still covered. Confirm with `npm run build` that `dist/index.html` does not reference the editor chunk.
- [ ] **Step 6:** Commit `feat: CodeMirror editor replaces the textarea`.

---

### Task 2: Live preview: text styling and hidden marks

**Files:** Create `src/editor/syntax.ts`, `src/editor/preview.ts`, `src/editor/editor.css`. Modify `src/editor/live.ts`. Test `tests/editor/preview.test.ts`.

**Interfaces:**
- `syntax.ts` exports `FrontMatter`, a `MarkdownConfig` that matches `---\n…\n---` only at document start and produces node `FrontMatter`.
- `preview.ts`:
  - `buildDecorations(state: EditorState): DecorationSet`, a pure function of the state:
    - Line classes:
      - `cm-h1`…`cm-h6` on ATX/Setext heading lines
      - `cm-quote` on blockquote lines
      - `cm-codeblock` on every line of fenced or indented code
      - `cm-hr` on horizontal rules
      - `cm-frontmatter` on front matter lines
    - Mark classes: `cm-strong`, `cm-em`, `cm-strike`, `cm-inline-code`, `cm-link-text`.
    - Hidden marks (`Decoration.replace({})`) for `HeaderMark` plus the space after it, `EmphasisMark`, `StrikethroughMark`, inline `CodeMark`, `QuoteMark` plus a space, and link syntax (`[`, `](…)`):
      - only when no selection range touches the parent element (an inclusive overlap test against the element's `from..to`);
      - for line-level marks (heading, quote), only when the selection head is not on that line.
  - `livePreview` is a `StateField<DecorationSet>`, recomputed on doc or selection change, providing `EditorView.decorations`. It lives in a `Compartment` so source view can switch it off.
  - `Ctrl/Cmd+click` on a link calls `ctx.openLink(url)` (via `EditorView.domEventHandlers`).

- [ ] **Step 1: Write failing unit tests** (EditorState with the markdown + FrontMatter extensions; inspect the `DecorationSet`):
  - `heading line gets cm-h2 and # is hidden when the cursor is elsewhere`
  - `# is shown when the cursor is on the heading line`
  - `bold marks hidden unless the selection touches the bold text`
  - `link syntax hidden; text styled; shown when the cursor is inside`
  - `front matter is not a heading` (`---\ntitle: x\n---\n# H`: lines 0–2 get `cm-frontmatter`, no `cm-h2`)
  - `fenced code lines get cm-codeblock; marks inside code are not hidden` (`` ```\n**x**\n``` ``)
- [ ] **Step 2:** FAIL. **Step 3:** implement plus CSS:
  - Heading sizes match `markdown.css` (2em, 1.5em, 1.25em, 1em, 0.875em, 0.85em) and scale with `--doc-zoom`.
  - Body text uses the reading font; code lines use monospace on the code background.
  - Quote lines get a left border.
  - The editor's content width (max 800 px, centred) matches the reading view.
- [ ] **Step 4:** PASS (unit + e2e). **Step 5:** Commit `feat: live preview styling with hidden Markdown marks`.

---

### Task 3: Widgets: images, math, diagrams, tables, task boxes

**Files:** Create `src/editor/widgets.ts`. Modify `src/editor/syntax.ts`, `src/editor/preview.ts`, `src/editor/live.ts`. Test `tests/editor/preview.test.ts`, `tests/editor/syntax.test.ts`, e2e.

**Interfaces:**
- `syntax.ts` adds `InlineMath` (`$…$`: no space after the opening `$`, no space before the closing `$`, single line, not `$$`) and `BlockMath` (a line that is exactly `$$` through the next line that is exactly `$$`). Markers are `MathMark`.
- `buildDecorations` adds:
  - **Image** (node `Image`): replaced by an inline `ImageWidget(src, alt)` unless the selection touches it. The src is resolved like the reading view: local paths go through `resolveImagePath` + `ctx.imageUrl`.
  - **InlineMath:** inline `MathWidget(tex, false)`. **BlockMath:** block `MathWidget(tex, true)`, replacing the whole range. Both only when the selection doesn't touch them.
  - **FencedCode with info `mermaid`:** block `MermaidWidget(code)` replacing the block when the selection doesn't touch it.
  - **Table** (node `Table`): block `TableWidget(markdownSource)` replacing the table when the selection doesn't touch it.
  - **TaskMarker:** `CheckboxWidget(checked, pos)`. Clicking dispatches `toggleTask` (Task 4), or an inline change of `[ ]` ↔ `[x]` here.
- Widgets:
  - `eq()` compares their source, so the DOM is reused.
  - KaTeX is lazy-imported (`renderToString`, `throwOnError: false`).
  - Mermaid reuses `renderMermaidBlocks` on a wrapper.
  - Tables use `renderMarkdown(source)` (sanitized).
  - Clicking a block widget moves the cursor into its source.
- Block widgets need a StateField, which `livePreview` already is.

- [ ] **Step 1: Write failing tests**
  - syntax:
    - `parses inline and block math`
    - `no math inside code` (`` `$x$` `` and fenced code containing `$$`)
    - `a lone $ price is not math` (`costs $5 and $6` → no InlineMath)
  - preview:
    - `image becomes a widget unless the cursor touches it`
    - `table becomes a block widget; widget hidden while cursor inside`
    - `mermaid fence becomes a diagram widget`
    - `task marker becomes a checkbox`
  - e2e (edit mode on the README sample):
    - `editor shows rendered table, math and diagram` (`.cm-table-widget table`, `.cm-math-widget .katex`, `.cm-mermaid-widget svg`)
    - `clicking a task box toggles [ ] in the text` (`__mdTest.editor.getText()` contains `- [x] Take over the world`)
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit `feat: images, math, diagrams, tables and task boxes in the editor`.

---

### Task 4: Formatting shortcuts and source view

**Files:** Create `src/editor/format.ts`. Modify `src/editor/live.ts`, `src/strings.ts`, `index.html`, `src/main.ts`. Test `tests/editor/format.test.ts`, e2e.

**Interfaces:**
- `toggleWrap(state: EditorState, marker: string): TransactionSpec`:
  - **Selection already wrapped** (inside or outside the markers): remove the markers.
  - **Non-empty selection:** wrap it.
  - **Empty selection:** insert `marker + marker` with the caret between.
  - Handles every range.
- `insertLink(state): TransactionSpec`: `[sel](url)` with `url` selected; with an empty selection, `[](url)` with the caret inside `[]`.
- `toggleTask(state, pos): TransactionSpec`: `[ ]` ↔ `[x]` at `pos`.
- Keymap (above the default keymap):
  - `Mod-b` → `toggleWrap('**')`
  - `Mod-i` → `toggleWrap('*')`
  - `Mod-k` → `insertLink`
  - ``Mod-` `` → `toggleWrap('`')`
  - `Mod-/` → toggle source view
- Toolbar: while in edit mode, a small `Source`/`Kaynak` toggle button sits beside the Edit/Preview button. New strings: `sourceView` (en `Source` / tr `Kaynak`), `sourceViewTooltip` (`… (Ctrl+/)`).

- [ ] **Step 1: Write failing tests**
  - `bold wraps a selection`
  - `bold unwraps an already bold selection` (both `**x**` with `x` selected, and `**x**` fully selected)
  - `bold on an empty selection inserts **** with the caret inside`
  - `italic and inline code wrap`
  - `insertLink selects url`
  - `toggleTask flips the box`
  - e2e:
    - `Ctrl+B in the editor makes text bold and does not toggle the outline`
    - `Ctrl+/ shows the raw marks and back`
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit `feat: formatting shortcuts and source view`.

---

### Task 5: Docs, size, screenshots

- [ ] **Step 1: README**
  - Features: "Typora-style editing: see formatting while you type; Markdown marks appear only where the cursor is".
  - Shortcut table: `Ctrl/Cmd+Shift+L` outline; `Ctrl/Cmd+B/I/K`, `` Ctrl/Cmd+` ``, `Ctrl/Cmd+/` in the editor.
- [ ] **Step 2: Manual test rows**
  - Live editing of headings, bold, links.
  - Widgets: image, math, diagram, table and task box.
  - Undo/redo.
  - Source view.
  - Save writes only the changed lines (`git diff`).
  - A 5,000-line file stays responsive.
- [ ] **Step 3:** Release-build `.deb`/`.rpm` and run the size gate. Record the size change vs 4.49 MB.
- [ ] **Step 4:** Light/dark screenshots of the editor.
- [ ] **Step 5:** Commit `docs: live editor`.
