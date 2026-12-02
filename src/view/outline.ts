/** The heading outline: reading headings from the rendered page or the source, and drawing the list. */

export interface Heading {
  level: 1 | 2 | 3;
  text: string;
  id?: string;
  line?: number;
}

export function headingsFromDom(root: ParentNode): Heading[] {
  return [...root.querySelectorAll<HTMLElement>('h1, h2, h3')].map((el) => ({
    level: Number(el.tagName[1]) as 1 | 2 | 3,
    text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(),
    id: el.id,
  }));
}

const ATX = /^ {0,3}(#{1,3})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** ATX headings (levels 1–3) in Markdown source, skipping fenced code and front matter. */
export function headingsFromSource(source: string): Heading[] {
  const lines = source.split('\n');
  const out: Heading[] = [];
  let start = 0;
  if (/^---\s*$/.test(lines[0] ?? '')) {
    const end = lines.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
    if (end > 0) start = end + 1;
  }
  let fence: string | null = null;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const f = FENCE.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const m = ATX.exec(line);
    if (m) out.push({ level: m[1].length as 1 | 2 | 3, text: m[2].trim(), line: i });
  }
  return out;
}

/** Index of the last heading whose top is at or above `threshold` (0 if none is yet); -1 when empty. */
export function activeIndex(tops: number[], threshold: number): number {
  if (tops.length === 0) return -1;
  let idx = 0;
  tops.forEach((top, i) => {
    if (top <= threshold) idx = i;
  });
  return idx;
}

export function renderOutline(
  list: HTMLElement,
  headings: Heading[],
  onSelect: (h: Heading, index: number) => void,
): void {
  list.replaceChildren(
    ...headings.map((h, i) => {
      const li = document.createElement('li');
      li.className = `lvl-${h.level}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = h.text;
      button.title = h.text;
      button.addEventListener('click', () => onSelect(h, i));
      li.append(button);
      return li;
    }),
  );
}

export function setActive(list: HTMLElement, index: number): void {
  list.querySelectorAll('li').forEach((li, i) => {
    const on = i === index;
    if (on && !li.classList.contains('active')) li.scrollIntoView?.({ block: 'nearest' });
    li.classList.toggle('active', on);
  });
}

/** Character offset where `line` (0-based) starts; clamps to the end of the text. */
export function lineToOffset(text: string, line: number): number {
  let offset = 0;
  for (let i = 0; i < line; i++) {
    const nl = text.indexOf('\n', offset);
    if (nl === -1) return text.length;
    offset = nl + 1;
  }
  return offset;
}

/** Outline width limits: at least 160 px, at most half the window. */
export function clampOutlineWidth(width: number, windowWidth: number): number {
  const max = Math.floor(windowWidth * 0.5);
  return max < 160 ? max : Math.max(160, Math.min(width, max));
}
