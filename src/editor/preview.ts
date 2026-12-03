/** Typora-style live preview: style Markdown in place and hide its marks away from the cursor. */
import { syntaxTree } from '@codemirror/language';
import { type EditorState, Facet, type Range, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';

import type { EditorContext } from './types';
import { CheckboxWidget, ImageWidget, MathWidget, MermaidWidget, TableWidget } from './widgets';

/** Gives widgets access to the open document (for local images). */
export const editorContext = Facet.define<EditorContext, EditorContext | null>({ combine: (v) => v[0] ?? null });

/** Hides a range of Markdown syntax. */
export const HIDE = Decoration.replace({});

const line = (cls: string) => Decoration.line({ class: cls });
const mark = (cls: string) => Decoration.mark({ class: cls });
const INLINE: Record<string, string> = {
  StrongEmphasis: 'cm-strong',
  Emphasis: 'cm-em',
  Strikethrough: 'cm-strike',
  InlineCode: 'cm-inline-code',
};
const INLINE_MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'CodeMark']);

export function buildDecorations(state: EditorState): DecorationSet {
  const out: Range<Decoration>[] = [];
  const doc = state.doc;
  const ranges = state.selection.ranges;
  /** Does the selection touch [from, to]? */
  const touched = (from: number, to: number) => ranges.some((r) => r.from <= to && r.to >= from);
  const cursorLines = new Set<number>();
  for (const r of ranges) for (let l = doc.lineAt(r.from).number; l <= doc.lineAt(r.to).number; l++) cursorLines.add(l);
  const onCursorLine = (pos: number) => cursorLines.has(doc.lineAt(pos).number);
  const eachLine = (from: number, to: number, deco: Decoration) => {
    for (let l = doc.lineAt(from).number; l <= doc.lineAt(to).number; l++) out.push(deco.range(doc.line(l).from));
  };
  const hide = (from: number, to: number) => {
    if (to > from) out.push(HIDE.range(from, to));
  };
  const ctx = state.facet(editorContext);
  /** Replace whole lines [from, to] with a block widget (unless the cursor is in them). */
  const block = (from: number, to: number, widget: Decoration['spec']['widget']) => {
    const a = doc.lineAt(from).from;
    const b = doc.lineAt(to).to;
    if (!touched(a, b)) out.push(Decoration.replace({ widget, block: true }).range(a, b));
  };

  syntaxTree(state).iterate({
    enter(node) {
      const { name, from, to } = node;
      if (name === 'FrontMatter') {
        eachLine(from, to, line('cm-frontmatter'));
        return false;
      }
      if (name === 'FencedCode') {
        const info = node.node.getChild('CodeInfo');
        if (info && doc.sliceString(info.from, info.to).trim().toLowerCase() === 'mermaid') {
          const text = node.node.getChild('CodeText');
          const code = text ? doc.sliceString(text.from, text.to) : '';
          const a = doc.lineAt(from).from;
          if (touched(a, doc.lineAt(to).to)) eachLine(from, to, line('cm-codeblock'));
          else block(from, to, new MermaidWidget(code));
          return false;
        }
      }
      if (name === 'Table') {
        block(from, to, new TableWidget(doc.sliceString(doc.lineAt(from).from, doc.lineAt(to).to), ctx));
        return false;
      }
      if (name === 'BlockMath') {
        const tex = doc.sliceString(from, to).replace(/^\s*\$\$/, '').replace(/\$\$\s*$/, '').trim();
        block(from, to, new MathWidget(tex, true));
        return false;
      }
      if (name === 'InlineMath') {
        if (!touched(from, to)) out.push(Decoration.replace({ widget: new MathWidget(doc.sliceString(from + 1, to - 1), false) }).range(from, to));
        return false;
      }
      if (name === 'Image') {
        if (!touched(from, to)) {
          const url = node.node.getChild('URL');
          const text = doc.sliceString(from, to);
          const alt = /^!\[([^\]]*)\]/.exec(text)?.[1] ?? '';
          if (url) out.push(Decoration.replace({ widget: new ImageWidget(doc.sliceString(url.from, url.to), alt, ctx) }).range(from, to));
        }
        return false;
      }
      if (name === 'TaskMarker') {
        const checked = /x/i.test(doc.sliceString(from, to));
        out.push(Decoration.replace({ widget: new CheckboxWidget(checked) }).range(from, to));
        return;
      }
      if (name === 'FencedCode' || name === 'CodeBlock') {
        eachLine(from, to, line('cm-codeblock'));
        return false; // nothing inside code is Markdown
      }
      const h = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
      if (h) {
        out.push(line(`cm-h${h[1]}`).range(doc.lineAt(from).from));
        return;
      }
      if (name === 'HeaderMark') {
        const ln = doc.lineAt(from);
        const atx = node.node.parent?.name.startsWith('ATX');
        if (!atx) {
          out.push(mark('cm-setext-mark').range(from, to)); // the === / --- underline stays, muted
        } else if (!onCursorLine(from)) {
          if (from === ln.from) hide(from, Math.min(to + 1, ln.to)); // leading "## "
          else hide(Math.max(ln.from, from - 1), to); // optional closing " ##"
        }
        return;
      }
      if (name === 'Blockquote') {
        eachLine(from, to, line('cm-quote'));
        return;
      }
      if (name === 'QuoteMark') {
        if (!onCursorLine(from)) {
          const ln = doc.lineAt(from);
          hide(from, Math.min(to + (doc.sliceString(to, to + 1) === ' ' ? 1 : 0), ln.to));
        }
        return;
      }
      if (name === 'HorizontalRule') {
        out.push(line(onCursorLine(from) ? 'cm-hr' : 'cm-hr cm-hr-hidden').range(doc.lineAt(from).from));
        return;
      }
      if (name in INLINE) {
        out.push(mark(INLINE[name]).range(from, to));
        if (!touched(from, to)) {
          const cursor = node.node.cursor();
          if (cursor.firstChild())
            do {
              if (INLINE_MARKS.has(cursor.name)) hide(cursor.from, cursor.to);
            } while (cursor.nextSibling());
        }
        return name === 'InlineCode' ? false : undefined;
      }
      if (name === 'Link') {
        const marks: { from: number; to: number }[] = [];
        const cursor = node.node.cursor();
        if (cursor.firstChild())
          do {
            if (cursor.name === 'LinkMark') marks.push({ from: cursor.from, to: cursor.to });
          } while (cursor.nextSibling());
        if (marks.length >= 2) {
          const textFrom = marks[0].to;
          const textTo = marks[1].from;
          if (textTo > textFrom) out.push(mark('cm-link-text').range(textFrom, textTo));
          if (!touched(from, to)) {
            hide(marks[0].from, marks[0].to);
            hide(marks[1].from, to);
          }
        }
        return false;
      }
      if (name === 'URL') {
        // A bare web address (GFM autolink); URLs inside [text](url) are handled with the link.
        out.push(mark('cm-link-text').range(from, to));
        return;
      }
      if (name === 'ListMark') {
        out.push(mark('cm-list-mark').range(from, to));
        return;
      }
    },
  });
  return Decoration.set(out, true);
}

export const livePreview = StateField.define<DecorationSet>({
  create: (state) => buildDecorations(state),
  // Also rebuild when the background parser delivers more of a large document.
  update: (deco, tr) =>
    tr.docChanged || tr.selection || syntaxTree(tr.startState) !== syntaxTree(tr.state) ? buildDecorations(tr.state) : deco,
  provide: (field) => EditorView.decorations.from(field),
});

/** URL of the link (or bare URL) at `pos`, if any. */
export function linkAt(state: EditorState, pos: number): string | null {
  let node = syntaxTree(state).resolveInner(pos, 1);
  for (let n: typeof node | null = node; n; n = n.parent) {
    if (n.name === 'URL') return state.sliceDoc(n.from, n.to);
    if (n.name === 'Link' || n.name === 'Image') {
      const url = n.getChild('URL');
      return url ? state.sliceDoc(url.from, url.to) : null;
    }
  }
  node = syntaxTree(state).resolveInner(pos, -1);
  return node.name === 'URL' ? state.sliceDoc(node.from, node.to) : null;
}
