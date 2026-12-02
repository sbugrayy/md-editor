/** Mapping between a place in the reading view and a line in the editor. */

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
