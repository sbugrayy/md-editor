import { describe, expect, it } from 'vitest';
import { resolveImagePath, rewriteLocalImages } from '../../src/view/images';

describe('resolveImagePath', () => {
  it('relative path', () => {
    expect(resolveImagePath('img/a.png', '/d/a.md')).toBe('/d/img/a.png');
    expect(resolveImagePath('./img/a.png', '/d/a.md')).toBe('/d/img/a.png');
  });

  it('resolves percent-encoded and unicode paths', () => {
    expect(resolveImagePath('resim%201.png', '/Ayşe/n/a.md')).toBe('/Ayşe/n/resim 1.png');
    expect(resolveImagePath('görsel.png', 'C:\\Users\\Ayşe\\a.md')).toBe('C:\\Users\\Ayşe\\görsel.png');
  });

  it('parent dirs', () => {
    expect(resolveImagePath('../x.png', '/d/sub/a.md')).toBe('/d/x.png');
    expect(resolveImagePath('..\\x.png', 'C:\\d\\sub\\a.md')).toBe('C:\\d\\x.png');
  });

  it('absolute paths stay absolute', () => {
    expect(resolveImagePath('/abs/p.png', '/d/a.md')).toBe('/abs/p.png');
    expect(resolveImagePath('D:\\pics\\p.png', 'C:\\d\\a.md')).toBe('D:\\pics\\p.png');
  });

  it('remote and data urls are null', () => {
    expect(resolveImagePath('https://x.org/a.png', '/d/a.md')).toBeNull();
    expect(resolveImagePath('http://x.org/a.png', '/d/a.md')).toBeNull();
    expect(resolveImagePath('data:image/png;base64,AA', '/d/a.md')).toBeNull();
    expect(resolveImagePath('mdimg://localhost/x', '/d/a.md')).toBeNull();
  });
});

describe('rewriteLocalImages', () => {
  it('rewrites only local images', () => {
    const root = document.createElement('div');
    root.innerHTML = '<img src="a.png"><img src="https://x.org/b.png">';
    rewriteLocalImages(root, '/d/doc.md', (p) => 'u:' + p);
    const srcs = [...root.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(srcs).toEqual(['u:/d/a.png', 'https://x.org/b.png']);
  });
});

describe('review fixes: images', () => {
  it('ignores ?query and #fragment in local image sources', () => {
    expect(resolveImagePath('docs/a.png?raw=true', '/d/a.md')).toBe('/d/docs/a.png');
    expect(resolveImagePath('a.svg#icon', '/d/a.md')).toBe('/d/a.svg');
  });

  it('keeps UNC prefixes', () => {
    expect(resolveImagePath('img/a.png', '\\\\nas\\docs\\readme.md')).toBe('\\\\nas\\docs\\img\\a.png');
    expect(resolveImagePath('../a.png', '\\\\nas\\docs\\sub\\readme.md')).toBe('\\\\nas\\docs\\a.png');
  });
});
