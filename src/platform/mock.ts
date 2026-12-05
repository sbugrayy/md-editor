// Dev-only stand-in for Tauri so the UI can run (and be tested) in a plain browser.
// Only imported when import.meta.env.DEV is true, so it never ships.
import type { Platform } from './types';

const PIC =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" rx="10" fill="#60a5fa"/><text x="120" y="48" font-size="20" text-anchor="middle" fill="white" font-family="sans-serif">local image</text></svg>',
  );

const SAMPLE = `---
title: Sample
---
# Mdot sample

A **tiny** Markdown viewer with ~~heavy~~ light footprint. See https://example.com or [another file](docs/other.md).

## Table

| Feature | Supported |
|---|:---:|
| Tables | ✓ |
| Code | ✓ |
| Math | ✓ |

## Tasks

- [x] Render Markdown
- [ ] Take over the world

## Code

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`

## Image

![local](./pic.svg)

## Math

Inline $e^{i\\pi} + 1 = 0$ and a block:

$$
\\int_0^1 x^2\\,dx = \\frac{1}{3}
$$

## Diagram

\`\`\`mermaid
graph LR
  A[Double-click .md] --> B[Mdot]
  B --> C{Read or edit}
\`\`\`

> Quotes, \`inline code\`, and <details><summary>raw HTML</summary>work too.</details>
`;

const EDGE = `# Edge cases

[Jump to scripts](#scripts) · [broken link](https://fail.example/)

\`\`\`mermaid
graph TD; A-->
\`\`\`

${'Filler paragraph.\n\n'.repeat(60)}
## Scripts

The end.
`;

const LONG = Array.from(
  { length: 12 },
  (_, i) => `## Section ${i + 1}\n\n${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(18)}\n`,
).join('\n');

const LIST =
  '# Doc\n\n' +
  Array.from({ length: 6 }, (_, i) => `## Part ${i + 1}\n\n${'Some words to read here. '.repeat(30)}\n`).join('\n') +
  '\n## List\n\n' +
  Array.from({ length: 200 }, (_, i) => `- item ${i}`).join('\n') +
  '\n';

const CODE =
  '# Code\n\nIntro.\n\n```js\n' + Array.from({ length: 300 }, (_, i) => `line${i}();`).join('\n') + '\n```\n\nEnd.\n';

const SHORT = 'Intro\n\n# T\n\nsee [ok](https://example.com/)\n\nother\n\nlast line\n';

const BIG = Array.from({ length: 1000 }, (_, i) => `## Heading ${i}\n\nSome **bold** text.\n`).join('\n');

const TABLE_LINK = '# Links\n\n| Doc | Web |\n|---|---|\n| [other](docs/other.md) | [web](https://example.com/) |\n\nAfter.\n';

interface MockState {
  readDelayMs: number;
  errors: string[];
  reloadAsked: string[];
  reloadAnswer: 'reload' | 'keep';
  writeExternally: (path: string, contents: string) => void;
  saved: { path: string; contents: string }[];
  openedUrls: string[];
  openedWindows: string[];
  createAnswer: string | null;
  dragOver: (over: boolean) => void;
  /** What the unsaved-changes dialog answers, and the file names it was asked about. */
  unsavedAnswer: 'save' | 'discard' | 'cancel';
  unsavedAsked: string[];
  closeWindowCalls: number;
  /** Simulates the OS opening a file in this window, files dropped on it, and the window's close button. */
  loadFile: (path: string) => void;
  dropFiles: (paths: string[]) => void;
  requestClose: () => Promise<boolean>;
}

export function createMockPlatform(): Platform {
  const files: Record<string, string> = { '/sample/README.md': SAMPLE, '/sample/edge.md': EDGE, '/sample/long.md': LONG, '/sample/list.md': LIST, '/sample/code.md': CODE, '/sample/short.md': SHORT, '/sample/big.md': BIG, '/sample/table-link.md': TABLE_LINK, '/sample/docs/other.md': '# Other\n\nSecond document.\n', '/sample/third.md': '# Third\n\nThe third document.\n' };
  const stamps: Record<string, { modified: number; size: number }> = {};
  for (const [p, c] of Object.entries(files)) stamps[p] = { modified: 1, size: c.length };
  const state: MockState = {
    readDelayMs: 0,
    errors: [],
    reloadAsked: [],
    reloadAnswer: 'keep',
    writeExternally: (path, contents) => {
      files[path] = contents;
      stamps[path] = { modified: Date.now(), size: contents.length };
    },
    saved: [], openedUrls: [], openedWindows: [],
    createAnswer: '/sample/Untitled.md',
    dragOver: () => {},
    unsavedAnswer: 'discard',
    unsavedAsked: [],
    closeWindowCalls: 0,
    loadFile: () => {},
    dropFiles: () => {},
    requestClose: async () => true,
  };
  (window as unknown as { __mock: MockState }).__mock = state;
  
  return {
    isMac: /Mac/i.test(navigator.userAgent),
    initialPath: async () => {
      const params = new URLSearchParams(location.search);
      if (params.has('welcome')) return null;
      return params.get('file') ?? '/sample/README.md';
    },
    readDocument: async (path) => {
      if (!(path in files)) throw new Error(`No such file: ${path}`);
      const contents = files[path];
      if (state.readDelayMs) await new Promise((r) => setTimeout(r, state.readDelayMs));
      return contents;
    },
    saveDocument: async (path, contents) => {
      files[path] = contents;
      stamps[path] = { modified: Date.now(), size: contents.length };
      state.saved.push({ path, contents });
    },
    pickFile: async () => '/sample/README.md',
    openWindow: async (path) => void state.openedWindows.push(path ?? ''),
    documentLoaded: async () => {},
    openUrl: async (url) => {
      if (url.includes('fail.example')) throw new Error('Not allowed to open this URL');
      state.openedUrls.push(url);
    },
    setTitle: async (title) => void (document.title = title),
    closeWindow: async () => void state.closeWindowCalls++,
    imageUrl: () => PIC,
    confirmUnsaved: async (name) => {
      state.unsavedAsked.push(name);
      return state.unsavedAnswer;
    },
    showError: async (msg) => void state.errors.push(msg),
    documentStamp: async (path) => stamps[path] ?? null,
    confirmReload: async (name) => {
      state.reloadAsked.push(name);
      return state.reloadAnswer;
    },
    onFocus: async () => {},
    appVersion: async () => '0.3.0',
    fetchLatestRelease: async () => {
      const raw = localStorage.getItem('mock.latestRelease');
      if (!raw) throw new Error('offline');
      return JSON.parse(raw);
    },
    onLoadFile: async (cb) => {
      state.loadFile = cb;
    },
    onFileDrop: async (cb) => {
      state.dropFiles = cb;
    },
    onFileDrag: async (cb) => {
      state.dragOver = cb;
    },
    createDocument: async () => {
      const path = state.createAnswer;
      if (path && !(path in files)) {
        files[path] = '';
        stamps[path] = { modified: Date.now(), size: 0 };
      }
      return path;
    },
    onCloseRequested: async (cb) => {
      state.requestClose = cb;
    },
  };
}
