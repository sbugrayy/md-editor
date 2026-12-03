import { describe, expect, it, vi } from 'vitest';
import { createLiveEditor } from '../../src/editor/live';

function make() {
  const host = document.createElement('div');
  document.body.append(host);
  const ed = createLiveEditor(host, { imageUrl: (p) => p, docPath: () => '/d/a.md', openLink: vi.fn() });
  return { ed, host };
}

describe('LiveEditor', () => {
  it('getText returns what setText put in', () => {
    const { ed } = make();
    ed.setText('# Hi\n\ntext\n');
    expect(ed.getText()).toBe('# Hi\n\ntext\n');
  });

  it('setText resets history', async () => {
    const { ed } = make();
    const { undo } = await import('@codemirror/commands');
    ed.setText('one');
    (ed as any).view.dispatch({ changes: { from: 3, insert: ' two' }, userEvent: 'input' });
    expect(ed.getText()).toBe('one two');
    ed.setText('fresh');
    undo((ed as any).view);
    expect(ed.getText()).toBe('fresh');
  });

  it('onChange fires with the new text on user input, not on setText', () => {
    const { ed } = make();
    const cb = vi.fn();
    ed.onChange(cb);
    ed.setText('a');
    expect(cb).not.toHaveBeenCalled();
    (ed as any).view.dispatch({ changes: { from: 1, insert: 'b' }, userEvent: 'input' });
    expect(cb).toHaveBeenCalledWith('ab');
  });

  it('select + selectedText', () => {
    const { ed } = make();
    ed.setText('hello world');
    ed.select(6, 11);
    expect(ed.selectedText()).toBe('world');
  });
});

