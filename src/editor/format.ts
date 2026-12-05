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

/** Line numbers (1-based) covered by the main selection; a selection ending at a line start excludes that line. */
function selectedLines(state: EditorState): number[] {
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from).number;
  let last = state.doc.lineAt(to).number;
  if (to > from && state.doc.line(last).from === to && last > first) last--;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

function mapped(state: EditorState, changes: { from: number; to?: number; insert: string }[]): TransactionSpec {
  const set = state.changes(changes);
  return { changes: set, selection: state.selection.map(set, 1) };
}

/** Adds `prefix` (e.g. "> ") to every selected line, or removes it when all of them already have it. */
export function toggleLinePrefix(state: EditorState, prefix: string): TransactionSpec {
  const lines = selectedLines(state).map((n) => state.doc.line(n));
  const all = lines.every((l) => l.text.startsWith(prefix));
  return mapped(
    state,
    lines.flatMap((l) =>
      all ? [{ from: l.from, to: l.from + prefix.length, insert: '' }] : l.text.startsWith(prefix) ? [] : [{ from: l.from, insert: prefix }],
    ),
  );
}

const NUMBERED = /^\d+\. /;

/** Numbers the selected lines "1. 2. 3.", or removes the numbers when all of them already have one. */
export function toggleNumberedList(state: EditorState): TransactionSpec {
  const lines = selectedLines(state).map((n) => state.doc.line(n));
  if (lines.every((l) => NUMBERED.test(l.text))) {
    return mapped(
      state,
      lines.map((l) => ({ from: l.from, to: l.from + (NUMBERED.exec(l.text)?.[0].length ?? 0), insert: '' })),
    );
  }
  return mapped(
    state,
    lines.map((l, i) => {
      const old = NUMBERED.exec(l.text)?.[0].length ?? 0;
      return { from: l.from, to: l.from + old, insert: `${i + 1}. ` };
    }),
  );
}

/** Heading level of the caret line: none → # → ## → ### → none. */
export function cycleHeading(state: EditorState): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head);
  const match = /^(#{1,6})\s+/.exec(line.text);
  const level = match ? match[1].length : 0;
  const next = level >= 3 ? 0 : level + 1;
  const old = match ? match[0].length : 0;
  return mapped(state, [{ from: line.from, to: line.from + old, insert: next ? `${'#'.repeat(next)} ` : '' }]);
}

/** A fenced code block around the selection (or an empty one with the caret inside). */
export function insertCodeBlock(state: EditorState): TransactionSpec {
  const { from, to } = state.selection.main;
  const text = state.sliceDoc(from, to);
  const before = from > state.doc.lineAt(from).from ? '\n' : '';
  const after = to < state.doc.lineAt(to).to ? '\n' : '';
  const insert = `${before}\`\`\`\n${text}\n\`\`\`${after}`;
  const caret = from + before.length + 4 + text.length; // end of the text line, before the closing fence
  return {
    changes: { from, to, insert },
    selection: text ? EditorSelection.range(from + before.length + 4, caret) : EditorSelection.cursor(caret),
  };
}

/** `![selection](url)` with "url" selected; with no selection, `![](url)` with the caret in the []. */
export function insertImage(state: EditorState): TransactionSpec {
  const { from, to } = state.selection.main;
  const text = state.sliceDoc(from, to);
  const insert = `![${text}](url)`;
  const sel = text
    ? EditorSelection.range(from + text.length + 4, from + text.length + 7)
    : EditorSelection.cursor(from + 2);
  return { changes: { from, to, insert }, selection: sel };
}

const TABLE = '| Column 1 | Column 2 |\n| --- | --- |\n|  |  |';

/** A 2×1 table template on its own lines, with "Column 1" selected. */
export function insertTable(state: EditorState): TransactionSpec {
  const { from, to } = state.selection.main;
  const before = from > state.doc.lineAt(from).from ? '\n\n' : '';
  const after = to < state.doc.lineAt(to).to ? '\n\n' : '\n';
  const start = from + before.length + 2; // after "| "
  return {
    changes: { from, to, insert: before + TABLE + after },
    selection: EditorSelection.range(start, start + 'Column 1'.length),
  };
}
