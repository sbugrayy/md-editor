import { describe, expect, it } from 'vitest';
import { clearHighlight, findAll, fold, highlight } from '../../src/view/search';

describe('search', () => {
  it('folds all Turkish I forms and keeps offsets', () => {
    const s = 'İstanbul ISPARTA ılık Iğdır';
    expect(fold(s)).toHaveLength(s.length);
    expect(fold('İIıi')).toBe('iiii');
    expect(findAll('İstanbul ve istanbul', 'ISTANBUL')).toEqual([0, 12]);
    expect(findAll('Işık', 'ışık')).toEqual([0]);
  });

  it('treats query literally', () => {
    expect(findAll('x a.b (c)* y', 'a.b (c)*')).toEqual([2]);
    expect(findAll('axb', 'a.b')).toEqual([]);
  });

  it('finds non-overlapping matches and ignores empty queries', () => {
    expect(findAll('aaaa', 'aa')).toEqual([0, 2]);
    expect(findAll('abc', '')).toEqual([]);
  });

  it('highlight wraps matches and skips diagrams, math and buttons', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<p>Find me, find ME</p><pre><code>find in code</code></pre>' +
      '<span class="katex">find</span><div class="mermaid-diagram"><svg><text>find</text></svg></div>' +
      '<button>find</button>';
    const marks = highlight(root, 'find');
    expect(marks).toHaveLength(3);
    expect(marks.map((m) => m.textContent)).toEqual(['Find', 'find', 'find']);
    expect(root.querySelector('pre mark.search-hit')).not.toBeNull();
    expect(root.querySelector('.katex mark, svg mark, button mark')).toBeNull();
  });

  it('clearHighlight restores original text nodes', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>one two one</p>';
    highlight(root, 'one');
    clearHighlight(root);
    expect(root.innerHTML).toBe('<p>one two one</p>');
    expect(root.querySelector('p')!.childNodes).toHaveLength(1);
  });
});

describe('review fixes: search', () => {
  it('does not mark diagram source waiting to be rendered', () => {
    const root = document.createElement('div');
    root.innerHTML = '<pre class="mermaid">graph LR; Double-click --> app</pre><p>Double-click here</p>';
    expect(highlight(root, 'double-click')).toHaveLength(1);
    expect(root.querySelector('pre.mermaid mark')).toBeNull();
  });
});
