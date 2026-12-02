# Update Notice and UI Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In-app "new version" bar linking to the release page; zoom applies to the outline; draggable outline width; switching into edit mode keeps the reading position.

**Architecture:** Pure helpers (`src/update.ts`, `src/view/position.ts`, prefs additions) unit-tested in jsdom; `main.ts` wires them; Platform gains `appVersion()` and `fetchLatestRelease()`. Rendering tags block elements with `data-source-line` so read↔edit can map positions.

**Tech Stack:** Existing (Tauri 2 `@tauri-apps/api/app` getVersion, fetch, Vitest, Playwright). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-update-notice-and-ui-design.md`

## Global Constraints

- Release endpoint: `https://api.github.com/repos/sbugrayy/md-editor/releases/latest`.
- Check at most once per 24 h. "Later" snoozes that version for 24 h. Any failure shows nothing.
- CSP: add `https://api.github.com` to `connect-src` only.
- Outline width: default 240 px, min 160 px, max 50% of the window width; double-click resets it to 240 px; remembered.
- Outline font size: `calc(13px * var(--doc-zoom))`. Level-3 items use `12.5px` scaled the same way.
- Every string goes in `src/strings.ts` in both `en` and `tr`.
- No new dependencies.

## Review Focus

1. **Malformed or hostile release JSON** (missing `tag_name`, a non-GitHub `html_url`, a draft or prerelease) → no bar, and nothing opened. Test in Task 1 (`rejects unsafe or incomplete releases`).
2. **Version comparison:** `0.10.0` > `0.9.9`; `v0.3.0` equals `0.3.0`; `0.3.0-beta` < `0.3.0`. Test in Task 1.
3. **Dragging the outline past the limits, or a window narrower than 320 px** → width is clamped and never exceeds half the window. Test in Task 2 (`clampOutlineWidth`).
4. **Front matter at the top of the document** must not shift the source-line mapping. Test in Task 3 (`source lines account for front matter`).
5. **Switching to edit mode at the very top or very bottom of the document** → the editor shows the same end, and the caret is on a visible line. Test in Task 3 (e2e `top of document maps to top of editor`).

---

### Task 1: Update check and bar

**Files:**
- Create `src/update.ts`
- Modify `src/prefs.ts`, `src/strings.ts`, `src/platform/{types,tauri,mock}.ts`, `src/main.ts`, `index.html`, `src/styles/app.css`, `src-tauri/tauri.conf.json`
- Test `tests/update.test.ts`, `tests/prefs.test.ts`, `tests/config.test.ts`, e2e

**Interfaces:**
- Produces:
  - `interface UpdateInfo { version: string; url: string }`
  - `interface UpdateState { lastCheck: number; latest: UpdateInfo | null; snoozed: { version: string; until: number } | null }`
  - `compareVersions(a: string, b: string): number`: strips a leading `v`; compares numeric parts; a version with a pre-release suffix sorts before the same version without one.
  - `parseLatestRelease(json: unknown): UpdateInfo | null`
    - Requires a string `tag_name`, `draft === false` and `prerelease === false`.
    - Requires an `html_url` that starts with `https://github.com/sbugrayy/md-editor/releases/`.
    - `version` is the tag without its leading `v`.
  - `needsCheck(state: UpdateState, now: number): boolean`: true when `now - lastCheck >= 86_400_000`.
  - `updateToShow(current: string, state: UpdateState, now: number): UpdateInfo | null`: returns `latest` when it is newer than `current` and not snoozed (`snoozed.version === latest.version && now < snoozed.until`).
  - Prefs: `update: UpdateState` (default `{ lastCheck: 0, latest: null, snoozed: null }`), validated field by field like the others.
  - Platform:
    - `appVersion(): Promise<string>`: Tauri `getVersion()`; the mock returns `'0.2.0'`.
    - `fetchLatestRelease(): Promise<unknown>`: `fetch(endpoint, { headers: { Accept: 'application/vnd.github+json' } })`, rejecting unless `res.ok`. The mock returns `window.__mock.latestRelease`, or throws if it is `null`.
  - Strings (en / tr):
    - `updateAvailable(v)`: "md-editor {v} is available." / "md-editor {v} yayınlandı."
    - `updateDownload`: Download / İndir
    - `updateLater`: Later / Daha sonra
  - DOM: `<div id="update-bar" class="update-bar" role="status" hidden>` holding a text span, `button#update-download` and `button#update-later`.

