# md-editor

A tiny Markdown viewer with a plain-text edit mode, for Windows, macOS and Linux.
Double-click a `.md` file and read it properly rendered: tables, highlighted code, images,
math (KaTeX) and diagrams (Mermaid). Press `Ctrl+E` (`Cmd+E` on macOS) to edit it in place,
Typora-style, and `Ctrl+S` to save. Each installer is under **10 MB**, because md-editor uses the web view
that already ships with your operating system instead of bundling a browser.

![md-editor showing a Markdown document](docs/images/screenshot-light.png)

## Features

- Opens `.md` / `.markdown` files with a double-click, in reading mode
- GitHub-style rendering: tables, task lists, highlighted code, images, math (KaTeX), diagrams (Mermaid)
- **Outline** of the document's headings on the left; the section you're reading is highlighted; drag the divider to make it wider or narrower
- **Find in document**, case-insensitive and aware of Turkish `İ`/`ı`
- **Text size** you can change and that's remembered
- **Copy** button on code blocks
- **Reloads automatically** when another program changes the file (asks first if you have unsaved edits)
- **Typora-style editing** (`Ctrl/Cmd+E`): you see headings, bold text, links, images, tables, math and diagrams while you type; the Markdown marks appear only where the cursor is. `Ctrl/Cmd+/` shows the plain source. Saving changes only what you changed; line endings and encoding are kept exactly as they were
- **Recent files** on the start screen; window size and position are remembered
- Light and dark theme follow the system; English or Turkish follows the system language
- Tells you when a new version is out, with a button to the download page

## Download

Get the latest version from the [Releases page](https://github.com/sbugrayy/md-editor/releases).

| System | File |
|---|---|
| Windows 10/11 | `md-editor_x.y.z_x64-setup.exe` or `md-editor_x.y.z_x64_en-US.msi` |
| macOS (Apple Silicon: M1 and newer) | `md-editor_x.y.z_aarch64.dmg` |
| macOS (Intel) | `md-editor_x.y.z_x64.dmg` |
| Ubuntu, Debian, Mint… | `md-editor_x.y.z_amd64.deb` |
| Fedora, openSUSE… | `md-editor-x.y.z-1.x86_64.rpm` |

Other Linux distributions: [build from source](#build-from-source). There is no AppImage, because
an AppImage would have to bundle the whole web engine (70 MB+).

### First launch: unsigned app warning

md-editor is free and open source and is not code-signed, so your system will warn you once.

- **macOS:** right-click the app in *Applications* → **Open** → **Open**. If macOS says the app is
  "damaged", run this once in Terminal:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/md-editor.app"
  ```
- **Windows:** on the blue SmartScreen dialog click **More info** → **Run anyway**.
  On older Windows 10 installs without the Edge WebView2 runtime, the installer downloads it.

### Make md-editor the default app for `.md` files

- **Windows:** right-click a `.md` file → **Open with** → **Choose another app** → **md-editor** →
  tick **Always use this app**.
- **macOS:** select a `.md` file in Finder → **File** → **Get Info** → **Open with:** md-editor →
  **Change All…**
- **Linux:** right-click a `.md` file → **Open With…** / **Properties** → choose md-editor and set
  it as default. From a terminal:
  ```bash
  xdg-mime default md-editor.desktop text/markdown
  ```

## Keyboard shortcuts

| Action | Windows / Linux | macOS |
|---|---|---|
| Switch between reading and editing | `Ctrl+E` | `Cmd+E` |
| Save | `Ctrl+S` | `Cmd+S` |
| Open a file | `Ctrl+O` | `Cmd+O` |
| Close window | `Ctrl+W` | `Cmd+W` |
| Find in document | `Ctrl+F` | `Cmd+F` |
| Show/hide the outline | `Ctrl+Shift+L` | `Cmd+Shift+L` |
| Bigger / smaller / normal text | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` | `Cmd+=` / `Cmd+-` / `Cmd+0` |
| **While editing:** bold / italic / link / inline code | `Ctrl+B` / `Ctrl+I` / `Ctrl+K` / ``Ctrl+` `` | `Cmd+B` / `Cmd+I` / `Cmd+K` / ``Cmd+` `` |
| **While editing:** show the Markdown source | `Ctrl+/` | `Cmd+/` |
| **While editing:** undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` | `Cmd+Z` / `Cmd+Shift+Z` |
| **While editing:** open a link | `Ctrl`+click | `Cmd`+click |

## Build from source

Requirements: [Node.js](https://nodejs.org/) 22+, [Rust](https://rustup.rs/) (stable), and on
Linux the WebKitGTK development packages:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```bash
npm ci
```

```bash
npm run tauri build
```

The installers are written to `src-tauri/target/release/bundle/`.

For development, `npm run tauri dev` starts the app with live reload. `npm run dev` runs only the
UI in a normal browser with a built-in sample document.

### Tests

```bash
npm test
```

```bash
npm run e2e
```

```bash
cd src-tauri && cargo test
```

A manual checklist for each release is in [docs/manual-test.md](docs/manual-test.md).

## Releasing

Push a tag such as `v0.1.0`. GitHub Actions builds every installer, checks that each is under
10 MB, and attaches them to a **draft** release that you publish by hand.

## Privacy

md-editor has no accounts, no analytics and no telemetry. Your documents never leave your computer.
It connects to the internet only in these cases:

- **Update check:** at most once a day it asks GitHub
  (`api.github.com/repos/sbugrayy/md-editor/releases/latest`) whether a newer version exists.
  Like any web request this shows GitHub your IP address; nothing about you or your files is sent.
- **Images in your documents** whose address starts with `http://` or `https://` are loaded from that address.
- **Links** you open go to your web browser.

## Security

See [SECURITY.md](SECURITY.md) for how to report a security problem.

## License

md-editor is free software under the [GNU General Public License v3.0](LICENSE).
It includes open-source libraries under their own licenses; see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) (also installed with the app). Run `npm run notices`
to regenerate that file after changing dependencies; CI fails if it is out of date.
