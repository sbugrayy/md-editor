import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  cycleHeading,
  insertCodeBlock,
  insertImage,
  insertTable,
  toggleLinePrefix,
  toggleNumberedList,
  toggleWrap,
} from '../../src/editor/format';

function run(doc: string, sel: [number, number] | number, fn: (s: EditorState) => ReturnType<typeof toggleWrap>) {
  const [anchor, head] = typeof sel === 'number' ? [sel, sel] : sel;
  const state = EditorState.create({ doc, selection: EditorSelection.single(anchor, head) });
  const next = state.update(fn(state)).state;
  return { text: next.doc.toString(), sel: next.selection.main };
}

describe('strikethrough', () => {
  it('wraps and unwraps with ~~', () => {
    expect(run('word', [0, 4], (s) => toggleWrap(s, '~~')).text).toBe('~~word~~');
    expect(run('~~word~~', [2, 6], (s) => toggleWrap(s, '~~')).text).toBe('word');
  });
});

describe('quote and bullet list', () => {
  it('prefixes every selected line, and removes it again', () => {
    expect(run('a\nb\nc', [0, 3], (s) => toggleLinePrefix(s, '> ')).text).toBe('> a\n> b\nc');
    expect(run('> a\n> b', [0, 7], (s) => toggleLinePrefix(s, '> ')).text).toBe('a\nb');
  });
  it('only touches lines that lack the prefix when some already have it', () => {
    expect(run('- a\nb', [0, 5], (s) => toggleLinePrefix(s, '- ')).text).toBe('- a\n- b');
  });
  it('a selection ending at the start of a line does not include that line', () => {
    expect(run('a\nb', [0, 2], (s) => toggleLinePrefix(s, '- ')).text).toBe('- a\nb');
  });
  it('keeps the caret on the same text', () => {
    expect(run('abc', 2, (s) => toggleLinePrefix(s, '- ')).sel.head).toBe(4);
  });
});

describe('numbered list', () => {
  it('numbers lines from 1 and removes the numbers again', () => {
    expect(run('a\nb\nc', [0, 5], toggleNumberedList).text).toBe('1. a\n2. b\n3. c');
    expect(run('1. a\n2. b', [0, 9], toggleNumberedList).text).toBe('a\nb');
  });
  it('renumbers a partly numbered selection', () => {
    expect(run('5. a\nb', [0, 6], toggleNumberedList).text).toBe('1. a\n2. b');
  });
});

describe('heading', () => {
  it('cycles none → # → ## → ### → none', () => {
    expect(run('Title', 0, cycleHeading).text).toBe('# Title');
    expect(run('# Title', 3, cycleHeading).text).toBe('## Title');
    expect(run('## Title', 3, cycleHeading).text).toBe('### Title');
    expect(run('### Title', 3, cycleHeading).text).toBe('Title');
  });
  it('turns a deeper heading back into plain text', () => {
    expect(run('#### Deep', 0, cycleHeading).text).toBe('Deep');
  });
});

describe('code block', () => {
  it('fences the selection', () => {
    expect(run('x = 1', [0, 5], insertCodeBlock).text).toBe('```\nx = 1\n```');
  });
  it('inserts an empty block with the caret inside', () => {
    const r = run('', 0, insertCodeBlock);
    expect(r.text).toBe('```\n\n```');
    expect(r.sel.head).toBe(4);
  });
  it('starts the fence on its own line when the caret is mid-line', () => {
    expect(run('abc def', [4, 7], insertCodeBlock).text).toBe('abc \n```\ndef\n```');
  });
});

describe('image and table', () => {
  it('inserts an image with "url" selected', () => {
    const r = run('', 0, insertImage);
    expect(r.text).toBe('![](url)');
    expect(r.sel.head).toBe(2);
    const withAlt = run('cat', [0, 3], insertImage);
    expect(withAlt.text).toBe('![cat](url)');
    expect(withAlt.text.slice(withAlt.sel.from, withAlt.sel.to)).toBe('url');
  });
  it('inserts a table template with the first header selected', () => {
    const r = run('', 0, insertTable);
    expect(r.text).toBe('| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n');
    expect(r.text.slice(r.sel.from, r.sel.to)).toBe('Column 1');
  });
  it('separates the table from the text before it', () => {
    expect(run('intro', 5, insertTable).text.startsWith('intro\n\n| Column 1')).toBe(true);
  });
});