- [ ] **Step 1: Write failing unit tests**
  - `compareVersions orders numerically, ignores v, puts pre-releases first`
  - `parseLatestRelease accepts a published release`
  - `rejects unsafe or incomplete releases`: no tag; draft; prerelease; `html_url` `https://evil.example/…`; non-object
  - `needsCheck after 24 h only`
  - `updateToShow`: newer → info; same or older → null; snoozed until later → null; snooze expired → info; snooze for another version → info
  - prefs: `update state defaults and survives bad types`
  - config: `CSP allows the GitHub API for the update check` (`connect-src` contains `https://api.github.com`)
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implement and wire in `main.ts` startup** (after the initial document load, never blocking it):
  1. Load the update state from prefs.
  2. If `needsCheck`, call `fetchLatestRelease`, then `parseLatestRelease`.
  3. Persist `{ ...state, lastCheck: now, latest }`. On any error, persist only `lastCheck`.
  4. Show the bar if `updateToShow(await appVersion(), …)` returns something.
  - **Download:** `openUrl(info.url)`, then hide the bar.
  - **Later:** persist `snoozed: { version, until: now + 86_400_000 }`, then hide the bar.
  - CSS: the bar is a fixed strip at the top with the accent colour, sized so it doesn't overlap the toolbar. While it is shown, the body gets the class `update-shown`, which pushes `.viewer`, `.editor`, `.outline` and the toggle buttons down by the bar height (32 px).
- [ ] **Step 4: Write failing e2e tests**
  - `shows the update bar for a newer release and opens its page`: before load, set mock `latestRelease` = `{ tag_name: 'v9.9.9', html_url: 'https://github.com/sbugrayy/md-editor/releases/tag/v9.9.9', draft: false, prerelease: false }`. The bar text contains `9.9.9`; Download records the URL in `openedUrls` and hides the bar.
  - `Later hides it and it stays hidden after reload`
  - `no bar when already up to date` (mock tag `v0.2.0`)
  - The mock reads an initial `latestRelease` from `localStorage['mock.latestRelease']`, so tests can set it via `addInitScript`.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run e2e` → PASS. **Step 6:** Commit `feat: in-app update notice`.

---

### Task 2: Outline zoom and resizable width

**Files:**
- Modify `src/view/outline.ts`, `src/prefs.ts`, `src/main.ts`, `index.html`, `src/styles/app.css`
- Test `tests/view/outline.test.ts`, `tests/prefs.test.ts`, e2e

**Interfaces:**
- Produces:
  - `clampOutlineWidth(width: number, windowWidth: number): number`: `max(160, min(width, floor(windowWidth * 0.5)))`. If half the window is below 160, the result is half the window.
  - Prefs `outlineWidth: number` (default 240; invalid or out-of-range values fall back to 240).
  - DOM: `<div id="outline-resizer" class="outline-resizer" role="separator" aria-orientation="vertical">` as the last child of `#outline`.
  - CSS variable `--outline-w` is set from the prefs on `:root`.

