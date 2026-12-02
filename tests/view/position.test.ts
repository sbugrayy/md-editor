import { describe, expect, it } from 'vitest';
import { elementForLine, topSourceLine } from '../../src/view/position';

function article(html: string): HTMLElement {
  const el = document.createElement('article');
  el.innerHTML = html;
  return el;
}

describe('position', () => {
  it('elementForLine picks the last block at or before the line', () => {
    const a = article('<h1 data-source-line="0">A</h1><p data-source-line="2">p</p><ul data-source-line="6"><li>x</li></ul>');
    expect(elementForLine(a, 0)?.tagName).toBe('H1');
    expect(elementForLine(a, 4)?.tagName).toBe('P');
    expect(elementForLine(a, 99)?.tagName).toBe('UL');
    expect(elementForLine(article('<p data-source-line="3">x</p>'), 1)).toBeNull();
  });

  it('topSourceLine returns 0 for an empty article', () => {
    expect(topSourceLine(article(''), 0)).toBe(0);
  });
});
