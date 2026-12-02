import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { buildDecorations, HIDE } from '../../src/editor/preview';
import { FrontMatter } from '../../src/editor/syntax';

function state(doc: string, cursor = doc.length) {
  return EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: [markdown({ base: markdownLanguage, extensions: [FrontMatter] })],
  });
}

/** Decorations as readable entries: "line:cls@pos", "mark:cls@from-to", "hide@from-to". */
function decos(s: EditorState): string[] {
  const out: string[] = [];
  buildDecorations(s).between(0, s.doc.length, (from, to, d) => {
    if (d === HIDE) out.push(`hide@${from}-${to}`);
    else if (from === to && d.spec.class) out.push(`line:${d.spec.class}@${from}`);
    else if (d.spec.class) out.push(`mark:${d.spec.class}@${from}-${to}`);
  });
  return out;
}

describe('live preview decorations', () => {
  it('heading line gets cm-h2 and # is hidden when the cursor is elsewhere', () => {
    const s = state('## Title\n\ntext', 12);
    const d = decos(s);
    expect(d).toContain('line:cm-h2@0');
    expect(d).toContain('hide@0-3');
  });

  it('# is shown when the cursor is on the heading line', () => {
    expect(decos(state('## Title\n\ntext', 5))).not.toContain('hide@0-3');
  });

  it('bold marks hidden unless the selection touches the bold text', () => {
    const doc = 'a **bold** b';
    const away = decos(state(doc, 0));
    expect(away).toContain('mark:cm-strong@2-10');
    expect(away).toEqual(expect.arrayContaining(['hide@2-4', 'hide@8-10']));
    const inside = decos(state(doc, 6));
    expect(inside).toContain('mark:cm-strong@2-10');
    expect(inside.filter((x) => x.startsWith('hide'))).toEqual([]);
  });

  it('link syntax hidden; text styled; shown when the cursor is inside', () => {
    const doc = 'see [site](https://x.org) now';
    const away = decos(state(doc, 0));
    expect(away).toContain('mark:cm-link-text@5-9');
    expect(away).toEqual(expect.arrayContaining(['hide@4-5', 'hide@9-25']));
    expect(decos(state(doc, 7)).filter((x) => x.startsWith('hide'))).toEqual([]);
  });

  it('front matter is not a heading', () => {
    const d = decos(state('---\ntitle: x\n---\n# H\n', 20));
    expect(d.filter((x) => x.startsWith('line:cm-frontmatter'))).toEqual([
      'line:cm-frontmatter@0',
      'line:cm-frontmatter@4',
      'line:cm-frontmatter@13',
    ]);
    expect(d.some((x) => x.startsWith('line:cm-h2'))).toBe(false);
    expect(d).toContain('line:cm-h1@17');
  });

  it('a --- line later in the document is still a rule, not front matter', () => {
    const d = decos(state('text\n\n---\n\nmore', 0));
    expect(d.some((x) => x.includes('cm-frontmatter'))).toBe(false);
    expect(d).toContain('line:cm-hr cm-hr-hidden@6');
  });

  it('fenced code lines get cm-codeblock; marks inside code are not hidden', () => {
    const d = decos(state('```\n**x**\n```\n\nend', 0));
    expect(d).toEqual(expect.arrayContaining(['line:cm-codeblock@0', 'line:cm-codeblock@4', 'line:cm-codeblock@10']));
    expect(d.filter((x) => x.startsWith('hide'))).toEqual([]);
    expect(d.some((x) => x.includes('cm-strong'))).toBe(false);
  });

  it('quote lines get cm-quote and > is hidden off the line', () => {
    const d = decos(state('> said\n\nx', 9));
    expect(d).toContain('line:cm-quote@0');
    expect(d).toContain('hide@0-2');
  });

  it('bare web addresses are styled as links', () => {
    expect(decos(state('see https://example.com now', 0))).toContain('mark:cm-link-text@4-23');
  });
});
