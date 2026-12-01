/** Find in document: case- and Turkish-I-insensitive literal matching, and <mark> highlighting. */

const SKIP = 'pre.mermaid, .mermaid-diagram, .mermaid-error, .katex, svg, button, mark.search-hit';

/** Case-folds text to a string of the same length (so offsets line up). All of İ I ı i match. */
export function fold(text: string): string {
  let out = '';
  for (const ch of text) {
    if (ch === 'İ' || ch === 'I' || ch === 'ı') {
      out += 'i';
      continue;
    }
    const lower = ch.toLowerCase();
    out += lower.length === ch.length ? lower : ch;
  }
  return out;
}

/** Start offsets of non-overlapping matches of `query` in `text`. */
export function findAll(text: string, query: string): number[] {
  if (!query) return [];
  const hay = fold(text);
  const needle = fold(query);
  const out: number[] = [];
  let i = hay.indexOf(needle);
  while (i !== -1) {
    out.push(i);
    i = hay.indexOf(needle, i + needle.length);
  }
  return out;
}

/** Wraps every match inside text nodes of `root` in <mark class="search-hit">, in document order. */
export function highlight(root: HTMLElement, query: string): HTMLElement[] {
  const marks: HTMLElement[] = [];
  if (!query) return marks;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const text = node.data;
    const hits = findAll(text, query);
    if (hits.length === 0) continue;
    const frag = document.createDocumentFragment();
    let pos = 0;
    for (const start of hits) {
      if (start > pos) frag.append(text.slice(pos, start));
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      mark.textContent = text.slice(start, start + query.length);
      frag.append(mark);
      marks.push(mark);
      pos = start + query.length;
    }
    if (pos < text.length) frag.append(text.slice(pos));
    node.replaceWith(frag);
  }
  return marks;
}

export function clearHighlight(root: HTMLElement): void {
  const parents = new Set<Node>();
  root.querySelectorAll('mark.search-hit').forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    mark.replaceWith(...mark.childNodes);
    parents.add(parent);
  });
  parents.forEach((p) => p.normalize());
}
