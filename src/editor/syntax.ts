import type { BlockContext, Line, MarkdownConfig } from '@lezer/markdown';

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
        const input = (cx as unknown as { input?: { length: number; read(from: number, to: number): string } }).input;
        if (!input || !/\n(---|\.\.\.)[ \t]*(\n|$)/.test(input.read(0, Math.min(input.length, 100_000)))) return false;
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
