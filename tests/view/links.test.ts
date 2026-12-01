import { describe, expect, it } from 'vitest';
import { classifyLink } from '../../src/view/links';

describe('classifyLink', () => {
  it('external for https and mailto', () => {
    expect(classifyLink('https://x.org/a', '/d/a.md')).toEqual({ kind: 'external', url: 'https://x.org/a' });
    expect(classifyLink('mailto:a@b.c', null)).toEqual({ kind: 'external', url: 'mailto:a@b.c' });
  });

  it('anchor decodes percent-encoding', () => {
    expect(classifyLink('#%C3%A7ok', '/d/a.md')).toEqual({ kind: 'anchor', id: 'çok' });
  });

  it('relative md resolves against doc dir', () => {
    expect(classifyLink('../b.md#x', '/d/sub/a.md')).toEqual({ kind: 'markdown', path: '/d/b.md' });
    expect(classifyLink('c%20d.markdown?q=1', '/d/a.md')).toEqual({ kind: 'markdown', path: '/d/c d.markdown' });
  });

  it('windows doc paths', () => {
    expect(classifyLink('b.MD', 'C:\\n\\a.md')).toEqual({ kind: 'markdown', path: 'C:\\n\\b.MD' });
  });

  it('javascript: and file: are none', () => {
    expect(classifyLink('javascript:alert(1)', '/d/a.md')).toEqual({ kind: 'none' });
    expect(classifyLink('file:///etc/passwd', '/d/a.md')).toEqual({ kind: 'none' });
  });

  it('relative link with no document is none', () => {
    expect(classifyLink('b.md', null)).toEqual({ kind: 'none' });
  });

  it('non-markdown relative files are none', () => {
    expect(classifyLink('report.pdf', '/d/a.md')).toEqual({ kind: 'none' });
  });
});

describe('review fixes: links', () => {
  it('findAnchor finds prefixed heading ids inside the document only', async () => {
    const { findAnchor } = await import('../../src/view/links');
    document.body.innerHTML = '<button id="open"></button><article><h2 id="user-content-open">Open</h2><h2 id="user-content-çok">Ç</h2></article>';
    const article = document.querySelector('article')!;
    expect(findAnchor(article, 'open')?.tagName).toBe('H2');
    expect(findAnchor(article, 'çok')?.tagName).toBe('H2');
    expect(findAnchor(article, 'missing')).toBeNull();
  });

  it('UNC document paths keep their leading backslashes', () => {
    expect(classifyLink('b.md', '\\\\nas\\docs\\a.md')).toEqual({ kind: 'markdown', path: '\\\\nas\\docs\\b.md' });
  });
});
