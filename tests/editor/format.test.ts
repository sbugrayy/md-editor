import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { insertLink, toggleTask, toggleWrap } from '../../src/editor/format';

function run(doc: string, from: number, to: number, f: (s: EditorState) => TransactionSpec) {
  const s = EditorState.create({ doc, selection: EditorSelection.range(from, to) });
  const next = s.update(f(s)).state;
  const sel = next.selection.main;
  return { text: next.doc.toString(), sel: [sel.from, sel.to] };
}

describe('formatting commands', () => {
  it('bold wraps a selection', () => {
    expect(run('a word b', 2, 6, (s) => toggleWrap(s, '**'))).toEqual({ text: 'a **word** b', sel: [4, 8] });
  });

  it('bold unwraps an already bold selection', () => {
    expect(run('a **word** b', 4, 8, (s) => toggleWrap(s, '**')).text).toBe('a word b');
    expect(run('a **word** b', 2, 10, (s) => toggleWrap(s, '**')).text).toBe('a word b');
  });

  it('bold on an empty selection inserts **** with the caret inside', () => {
    expect(run('ab', 1, 1, (s) => toggleWrap(s, '**'))).toEqual({ text: 'a****b', sel: [3, 3] });
  });

  it('italic and inline code wrap', () => {
    expect(run('x', 0, 1, (s) => toggleWrap(s, '*')).text).toBe('*x*');
    expect(run('x', 0, 1, (s) => toggleWrap(s, '`')).text).toBe('`x`');
  });

  it('insertLink selects url', () => {
    const r = run('see site now', 4, 8, insertLink);
    expect(r.text).toBe('see [site](url) now');
    expect(r.text.slice(r.sel[0], r.sel[1])).toBe('url');
    const empty = run('ab', 1, 1, insertLink);
    expect(empty.text).toBe('a[](url)b');
    expect(empty.sel).toEqual([2, 2]);
  });

  it('toggleTask flips the box', () => {
    expect(run('- [ ] x', 0, 0, (s) => toggleTask(s, 2)).text).toBe('- [x] x');
    expect(run('- [X] x', 0, 0, (s) => toggleTask(s, 2)).text).toBe('- [ ] x');
  });
});

describe('review fixes: formatting', () => {
  it('italic on the word inside bold makes it bold italic', () => {
    expect(run('a **word** b', 4, 8, (s) => toggleWrap(s, '*')).text).toBe('a ***word*** b');
  });
  it('bold twice on an empty selection leaves the text as it was', () => {
    const once = run('ab', 1, 1, (s) => toggleWrap(s, '**'));
    expect(run(once.text, once.sel[0], once.sel[1], (s) => toggleWrap(s, '**')).text).toBe('ab');
  });
});