- [ ] **Step 1: Write failing tests**
  - `clampOutlineWidth` (100 → 160; 900 at window 1000 → 500; 300 at window 1000 → 300; 200 at window 300 → 150)
  - prefs: `outlineWidth defaults to 240 and rejects junk`
  - e2e `dragging the divider resizes the outline and it is remembered` (mouse drag from the resizer +100 px → outline width ≈ 340; after reload it is still ≈ 340; double-click → 240)
  - e2e `zoom also scales the outline` (outline item font-size 13px → 14.3px after `Ctrl+=`)
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement**
  - Pointer events on the resizer, using `setPointerCapture`. Update `--outline-w` live while dragging and persist on `pointerup`.
  - Re-clamp on window resize.
  - Invalidate the cached editor heading tops (`editTops = null`) when the width changes.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat: resizable outline that follows text zoom`.

---

### Task 3: Keep the reading position when switching modes

**Files:**
- Create `src/view/position.ts`
- Modify `src/markdown/render.ts`, `src/main.ts`
- Test `tests/markdown/render.test.ts`, `tests/view/position.test.ts`, e2e

**Interfaces:**
- Produces:
  - Rendering adds `data-source-line="<0-based line in the original source>"` to every top-level block element:
    - Implemented as a markdown-it core rule on tokens with `map` and `nesting !== -1` at `level === 0`.
    - When front matter was stripped, add its line count.
    - The front-matter `<pre>` gets `data-source-line="0"`.
  - In `src/view/position.ts`:
    - `topSourceLine(article: ParentNode, viewportTop: number): number`: the line of the first `[data-source-line]` element whose bottom (from `getBoundingClientRect`) is below `viewportTop`; 0 when there is none.
    - `elementForLine(article: ParentNode, line: number): HTMLElement | null`: the last `[data-source-line]` element whose line is ≤ `line`.
    - `lineAtTop(editor: HTMLTextAreaElement): number`: binary search over line starts, using `caretTop` (`src/view/caret.ts`) against `editor.scrollTop + 1`.
- `main.ts` `toggle()`:
  - **Read → edit:**
    1. `line = topSourceLine(article, viewer.getBoundingClientRect().top)`.
    2. Set `editor.value`.
    3. Show the editor.
    4. `editor.scrollTop = caretTop(editor, lineToOffset(value, line))`.
    5. `setSelectionRange(offset, offset)`.
    6. `editor.focus({ preventScroll: true })`.
  - **Edit → read:**
    1. `line = lineAtTop(editor)`.
    2. Render.
    3. Scroll so `elementForLine(article, line)`'s top sits at the viewer's top (`viewer.scrollTop += el.top - viewer.top`); if it is null, scroll to 0.

- [ ] **Step 1: Write failing tests**
  - render: `tags blocks with their source line` (`'# A\n\npara\n\n- x\n'` gives lines 0, 2, 4 on `h1`, `p`, `ul`)
  - render: `source lines account for front matter` (`'---\na: 1\n---\n# H\n'` puts line 3 on `h1`)
  - position: `elementForLine picks the last block at or before the line`; `topSourceLine returns 0 for an empty article`
  - e2e:
    - `switching to edit keeps the section on screen`: scroll the viewer so the "Math" heading is at the top, press Ctrl+E. The editor's top line text starts with `## Math` (computed in the page with the same mirror helper, exposed for tests as `window.__mdTest.lineAtTop`, dev only), and the caret is on that line.
    - `top of document maps to top of editor` (scrollTop 0 → 0)
    - `switching back keeps the position` (the editor scrolled to `## Image`, Ctrl+E → the `Image` h2 is within 40 px of the viewer top)
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS (unit + e2e + typecheck).
- [ ] **Step 5:** Commit `fix: keep the reading position when switching to and from edit mode`.

---

### Task 4: Docs

**Files:** Modify `README.md`, `docs/manual-test.md`.

- [ ] **Step 1: README Features list**
  - Add "Tells you when a new version is out".
  - Add "Outline width adjustable by dragging".
- [ ] **Step 2: Manual test rows**
  - Update bar with a newer release; Download and Later.
  - No network at start: no bar, no delay.
  - Drag the divider, double-click to reset, restart.
  - Zoom changes the outline size.
  - Edit mode opens at the same place, both directions.
- [ ] **Step 3:** `npm run build` + `npx tauri build --bundles deb,rpm` + `node scripts/check-size.mjs src-tauri/target` → under budget.
- [ ] **Step 4:** Commit `docs: update notice, outline width, edit position`.
