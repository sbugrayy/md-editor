# Changelog

All notable changes to Mdot. Versions follow [Semantic Versioning](https://semver.org/).
Downloads are on the [Releases page](https://github.com/sbugrayy/mdot/releases).

## [Unreleased]

### Code signing
- A "Code signing policy" section in the README and uninstall instructions, as the SignPath Foundation requires
  for free Windows code signing. The release workflow can sign the Windows installers once the SignPath
  setup in `docs/signpath.md` is done; until then it skips signing.

### Workspace
- **Tabs.** A window holds several documents. Files you open (Open, drag and drop, recent files, links between
  documents, files opened from the system) get their own tab; a file that is already open is shown instead of
  opened twice. Each tab keeps its unsaved text, undo history, cursor and scroll position. Closing a tab or the
  window asks about every unsaved tab.
- **Menu bar** with File, Edit, View and Help, including recent files, an About dialog, and a manual
  "Check for updates". It works with the keyboard (Alt+letter, arrow keys).
- **Split view.** Source on the left, live preview on the right, a draggable divider, and the two panes scroll
  together. Open it from View > Split view or with `Ctrl/Cmd+\`. Narrow windows show the editor alone.
- `Ctrl/Cmd+W` now closes the tab (the last one returns to the start screen); `Ctrl/Cmd+Shift+W` closes the
  window. `Ctrl+Tab` / `Ctrl+Shift+Tab` and `Ctrl/Cmd+1…9` switch tabs.

### Design
- A new look built on design tokens: dark first, with a derived light theme, Inter and JetBrains Mono, and
  Lucide icons. Choose System, Dark or Light in the new settings panel (which also has the text size).
- A redesigned start screen: logo, a drop zone that lights up while you drag a file over it, **New document**,
  recent documents, and settings.
- A top bar with the file name and unsaved-changes dot, a formatting toolbar while editing, and a status bar
  with word, character and line counts and the save state.
- The source view has line numbers and syntax colours; the current line is highlighted.
- Dragging a file over an open document shows a "Drop to open" notice. `Ctrl/Cmd+N` creates a new document.

- **The app is now called Mdot** (formerly md-editor), with a new document-page "Md." icon with a transparent background. The application id changed
  too, so install it as a new app; the old md-editor can be uninstalled. Settings (recent files, text size,
  window position) start fresh.
- The start screen links to the issue form and the project page.
- Issue forms, weekly dependency updates (Dependabot) and a weekly security audit of the npm and Rust
  dependencies.
- Third-party license notices are installed with the app and checked in CI.
- Privacy and security information in the README; `SECURITY.md`.

## [0.3.0] - 2026-12-03

### Added
- Typora-style editing: headings, bold, links, images, tables, math and diagrams are shown while you
  edit; Markdown marks appear only where the cursor is.
- Formatting shortcuts in the editor: `Ctrl/Cmd+B` bold, `I` italic, `K` link, `` ` `` inline code.
- Source view (`Ctrl/Cmd+/` or the Source button) with every Markdown mark visible.
- In-app notice when a new version is published, with a button to the download page.
- The outline can be resized by dragging its edge (or with the arrow keys); its text follows the zoom.

### Changed
- The outline toggle moved from `Ctrl/Cmd+B` to `Ctrl/Cmd+Shift+L` (`Ctrl/Cmd+B` now means bold).
- Switching between reading and editing keeps your place, including inside long lists, tables and
  code blocks and at the end of the document.

## [0.2.0] - 2026-12-02

### Added
- Outline of the document's headings, with the current section highlighted.
- Find in document (`Ctrl/Cmd+F`), aware of Turkish `İ`/`ı`.
- Text zoom (`Ctrl/Cmd +/-/0`), remembered.
- Window size and position are remembered.
- Automatic reload when another program changes the file (asks first if you have unsaved edits).
- Copy button on code blocks; recent files on the start screen.
- Turkish interface, chosen from the system language.

### Fixed
- Diagrams follow light/dark theme changes; mixed CRLF/LF files keep each unchanged line's ending.

## [0.1.0] - 2026-12-01

### Added
- First release: opens `.md` / `.markdown` files with a double-click on Windows, macOS and Linux.
- GitHub-style rendering with tables, highlighted code, images, math (KaTeX) and diagrams (Mermaid).
- Plain-text edit mode that keeps line endings and encoding exactly.
- Installers under 10 MB for every platform.

[Unreleased]: https://github.com/sbugrayy/mdot/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/sbugrayy/mdot/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/sbugrayy/mdot/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/sbugrayy/mdot/releases/tag/v0.1.0
