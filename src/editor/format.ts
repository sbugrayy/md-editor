/** Formatting commands as pure state → transaction functions. */
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';

/**
 * Wraps each selection in `marker` (e.g. "**"), or removes it when the selection is already
 * wrapped (markers just outside or included in the selection). An empty selection gets the
 * pair of markers with the caret between them.
 */
export function toggleWrap(state: EditorState, marker: string): TransactionSpec {
  const n = marker.length;
  return state.changeByRange((range) => {
    const { from, to } = range;
    const text = state.sliceDoc(from, to);
    // Selection includes the markers: **word**
    if (text.length >= 2 * n && text.startsWith(marker) && text.endsWith(marker)) {
      return {
        changes: [
          { from, to: from + n, insert: '' },
          { from: to - n, to, insert: '' },
        ],
        range: EditorSelection.range(from, to - 2 * n),
      };
    }
    // Caret between an empty pair: **|** → remove the pair
    if (from === to && state.sliceDoc(from - n, from) === marker && state.sliceDoc(to, to + n) === marker) {
      return {
        changes: { from: from - n, to: to + n, insert: '' },
        range: EditorSelection.cursor(from - n),
      };
    }
    // Markers just outside the selection: **[word]** (but "*" next to "**" is a different mark)
    const longerRun =
      state.sliceDoc(from - n - 1, from - n) === marker[0] || state.sliceDoc(to + n, to + n + 1) === marker[0];
    if (state.sliceDoc(from - n, from) === marker && state.sliceDoc(to, to + n) === marker && to > from && !longerRun) {
      return {
        changes: [
          { from: from - n, to: from, insert: '' },
          { from: to, to: to + n, insert: '' },
        ],
        range: EditorSelection.range(from - n, to - n),
      };
    }
    return {
      changes: [
        { from, insert: marker },
        { from: to, insert: marker },
      ],
      range: EditorSelection.range(from + n, to + n),
    };
  });
}

/** `[selection](url)` with "url" selected; with no selection, `[](url)` with the caret in []. */
export function insertLink(state: EditorState): TransactionSpec {
  return state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    const insert = `[${text}](url)`;
    const range2 = text
      ? EditorSelection.range(range.from + text.length + 3, range.from + text.length + 6)
      : EditorSelection.cursor(range.from + 1);
    return { changes: { from: range.from, to: range.to, insert }, range: range2 };
  });
}

/** Flips the task box `[ ]` / `[x]` that starts at `pos`. */
export function toggleTask(state: EditorState, pos: number): TransactionSpec {
  const checked = /x/i.test(state.sliceDoc(pos + 1, pos + 2));
  return { changes: { from: pos + 1, to: pos + 2, insert: checked ? ' ' : 'x' }, userEvent: 'input' };
}
