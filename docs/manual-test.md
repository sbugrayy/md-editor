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
