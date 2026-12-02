import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { FrontMatter, MathSyntax } from '../../src/editor/syntax';

function nodes(doc: string, name: string): string[] {
  const s = EditorState.create({ doc, extensions: [markdown({ base: markdownLanguage, extensions: [FrontMatter, MathSyntax] })] });
  const out: string[] = [];
  ensureSyntaxTree(s, s.doc.length, 5000)!.iterate({
    enter: (n) => {
      if (n.name === name) out.push(s.sliceDoc(n.from, n.to));
    },
  });
  return out;
}

describe('math syntax', () => {
  it('parses inline and block math', () => {
    expect(nodes('a $x^2$ b', 'InlineMath')).toEqual(['$x^2$']);
    expect(nodes('text\n\n$$\n\\int x\n$$\n\nafter', 'BlockMath')).toEqual(['$$\n\\int x\n$$']);
    expect(nodes('$$ e = mc^2 $$', 'BlockMath')).toEqual(['$$ e = mc^2 $$']);
  });

  it('no math inside code', () => {
    expect(nodes('`$x$` and\n\n```\n$$\nx\n$$\n```\n', 'InlineMath')).toEqual([]);
    expect(nodes('```\n$$\nx\n$$\n```\n', 'BlockMath')).toEqual([]);
  });

  it('a lone $ price is not math', () => {
    expect(nodes('costs $5 and $6 today', 'InlineMath')).toEqual([]);
    expect(nodes('just $ one', 'InlineMath')).toEqual([]);
  });

  it('an unclosed $$ is not a math block', () => {
    expect(nodes('$$\nnever closed\n\ntext', 'BlockMath')).toEqual([]);
  });
});
