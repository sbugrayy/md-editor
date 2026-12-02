/** Mapping between a place in the reading view and a line in the editor. */

const blocks = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-source-line]')];
const lineOf = (el: Element) => Number(el.getAttribute('data-source-line'));
const endOf = (el: Element) => Number(el.getAttribute('data-source-end') ?? lineOf(el) + 1);

/** The source line `fraction` (0–1) of the way through a block spanning [start, end). */
export function lineInBlock(start: number, end: number, fraction: number): number {
  const span = Math.max(1, end - start);
  return start + Math.min(span - 1, Math.max(0, Math.floor(fraction * span)));
}

/** How far (0–1) through a block spanning [start, end) a source line is. */
export function offsetInBlock(start: number, end: number, line: number): number {
  const span = end - start;
  return span <= 1 ? 0 : Math.min(1, Math.max(0, (line - start) / span));
}

/**
 * Source line at `viewportTop`: the first block whose bottom is below it, and inside a long
 * block (a list, a code block, a table) the line as far down as the view is into the block.
 */
export function topSourceLine(article: ParentNode, viewportTop: number): number {
  const el = blocks(article).find((b) => b.getBoundingClientRect().bottom > viewportTop + 1);
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  const fraction = r.height > 0 ? (viewportTop - r.top) / r.height : 0;
  return lineInBlock(lineOf(el), endOf(el), fraction);
}

/** Where `line` is inside its block, in px from the block's top. */
export function pixelOffsetForLine(el: Element, line: number): number {
  return offsetInBlock(lineOf(el), endOf(el), line) * el.getBoundingClientRect().height;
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
