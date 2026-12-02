import { strings } from '../strings';

export type MermaidRender = (id: string, code: string) => Promise<string>;

let counter = 0;
let initialized = false;

const defaultRender: MermaidRender = async (id, code) => {
  const { default: mermaid } = await import('mermaid');
  if (!initialized) {
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: dark ? 'dark' : 'default',
      suppressErrorRendering: true,
    });
    initialized = true;
  }
  try {
    const { svg } = await mermaid.render(id, code);
    return svg;
  } finally {
    // mermaid leaves its temporary container in <body> when rendering fails
    document.getElementById(`d${id}`)?.remove();
    document.getElementById(id)?.remove();
  }
};

/** Replaces every `pre.mermaid` under root with its diagram, or an error box if it fails. */
export async function renderMermaidBlocks(root: ParentNode, render: MermaidRender = defaultRender): Promise<void> {
  const blocks = [...root.querySelectorAll<HTMLElement>('pre.mermaid')];
  for (const block of blocks) {
    const code = block.textContent ?? '';
    const holder = block.ownerDocument.createElement('div');
    try {
      holder.className = 'mermaid-diagram';
      holder.innerHTML = await render(`mermaid-${++counter}`, code);
    } catch (e) {
      holder.className = 'mermaid-error';
      const title = block.ownerDocument.createElement('strong');
      title.textContent = strings.diagramError;
      const detail = block.ownerDocument.createElement('pre');
      detail.textContent = e instanceof Error ? e.message : String(e);
      holder.replaceChildren(title, detail);
    }
    holder.dataset.mermaidSource = code;
    // Keep the block's place in the source so read/edit switching can still find it.
    if (block.dataset.sourceLine) holder.dataset.sourceLine = block.dataset.sourceLine;
    if (block.dataset.sourceEnd) holder.dataset.sourceEnd = block.dataset.sourceEnd;
    block.replaceWith(holder);
  }
}

/** Makes the next default render pick up the current light/dark scheme. */
export function resetMermaidTheme(): void {
  initialized = false;
}

/** Draws every already-rendered diagram again (e.g. after the system theme changed). */
export async function rerenderMermaid(root: ParentNode, render: MermaidRender = defaultRender): Promise<void> {
  root.querySelectorAll<HTMLElement>('[data-mermaid-source]').forEach((holder) => {
    const pre = holder.ownerDocument.createElement('pre');
    pre.className = 'mermaid';
    pre.textContent = holder.dataset.mermaidSource ?? '';
    if (holder.dataset.sourceLine) pre.dataset.sourceLine = holder.dataset.sourceLine;
    if (holder.dataset.sourceEnd) pre.dataset.sourceEnd = holder.dataset.sourceEnd;
    holder.replaceWith(pre);
  });
  await renderMermaidBlocks(root, render);
}
