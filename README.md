<p align="center"><img src="docs/images/logo.svg" width="96" alt="Mdot logo"></p>

# Mdot

A tiny Markdown viewer with a plain-text edit mode, for Windows, macOS and Linux.
Double-click a `.md` file and read it properly rendered: tables, highlighted code, images,
math (KaTeX) and diagrams (Mermaid). Press `Ctrl+E` (`Cmd+E` on macOS) to edit it in place,
Typora-style, and `Ctrl+S` to save. Each installer is under **10 MB**, because Mdot uses the web view
that already ships with your operating system instead of bundling a browser.

![Mdot showing a Markdown document](docs/images/screenshot-light.png)

![Split view: source on the left, live preview on the right](docs/images/screenshot-split.png)

## Features

- Opens `.md` / `.markdown` files with a double-click, in reading mode, each in its own **tab**
- **Menu bar** (File, Edit, View, Help) with recent files and an About dialog
- GitHub-style rendering: tables, task lists, highlighted code, images, math (KaTeX), diagrams (Mermaid)
- **Outline** of the document's headings on the left; the section you're reading is highlighted; drag the divider to make it wider or narrower
- **Find in document**, case-insensitive and aware of Turkish `İ`/`ı`
- **Text size** you can change and that's remembered
- **Copy** button on code blocks
- **Reloads automatically** when another program changes the file (asks first if you have unsaved edits)
- **Typora-style editing** (`Ctrl/Cmd+E`): you see headings, bold text, links, images, tables, math and diagrams while you type; the Markdown marks appear only where the cursor is. `Ctrl/Cmd+/` shows the plain source. Saving changes only what you changed; line endings and encoding are kept exactly as they were
- **Split view** (`Ctrl/Cmd+\\`): source on the left, preview on the right, a draggable divider, and both panes scroll together
- **Formatting toolbar** while editing: bold, italic, strikethrough, heading, link, image, quote, code block, lists and table. The source view (`Ctrl/Cmd+/`) adds line numbers and syntax colours
- **Status bar** with word, character and line counts, the file type and whether your changes are saved
- **New document** and **recent files** on the start screen, which also shows a clear drop target while you drag a file over the window; window size and position are remembered
- **Settings** for the theme (System, Dark or Light) and the text size
- English or Turkish follows the system language
- Tells you when a new version is out, with a button to the download page

## Download

