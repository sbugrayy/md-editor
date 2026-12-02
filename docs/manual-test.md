# Manual test checklist

Run this on each platform (Windows, macOS, Linux) before publishing a release.
Use a test folder containing:

- `notes.md` with a table, a fenced code block, `$x^2$`, a ` ```mermaid ` diagram and `![pic](img/pic.png)`
- `img/pic.png`
- `other.md`, linked from `notes.md` as `[other](other.md)`
- `crlf.md` saved with Windows (CRLF) line endings, tracked in a throwaway git repo

| # | Step | Expected |
|---|------|----------|
| 1 | Install the package for this OS | Installs without errors (macOS/Windows: unsigned-app warning, see README) |
| 2 | Make md-editor the default app for `.md` (see README) | `.md` files show md-editor as their app |
| 3 | Double-click `notes.md` | Opens in reading mode; title `notes.md — md-editor` |
| 4 | Look at the document | Table, highlighted code, image, math and diagram all render |
| 5 | Double-click `other.md` while `notes.md` is open | A second window opens (macOS: same app, second window) |
| 6 | Start md-editor without a file | Welcome screen with **Open a Markdown file** |
| 7 | Drag `notes.md` onto the welcome window | The file opens in that window |
| 8 | Click `https://…` link | Opens in the default browser, not inside the app |
| 9 | Click `[other](other.md)` | `other.md` opens in a new window |
| 10 | `Ctrl/Cmd+E`, type a word | Editor appears; title starts with `• ` |
| 11 | `Ctrl/Cmd+E` again | Rendered view shows the edit |
| 12 | `Ctrl/Cmd+S` | `• ` disappears; file on disk contains the edit |
| 13 | Edit `crlf.md`, save, run `git diff` | Only the edited line changed (line endings kept) |
| 14 | Edit, then close the window | **Save / Don't Save / Cancel** prompt; each does what it says |
| 15 | Make a file read-only, edit it, save | Error message; title keeps `• `; edits stay |
| 16 | Open a non-UTF-8 file (e.g. saved as Windows-1254) | Error message, nothing opened for editing |
| 17 | Switch the OS to dark mode and reopen | Dark theme, readable code colors and diagram |
| 18 | macOS: edit, then press `Cmd+Q` (also: Quit from the Dock) | Save / Don't Save / Cancel prompt for each window with changes; Cancel keeps the app open |
| 19 | Edit, then press `F5` / `Ctrl+R` / right-click → look for Reload | Nothing reloads; edits stay |
| 20 | Open a file in a folder with spaces and non-ASCII letters (`Notlarım/a b.md`) with `![](resim%201.png)` and `![](görsel.png)` | Both images show |
| 21 | Open a document with a broken ` ```mermaid ` block | An error box replaces that diagram only; nothing else appears on the page |
| 22 | Windows: open a `.md` file from a network share (`\\server\share\…`) with a relative image | Image shows; links to other `.md` files open |
| 23 | Terminal: `cd` into the test folder and run `md-editor notes.md` | Opens with images showing |
| 24 | A document with `<form action="https://example.com"><button>Go</button></form>` | No form or button is shown; the window never navigates away |
| 25 | Open a long document; scroll | Outline on the left highlights the section being read; clicking a heading jumps to it |
| 26 | `Ctrl/Cmd+Shift+L`, restart the app | Outline hidden and still hidden after restart; `Ctrl/Cmd+Shift+L` shows it again |
| 27 | Edit mode, click a heading in the outline | Caret moves to that heading's line |
| 28 | Narrow the window below ~720 px | Outline closes; ☰ opens it over the text and it closes after a pick |
| 29 | `Ctrl/Cmd+F`, search `istanbul` in a document with `İstanbul` and `ISTANBUL` | Both found; counter shows `1 / 2`; Enter / Shift+Enter cycle; Esc closes and removes highlights |
| 30 | `Ctrl/Cmd+=` twice, then restart | Text bigger, still bigger after restart; `Ctrl/Cmd+0` resets |
| 31 | Move/resize the window, close, reopen a file | Opens at the same place and size; a second window opens 30 px lower-right |
| 32 | Close on a second monitor, unplug it, reopen | Window appears centred on the main screen |
| 33 | Change the open file in another editor (no unsaved edits) | Document updates within ~2 s, reading position kept |
| 34 | Same, but with unsaved edits | Asks "Load disk version / Keep my version"; Keep leaves your text; a later save writes yours |
| 35 | Hover a code block, click Copy | Code is on the clipboard; button shows "Copied" briefly |
| 36 | Open a few files, then start the app without a file | Start screen lists them, newest first; a deleted one is removed with a message when clicked |
| 37 | Set the system language to Turkish | Buttons, messages and dialogs are Turkish ("Düzenle", "Kaydet / Kaydetme / İptal") |
| 38 | Switch system light/dark with a diagram open | Diagram redraws in the new theme |
| 39 | Edit one line of a file that mixes CRLF and LF, save, `git diff` | Only that line changed |
| 40 | Run an older version while a newer release is published | Bar at the top: "md-editor X.Y.Z is available"; Download opens the release page in the browser |
| 41 | Click "Later", restart the same day | No bar until the next day |
| 42 | Start with no internet | No bar, no delay, no error |
| 43 | Drag the line between outline and document; restart; double-click the line | Width follows the mouse (160 px to half the window), is remembered, and resets to 240 px |
| 44 | `Ctrl/Cmd+=` with the outline open | Outline text grows with the document text |
| 45 | Scroll to the middle of a long document, `Ctrl/Cmd+E`, then `Ctrl/Cmd+E` again | Editor opens at the same section with the caret there; going back shows the same section |
| 46 | `Ctrl/Cmd+E` on the sample document | Editor looks like the reading view: big headings, bold, links; `#`/`**` appear only on the line/word with the cursor |
| 47 | In the editor, look at the image, table, math and diagram; click the table and the diagram | Rendered in place; clicking one shows its Markdown for editing, moving away renders it again |
| 48 | Click a task box in the editor | `[ ]` ↔ `[x]` changes in the text; title shows `• ` |
| 49 | Select a word, `Ctrl/Cmd+B`, then `Ctrl/Cmd+B` again | Word becomes `**bold**`, then plain again; the outline does not toggle |
| 50 | `Ctrl/Cmd+I`, `Ctrl/Cmd+K`, ``Ctrl/Cmd+` `` | Italic, a `[text](url)` link with `url` selected, inline code |
| 51 | `Ctrl/Cmd+/` or the Source button | Every Markdown mark visible in a plain monospace view; again to return |
| 52 | Type, `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` | Undo and redo work; after a reload from disk, undo doesn't bring back the old text |
| 53 | `Ctrl/Cmd`+click a link in the editor | Web links open in the browser, `.md` links in a new window |
| 54 | Edit one word in a file under git, save, `git diff` | Only that line changed |
| 55 | Open a 5,000-line Markdown file in the editor and type | No noticeable delay |
