import { describe, expect, it, vi } from 'vitest';
import {
  activeIndex,
  headingsFromDom,
  headingsFromSource,
  lineToOffset,
  renderOutline,
  setActive,
} from '../../src/view/outline';

describe('outline', () => {
  it('headingsFromDom picks h1–h3 with ids', () => {
    const root = document.createElement('div');
    root.innerHTML = '<h1 id="a">A</h1><p>x</p><h2 id="b">B <code>c</code></h2><h4>no</h4><h3 id="d">D</h3>';
    expect(headingsFromDom(root)).toEqual([
      { level: 1, text: 'A', id: 'a' },
      { level: 2, text: 'B c', id: 'b' },
      { level: 3, text: 'D', id: 'd' },
    ]);
  });

  it('headingsFromSource reads ATX levels 1–3 and line numbers', () => {
    const src = '# Title\n\ntext\n## Sub ##\n#### deep\n###   Third  \n#nospace';
    expect(headingsFromSource(src)).toEqual([
      { level: 1, text: 'Title', line: 0 },
      { level: 2, text: 'Sub', line: 3 },
      { level: 3, text: 'Third', line: 5 },
    ]);
  });

  it('ignores headings inside fenced code', () => {
    const src = '# Real\n```bash\n# comment\n```\n~~~\n## also code\n~~~\n## After';
    expect(headingsFromSource(src).map((h) => h.text)).toEqual(['Real', 'After']);
  });

  it('ignores front matter', () => {
    expect(headingsFromSource('---\n# not: a heading\n---\n# Yes').map((h) => h.text)).toEqual(['Yes']);
  });

  it('activeIndex', () => {
    expect(activeIndex([0, 400, 900], 100)).toBe(0);
    expect(activeIndex([0, 400, 900], 450)).toBe(1);
    expect(activeIndex([0, 400, 900], 2000)).toBe(2);
    expect(activeIndex([300, 400], 100)).toBe(0);
    expect(activeIndex([], 100)).toBe(-1);
  });

  it('renderOutline renders levels and calls onSelect', () => {
    const ul = document.createElement('ul');
    const onSelect = vi.fn();
    const hs = [
      { level: 1 as const, text: 'A' },
      { level: 2 as const, text: 'B' },
    ];
    renderOutline(ul, hs, onSelect);
    const items = ul.querySelectorAll('li');
    expect([...items].map((li) => li.className)).toEqual(['lvl-1', 'lvl-2']);
    expect(items[1].querySelector('button')?.title).toBe('B');
    items[1].querySelector('button')!.click();
    expect(onSelect).toHaveBeenCalledWith(hs[1], 1);
    setActive(ul, 1);
    expect(items[1].classList.contains('active')).toBe(true);
    expect(items[0].classList.contains('active')).toBe(false);
  });

  it('lineToOffset', () => {
    expect(lineToOffset('ab\ncd\nef', 0)).toBe(0);
    expect(lineToOffset('ab\ncd\nef', 2)).toBe(6);
    expect(lineToOffset('ab', 5)).toBe(2);
  });
});

describe('clampOutlineWidth', async () => {
  const { clampOutlineWidth } = await import('../../src/view/outline');
  it('keeps the outline between 160 px and half the window', () => {
    expect(clampOutlineWidth(100, 1000)).toBe(160);
    expect(clampOutlineWidth(900, 1000)).toBe(500);
    expect(clampOutlineWidth(300, 1000)).toBe(300);
    expect(clampOutlineWidth(200, 300)).toBe(150);
  });
});
