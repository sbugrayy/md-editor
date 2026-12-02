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

describe('theme changes', () => {
  it('keeps the diagram source on the rendered holder', async () => {
    const el = root('<pre class="mermaid">graph TD; A--&gt;B</pre><pre class="mermaid">bad</pre>');
    const render = vi.fn().mockResolvedValueOnce('<svg></svg>').mockRejectedValueOnce(new Error('x'));
    await renderMermaidBlocks(el, render);
    expect([...el.querySelectorAll('[data-mermaid-source]')].map((h) => h.getAttribute('data-mermaid-source'))).toEqual([
      'graph TD; A-->B',
      'bad',
    ]);
  });

  it('rerenderMermaid renders each diagram again with the same code', async () => {
    const { rerenderMermaid } = await import('../../src/markdown/mermaid');
    const el = root('<pre class="mermaid">graph TD; A--&gt;B</pre>');
    const render = vi.fn().mockResolvedValue('<svg id="s"></svg>');
    await renderMermaidBlocks(el, render);
    await rerenderMermaid(el, render);
    expect(render).toHaveBeenCalledTimes(2);
    expect(render.mock.calls.map((c) => c[1])).toEqual(['graph TD; A-->B', 'graph TD; A-->B']);
    expect(el.querySelectorAll('.mermaid-diagram')).toHaveLength(1);
  });
});

describe('review fixes: mermaid source line', () => {
  it('keeps the block source line on the rendered holder', async () => {
    const el = root('<pre class="mermaid" data-source-line="7" data-source-end="10">graph TD; A</pre>');
    await renderMermaidBlocks(el, vi.fn().mockResolvedValue('<svg></svg>'));
    expect(el.querySelector('.mermaid-diagram')?.getAttribute('data-source-line')).toBe('7');
    expect(el.querySelector('.mermaid-diagram')?.getAttribute('data-source-end')).toBe('10');
  });
});