Get the latest version from the [Releases page](https://github.com/sbugrayy/mdot/releases).

| System | File |
|---|---|
| Windows 10/11 | `Mdot_x.y.z_x64-setup.exe` or `Mdot_x.y.z_x64_en-US.msi` |
| macOS (Apple Silicon: M1 and newer) | `Mdot_x.y.z_aarch64.dmg` |
| macOS (Intel) | `Mdot_x.y.z_x64.dmg` |
| Ubuntu, Debian, Mint… | `Mdot_x.y.z_amd64.deb` |
| Fedora, openSUSE… | `Mdot-x.y.z-1.x86_64.rpm` |

Other Linux distributions: [build from source](#build-from-source). There is no AppImage, because
an AppImage would have to bundle the whole web engine (70 MB+).

### First launch: unsigned app warning

Mdot is free and open source and is not code-signed yet (see the [code signing policy](#code-signing-policy)),
so your system will warn you once.

- **macOS:** right-click the app in *Applications* → **Open** → **Open**. If macOS says the app is
  "damaged", run this once in Terminal:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Mdot.app"
  ```
- **Windows:** on the blue SmartScreen dialog click **More info** → **Run anyway**.
  On older Windows 10 installs without the Edge WebView2 runtime, the installer downloads it.

### Uninstall

- **Windows:** *Settings* → *Apps* → *Installed apps* → **Mdot** → *Uninstall* (or the uninstaller in the
  start menu folder).
- **macOS:** drag **Mdot** from *Applications* to the Bin.
- **Linux:** `sudo apt remove mdot` (deb) or `sudo dnf remove mdot` (rpm).

Mdot keeps only its settings (recent files, text size, window position) in the web view's local storage;
deleting the app's data folder removes them.

### Make Mdot the default app for `.md` files

- **Windows:** right-click a `.md` file → **Open with** → **Choose another app** → **Mdot** →
  tick **Always use this app**.
- **macOS:** select a `.md` file in Finder → **File** → **Get Info** → **Open with:** Mdot →
  **Change All…**
- **Linux:** right-click a `.md` file → **Open With…** / **Properties** → choose Mdot and set
  it as default. From a terminal:
  ```bash
  xdg-mime default Mdot.desktop text/markdown
  ```

## Keyboard shortcuts

| Action | Windows / Linux | macOS |
|---|---|---|
| Switch between reading and editing | `Ctrl+E` | `Cmd+E` |
| Save | `Ctrl+S` | `Cmd+S` |
| Open a file | `Ctrl+O` | `Cmd+O` |
| Close tab | `Ctrl+W` | `Cmd+W` |
| Close window | `Ctrl+Shift+W` | `Cmd+Shift+W` |
| Next / previous tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Go to tab 1–9 | `Ctrl+1` … `Ctrl+9` | `Cmd+1` … `Cmd+9` |
| Split view (source and preview) | `Ctrl+\` | `Cmd+\` |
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

## Design

All colours, sizes and timings live in one place, [`src/styles/tokens.css`](src/styles/tokens.css); dark is the
base theme and light is derived from the same names. The UI uses Inter and JetBrains Mono (bundled, Latin and
Latin Extended only) and [Lucide](https://lucide.dev) icons.

## Help and contact

- **Something broken or missing?** [Open an issue](https://github.com/sbugrayy/mdot/issues/new/choose)
  (the start screen of the app links here too). Please say which version and operating system you use.
- **Questions and ideas:** [Discussions](https://github.com/sbugrayy/mdot/discussions).
- **Security problems:** report them privately, see [SECURITY.md](SECURITY.md).

## Privacy

Mdot has no accounts, no analytics and no telemetry. Your documents never leave your computer.
It connects to the internet only in these cases:

- **Update check:** at most once a day it asks GitHub
  (`api.github.com/repos/sbugrayy/mdot/releases/latest`) whether a newer version exists.
  Like any web request this shows GitHub your IP address; nothing about you or your files is sent.
- **Images in your documents** whose address starts with `http://` or `https://` are loaded from that address.
- **Links** you open go to your web browser.

## Code signing policy

Windows installers are signed so that Windows can show who published them. The macOS and Linux builds are not
signed with a certificate.

> **Status:** Mdot has applied to the SignPath Foundation. Until the application is accepted, no Windows
> installer is signed. This note is removed when the first signed release is published.

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org)

- **Team roles.** Mdot is maintained by one person, [@sbugrayy](https://github.com/sbugrayy), who is the
  author (commits to the repository), the reviewer (reviews every change that comes from someone else, for
  example pull requests) and the approver (approves each signing request by hand, once per release).
  Dependency updates by Dependabot are reviewed and merged by the same person.
- **What is signed.** Only the Windows installers (`.exe` and `.msi`) that the
  [release workflow](.github/workflows/release.yml) builds on GitHub-hosted runners from the tagged commit
  of this repository, with no proprietary components. Nothing is signed from a developer's computer.
- **Multi-factor authentication** is required for the GitHub and SignPath accounts of everyone on the team.
- **Privacy.** Mdot does not transfer any information to other networked systems unless specifically requested
  by the user. The only exception is the once-a-day update check described in the [privacy section](#privacy),
  which sends nothing about you or your files.
- **Reporting a problem** with a signed release: [open an issue](https://github.com/sbugrayy/mdot/issues/new/choose),
  or report a vulnerability privately as described in [SECURITY.md](SECURITY.md).

## Security

See [SECURITY.md](SECURITY.md) for how to report a security problem.

## License

Mdot is free software under the [GNU General Public License v3.0](LICENSE).
It includes open-source libraries under their own licenses; see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) (also installed with the app). Run `npm run notices`
to regenerate that file after changing dependencies; CI fails if it is out of date.
