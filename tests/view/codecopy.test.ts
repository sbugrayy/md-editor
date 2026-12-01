import { afterEach, describe, expect, it, vi } from 'vitest';
import { addCopyButtons } from '../../src/view/codecopy';
import { strings } from '../../src/strings';

afterEach(() => vi.useRealTimers());

describe('addCopyButtons', () => {
  it('adds a button to code blocks but not front matter or mermaid', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<pre class="front-matter"><code>title: x</code></pre>' +
      '<pre><code class="hljs">let a = 1;</code></pre>' +
      '<div class="mermaid-diagram"><svg></svg></div><pre class="mermaid">graph</pre>';
    addCopyButtons(root, vi.fn());
    expect(root.querySelectorAll('button.copy-code')).toHaveLength(1);
    expect(root.querySelector('pre:not(.front-matter) button.copy-code')).not.toBeNull();
  });

  it('click copies text and shows copied label', async () => {
    vi.useFakeTimers();
    const root = document.createElement('div');
    root.innerHTML = '<pre><code>echo hi\n</code></pre>';
    const copy = vi.fn().mockResolvedValue(undefined);
    addCopyButtons(root, copy);
    const button = root.querySelector<HTMLButtonElement>('button.copy-code')!;
    expect(button.textContent).toBe(strings.copy);
    button.click();
    await vi.runAllTicks();
    await Promise.resolve();
    expect(copy).toHaveBeenCalledWith('echo hi\n');
    expect(button.textContent).toBe(strings.copied);
    vi.advanceTimersByTime(1500);
    expect(button.textContent).toBe(strings.copy);
  });
});
