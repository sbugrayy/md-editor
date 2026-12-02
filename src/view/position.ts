/** Mapping between a place in the reading view and a line in the editor. */
import { caretTop } from './caret';
import { lineToOffset } from './outline';

const blocks = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-source-line]')];
const lineOf = (el: Element) => Number(el.getAttribute('data-source-line'));

/** Source line of the first block whose bottom is below `viewportTop` (0 if none). */
export function topSourceLine(article: ParentNode, viewportTop: number): number {
  const el = blocks(article).find((b) => b.getBoundingClientRect().bottom > viewportTop + 1);
  return el ? lineOf(el) : 0;
}

/** The last block that starts at or before `line`. */
export function elementForLine(article: ParentNode, line: number): HTMLElement | null {
  let found: HTMLElement | null = null;
  for (const el of blocks(article)) {
    if (lineOf(el) <= line) found = el;
    else break;
  }
  return found;
}

/**
 * The (0-based) line at the top of the editor's visible area; wrapped lines are measured.
 * When only the tail of a long wrapped line shows at the top and the next line starts in the
 * upper half of the view, the next line is the one the reader is looking at.
 */
export function lineAtTop(editor: HTMLTextAreaElement): number {
  const text = editor.value;
  const lines = text.split('\n');
  const top = editor.scrollTop;
  const limit = top + editor.clientHeight * 0.5;
  let line = lineContainingTop(editor);
  const startsAt = caretTop(editor, lineToOffset(text, line));
  if (startsAt < top - 2 && line + 1 < lines.length && caretTop(editor, lineToOffset(text, line + 1)) < limit) line++;
  // Blank lines carry no content: look at the next visible line that has some.
  while (!lines[line].trim() && line + 1 < lines.length && caretTop(editor, lineToOffset(text, line + 1)) < limit) line++;
  return line;
}

function lineContainingTop(editor: HTMLTextAreaElement): number {
  const text = editor.value;
  const total = text.split('\n').length;
  const target = editor.scrollTop + 1;
  let lo = 0;
  let hi = total - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (caretTop(editor, lineToOffset(text, mid)) <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
