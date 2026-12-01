import { describe, expect, it, vi } from 'vitest';
import { renderMermaidBlocks } from '../../src/markdown/mermaid';
import { strings } from '../../src/strings';

function root(html: string): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

describe('renderMermaidBlocks', () => {
  it('does nothing when there are no diagrams', async () => {
    const render = vi.fn();
    await renderMermaidBlocks(root('<p>hi</p>'), render);
    expect(render).not.toHaveBeenCalled();
  });

  it('replaces pre.mermaid with rendered svg', async () => {
    const el = root('<pre class="mermaid">graph TD; A--&gt;B</pre>');
    const render = vi.fn().mockResolvedValue('<svg id="d"></svg>');
    await renderMermaidBlocks(el, render);
    expect(render).toHaveBeenCalledWith(expect.any(String), 'graph TD; A-->B');
    expect(el.querySelector('pre.mermaid')).toBeNull();
    expect(el.querySelector('svg#d')).not.toBeNull();
  });

  it('renders error box when a diagram fails', async () => {
    const el = root('<pre class="mermaid">bad</pre><pre class="mermaid">good</pre>');
    const render = vi
      .fn()
      .mockRejectedValueOnce(new Error('<b>Parse</b> error'))
      .mockResolvedValueOnce('<svg id="ok"></svg>');
    await renderMermaidBlocks(el, render);
    const err = el.querySelector('.mermaid-error');
    expect(err?.textContent).toContain(strings.diagramError);
    expect(err?.textContent).toContain('<b>Parse</b> error');
    expect(err?.querySelector('b')).toBeNull();
    expect(el.querySelector('svg#ok')).not.toBeNull();
  });
});
