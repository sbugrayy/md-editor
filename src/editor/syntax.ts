import type { BlockContext, InlineContext, Line, MarkdownConfig } from '@lezer/markdown';

/** The text being parsed, from `from` on (BlockContext only exposes it at runtime). */
function sourceFrom(cx: BlockContext, from: number): string {
  const input = (cx as unknown as { input?: { length: number; read(from: number, to: number): string } }).input;
  return input ? input.read(from, Math.min(input.length, from + 200_000)) : '';
}

/**
 * YAML front matter: `---` on the very first line, up to the next `---` (or `...`) line.
 * Without it, Markdown reads `---` / `title: x` / `---` as a rule and a heading.
 */
export const FrontMatter: MarkdownConfig = {
  defineNodes: [{ name: 'FrontMatter', block: true }, { name: 'FrontMatterMark' }],
  parseBlock: [
    {
      name: 'FrontMatter',
      before: 'HorizontalRule',
      parse(cx: BlockContext, line: Line) {
        if (cx.lineStart !== 0 || line.text !== '---') return false;
        // Only commit when a closing line exists. BlockContext can only peek one line ahead
        // publicly, so read the source it parses from (present at runtime, not in the types).
        if (!/\n(---|\.\.\.)[ \t]*(\n|$)/.test(sourceFrom(cx, 0))) return false;
        const marks = [cx.elt('FrontMatterMark', 0, 3)];
        while (cx.nextLine()) {
          if (/^(---|\.\.\.)[ \t]*$/.test(line.text)) {
            const end = cx.lineStart + line.text.length;
            marks.push(cx.elt('FrontMatterMark', cx.lineStart, cx.lineStart + 3));
            cx.nextLine();
            cx.addElement(cx.elt('FrontMatter', 0, end, marks));
            return true;
          }
        }
        return false;
      },
    },
  ],
};

const DOLLAR = 36;
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === -1;
const isDigit = (c: number) => c >= 48 && c <= 57;

/**
 * Math like the reading view (KaTeX): `$…$` inline (no space just inside the dollars, not
 * followed by a digit, so "$5 and $6" stays text) and `$$` blocks.
 */
export const MathSyntax: MarkdownConfig = {
  defineNodes: [{ name: 'InlineMath' }, { name: 'BlockMath', block: true }, { name: 'MathMark' }],
  parseInline: [
    {
      name: 'InlineMath',
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== DOLLAR || cx.char(pos + 1) === DOLLAR || cx.char(pos - 1) === DOLLAR) return -1;
        if (isSpace(cx.char(pos + 1))) return -1;
        for (let i = pos + 1; i < cx.end; i++) {
          const c = cx.char(i);
          if (c === 10) return -1;
          if (c === 92) {
            i++; // escaped character
            continue;
          }
          if (c !== DOLLAR) continue;
          if (isSpace(cx.char(i - 1)) || isDigit(cx.char(i + 1))) return -1;
          return cx.addElement(
            cx.elt('InlineMath', pos, i + 1, [cx.elt('MathMark', pos, pos + 1), cx.elt('MathMark', i, i + 1)]),
          );
        }
        return -1;
      },
    },
  ],
  parseBlock: [
    {
      name: 'BlockMath',
      before: 'FencedCode',
      parse(cx: BlockContext, line: Line) {
        const text = line.text.trim();
        if (!text.startsWith('$$')) return false;
        const start = cx.lineStart + line.pos;
        // $$ … $$ on one line
        if (text.length > 4 && text.endsWith('$$')) {
          const end = cx.lineStart + line.text.length;
          cx.nextLine();
          cx.addElement(cx.elt('BlockMath', start, end, [cx.elt('MathMark', start, start + 2), cx.elt('MathMark', end - 2, end)]));
          return true;
        }
        if (text !== '$$') return false;
        // Only a block if a closing $$ line follows.
        const rest = sourceFrom(cx, cx.lineStart + line.text.length);
        if (!/\n[ \t]*\$\$[ \t]*(\n|$)/.test(rest)) return false;
        const marks = [cx.elt('MathMark', start, start + 2)];
        while (cx.nextLine()) {
          if (line.text.trim() === '$$') {
            const closeAt = cx.lineStart + line.pos;
            const end = cx.lineStart + line.text.length;
            marks.push(cx.elt('MathMark', closeAt, closeAt + 2));
            cx.nextLine();
            cx.addElement(cx.elt('BlockMath', start, end, marks));
            return true;
          }
        }
        return false;
      },
    },
  ],
};
