/**
 * Pixel positions inside a <textarea>, accounting for soft-wrapped lines. A hidden "mirror"
 * element with the same width, padding and font lays out the text the same way.
 */

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const COPIED = [
  'boxSizing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'tabSize',
  'textTransform',
  'wordSpacing',
] as const;

function mirror(textarea: HTMLTextAreaElement): HTMLDivElement {
  const style = getComputedStyle(textarea);
  const div = document.createElement('div');
  for (const prop of COPIED) div.style[prop] = style[prop];
  Object.assign(div.style, {
    position: 'absolute',
    top: '0',
    left: '-99999px',
    visibility: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: style.wordBreak,
    border: '0',
    boxSizing: 'border-box',
    width: `${textarea.clientWidth}px`,
  });
  document.body.append(div);
  return div;
}

/**
 * Boxes (in the textarea's scrolled content coordinates, i.e. compare with scrollTop) covering
 * the text from `start` to `end`. With start === end, one zero-width box at the caret.
 */
export function textBoxes(textarea: HTMLTextAreaElement, start: number, end = start): Box[] {
  const div = mirror(textarea);
  try {
    const value = textarea.value;
    div.append(value.slice(0, start));
    const span = document.createElement('span');
    span.textContent = end > start ? value.slice(start, end) : '​';
    div.append(span, value.slice(end) || '​');
    const base = div.getBoundingClientRect();
    return [...span.getClientRects()].map((r) => ({
      top: r.top - base.top,
      left: r.left - base.left,
      width: end > start ? r.width : 0,
      height: r.height,
    }));
  } finally {
    div.remove();
  }
}

/** Top of the line containing `offset`, in scrolled content coordinates. */
export function caretTop(textarea: HTMLTextAreaElement, offset: number): number {
  return textBoxes(textarea, offset)[0]?.top ?? 0;
}
