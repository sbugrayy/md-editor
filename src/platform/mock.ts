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
# md-editor sample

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
  A[Double-click .md] --> B[md-editor]
  B --> C{Read or edit}
\`\`\`

> Quotes, \`inline code\`, and <details><summary>raw HTML</summary>work too.</details>
`;

interface MockState {
  saved: { path: string; contents: string }[];
  openedUrls: string[];
  openedWindows: string[];
}

export function createMockPlatform(): Platform {
  const state: MockState = { saved: [], openedUrls: [], openedWindows: [] };
  (window as unknown as { __mock: MockState }).__mock = state;
  const files: Record<string, string> = { '/sample/README.md': SAMPLE };
  return {
    isMac: /Mac/i.test(navigator.userAgent),
    initialPath: async () => new URLSearchParams(location.search).get('file') ?? '/sample/README.md',
    readDocument: async (path) => {
      if (!(path in files)) throw new Error(`No such file: ${path}`);
      return files[path];
    },
    saveDocument: async (path, contents) => {
      files[path] = contents;
      state.saved.push({ path, contents });
    },
    pickFile: async () => '/sample/README.md',
    openWindow: async (path) => void state.openedWindows.push(path),
    documentLoaded: async () => {},
    openUrl: async (url) => void state.openedUrls.push(url),
    setTitle: async (title) => void (document.title = title),
    closeWindow: async () => {},
    imageUrl: () => PIC,
    confirmUnsaved: async () => 'discard',
    showError: async (msg) => console.error(msg),
    onLoadFile: async () => {},
    onFileDrop: async () => {},
    onCloseRequested: async () => {},
  };
}
