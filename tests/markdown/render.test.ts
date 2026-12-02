import { describe, expect, it, vi } from 'vitest';
import { renderMarkdown } from '../../src/markdown/render';

function dom(html: string): Document {
  return new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
}

describe('renderMarkdown', () => {
  it('renders GFM table', async () => {
    const d = dom(await renderMarkdown('| A | B |\n|---|---|\n| 1 | 2 |\n'));
    expect(d.querySelector('table')).not.toBeNull();
    expect([...d.querySelectorAll('th')].map((t) => t.textContent)).toEqual(['A', 'B']);
  });

  it('renders strikethrough and autolinks', async () => {
    const html = await renderMarkdown('~~old~~ see https://example.com');
    expect(html).toContain('<s>old</s>');
    expect(html).toContain('<a href="https://example.com">');
  });

  it('renders task list checkboxes as disabled inputs', async () => {
    const d = dom(await renderMarkdown('- [ ] todo\n- [x] done\n'));
    const boxes = d.querySelectorAll('input[type=checkbox]');
    expect(boxes.length).toBe(2);
    boxes.forEach((b) => expect(b.hasAttribute('disabled')).toBe(true));
    expect(d.querySelectorAll('input[type=checkbox][checked]').length).toBe(1);
  });

  it('highlights known languages', async () => {
    const html = await renderMarkdown('```ts\nconst x: number = 1;\n```\n');
    expect(html).toContain('class="hljs');
    expect(html).toContain('hljs-keyword');
  });

  it('renders unknown languages as escaped text', async () => {
    const d = dom(await renderMarkdown('```zzz\n<b>hi</b>\n```\n'));
    expect(d.querySelector('pre code')?.textContent).toBe('<b>hi</b>\n');
    expect(d.querySelector('pre code b')).toBeNull();
  });

  it('emits mermaid blocks untouched for later rendering', async () => {
    const d = dom(await renderMarkdown('```mermaid\ngraph TD; A-->B\n```\n'));
    const pre = d.querySelector('pre.mermaid');
    expect(pre?.textContent?.trim()).toBe('graph TD; A-->B');
  });

  it('adds GitHub-style heading ids', async () => {
    const html = await renderMarkdown('## Kurulum Adımları');
    expect(html).toContain('id="user-content-kurulum-adımları"');
  });

  it('shows YAML front matter as a muted code block', async () => {
    const d = dom(await renderMarkdown('---\ntitle: x\n---\n# H\n'));
    const pre = d.querySelector('pre.front-matter');
    expect(pre?.textContent).toContain('title: x');
    expect(pre?.nextElementSibling?.tagName).toBe('H1');
  });

  it('strips scripts, event handlers and javascript: links', async () => {
    const html = await renderMarkdown(
      '<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>\n\n[y](javascript:alert(2))',
    );
    const d = dom(html);
    expect(d.querySelector('script')).toBeNull();
    expect(html).not.toContain('onerror');
    const hrefs = [...d.querySelectorAll('[href]')].map((e) => e.getAttribute('href'));
    expect(hrefs.some((h) => h?.toLowerCase().startsWith('javascript:'))).toBe(false);
  });

  it('keeps safe raw HTML', async () => {
    const d = dom(await renderMarkdown('<details><summary>S</summary>B</details>\n\n<img width="50" src="a.png">\n'));
    expect(d.querySelector('details summary')?.textContent).toBe('S');
    expect(d.querySelector('img')?.getAttribute('width')).toBe('50');
  });
});

describe('math', () => {
  it('does not load KaTeX for documents without math', async () => {
    vi.resetModules();
    const m = await import('../../src/markdown/render');
    await m.renderMarkdown('# no math, costs 5 dollars');
    expect(m.isMathLoaded()).toBe(false);
  });

  it('renders inline and block math with KaTeX', async () => {
    vi.resetModules();
    const m = await import('../../src/markdown/render');
    const html = await m.renderMarkdown('Inline $x^2$ here.\n\n$$\n\\int x\\,dx\n$$\n');
    const d = dom(html);
    expect(d.querySelector('.katex')).not.toBeNull();
    expect(d.querySelector('.katex-display')).not.toBeNull();
    expect(m.isMathLoaded()).toBe(true);
  });
});

describe('review fixes', () => {
  it('removes forms and form controls but keeps task checkboxes', async () => {
    const html = await renderMarkdown(
      '<form action="https://evil.example/x"><input name=pw type=password><button formaction="https://evil.example">Go</button><select></select><textarea></textarea></form>\n\n- [ ] task\n',
    );
    expect(html).not.toContain('<form');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain('formaction');
    expect(dom(html).querySelector('input[type=checkbox]')).not.toBeNull();
  });

  it('keeps ids for headings that clash with document properties', async () => {
    const html = await renderMarkdown('## Scripts\n\n## Images\n');
    expect(html).toContain('id="user-content-scripts"');
    expect(html).toContain('id="user-content-images"');
  });
});

describe('source lines', () => {
  it('tags blocks with their source line', async () => {
    const d = dom(await renderMarkdown('# A\n\npara\n\n- x\n\n```js\nlet a\n```\n\n```mermaid\ngraph TD\n```\n'));
    const lines = [...d.querySelectorAll('[data-source-line]')].map((e) => `${e.tagName}:${e.getAttribute('data-source-line')}`);
    expect(lines).toEqual(['H1:0', 'P:2', 'UL:4', 'PRE:6', 'PRE:10']);
  });

  it('source lines account for front matter', async () => {
    const d = dom(await renderMarkdown('---\na: 1\n---\n# H\n'));
    expect(d.querySelector('pre.front-matter')?.getAttribute('data-source-line')).toBe('0');
    expect(d.querySelector('h1')?.getAttribute('data-source-line')).toBe('3');
  });
});

describe('review fixes: source ranges', () => {
  it('tags blocks with where they end too', async () => {
    const d = dom(await renderMarkdown('- a\n- b\n- c\n\npara\n'));
    expect(d.querySelector('ul')?.getAttribute('data-source-end')).toBe('4'); // markdown-it includes the blank line after a list
    expect(d.querySelector('p')?.getAttribute('data-source-end')).toBe('5');
  });
});
