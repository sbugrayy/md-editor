import { defaultKeymap, history, historyKeymap, redo, selectAll, undo } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { tags as t } from '@lezer/highlight';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import {
  cycleHeading,
  insertCodeBlock,
  insertImage,
  insertLink,
  insertTable,
  toggleLinePrefix,
  toggleNumberedList,
  toggleWrap,
} from './format';
import './editor.css';
import { editorContext, linkAt, livePreview } from './preview';
import { FrontMatter, MathSyntax } from './syntax';
import type { EditorContext, FormatCommand, LiveEditor } from './types';

/** Colours for the source view; they come from the design tokens so both themes work. */
const sourceHighlight = HighlightStyle.define([
  { tag: [t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: 'var(--accent)', fontWeight: '600' },
  { tag: t.strong, fontWeight: '600' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: 'var(--accent)' },
  { tag: t.monospace, color: 'var(--hl-string)' },
  { tag: t.quote, color: 'var(--quote)' },
  { tag: [t.processingInstruction, t.contentSeparator], color: 'var(--hl-keyword)' },
  { tag: t.list, color: 'var(--hl-number)' },
  { tag: t.meta, color: 'var(--muted)' },
]);

interface SavedEditor {
  state: EditorState;
  source: boolean;
  scroll: number;
}

class CodeMirrorEditor implements LiveEditor {
  readonly view: EditorView;
  readonly dom: HTMLElement;
  private readonly preview = new Compartment();
  private readonly sourceView = new Compartment();
  private source = false;
  private changeListeners: ((text: string) => void)[] = [];
  private sourceListeners: ((on: boolean) => void)[] = [];
  private replacing = false;

  constructor(
    host: HTMLElement,
    private readonly ctx: EditorContext,
  ) {
    this.view = new EditorView({ state: this.createState(''), parent: host });
    this.dom = this.view.dom;
  }

  private extensions(): Extension[] {
    return [
      history(),
      drawSelection(),
      EditorView.lineWrapping,
      markdown({ base: markdownLanguage, extensions: [FrontMatter, MathSyntax] }),
      editorContext.of(this.ctx),
      EditorView.editorAttributes.of({ class: 'cm-md' }),
      this.preview.of(this.source ? [] : this.previewExtensions()),
      this.sourceView.of(this.source ? this.sourceExtensions() : []),
      highlightActiveLine(),
      keymap.of([
        { key: 'Mod-b', run: (v) => (v.dispatch(toggleWrap(v.state, '**')), true) },
        { key: 'Mod-i', run: (v) => (v.dispatch(toggleWrap(v.state, '*')), true) },
        { key: 'Mod-k', run: (v) => (v.dispatch(insertLink(v.state)), true) },
        { key: 'Mod-`', run: (v) => (v.dispatch(toggleWrap(v.state, '`')), true) },
        { key: 'Mod-/', run: () => (this.setSourceMode(!this.source), true) },
        // Mod-\ is "jump to bracket" by default; the app uses it for the split view.
        ...defaultKeymap.filter((k) => k.key !== 'Mod-\\'),
        ...historyKeymap,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged && !this.replacing) {
          const text = u.state.doc.toString();
          this.changeListeners.forEach((cb) => cb(text));
        }
      }),
    ];
  }

  /** Live preview: styled text, Markdown marks only where the cursor is, Ctrl/Cmd+click on links. */
  protected previewExtensions(): Extension[] {
    return [
      livePreview,
      EditorView.editorAttributes.of({ class: 'cm-live' }),
      EditorView.domEventHandlers({
        mousedown: (e, view) => {
          if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return false;
          const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
          const url = pos === null ? null : linkAt(view.state, pos);
          if (!url) return false;
          e.preventDefault();
          this.ctx.openLink(url);
          return true;
        },
      }),
    ];
  }

  /** The plain-source view: line numbers and syntax colours. */
  protected sourceExtensions(): Extension[] {
    return [lineNumbers(), highlightActiveLineGutter(), syntaxHighlighting(sourceHighlight)];
  }

  runCommand(command: FormatCommand): void {
    const v = this.view;
    const s = v.state;
    const spec = {
      bold: () => toggleWrap(s, '**'),
      italic: () => toggleWrap(s, '*'),
      strike: () => toggleWrap(s, '~~'),
      code: () => toggleWrap(s, '`'),
      heading: () => cycleHeading(s),
      link: () => insertLink(s),
      image: () => insertImage(s),
      quote: () => toggleLinePrefix(s, '> '),
      codeBlock: () => insertCodeBlock(s),
      bulletList: () => toggleLinePrefix(s, '- '),
      numberedList: () => toggleNumberedList(s),
      table: () => insertTable(s),
    }[command]();
    v.dispatch({ ...spec, scrollIntoView: true, userEvent: 'input' });
    v.focus();
  }

  runEdit(action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll'): void {
    const v = this.view;
    v.focus();
    if (action === 'undo') undo(v);
    else if (action === 'redo') redo(v);
    else if (action === 'selectAll') selectAll(v);
    else if (action === 'paste') {
      void navigator.clipboard
        ?.readText()
        .then((t) => v.dispatch({ ...v.state.replaceSelection(t), userEvent: 'input.paste', scrollIntoView: true }))
        .catch(() => {});
    } else {
      const { from, to } = v.state.selection.main;
      if (from === to) return;
      void navigator.clipboard
        ?.writeText(v.state.sliceDoc(from, to))
        .then(() => {
          if (action === 'cut') v.dispatch({ changes: { from, to }, userEvent: 'delete.cut', scrollIntoView: true });
        })
        .catch(() => {});
    }
  }

  private createState(text: string): EditorState {
    return EditorState.create({ doc: text, extensions: this.extensions() });
  }

  getText(): string {
    return this.view.state.doc.toString();
  }

  setText(text: string): void {
    const { anchor, head } = this.view.state.selection.main;
    const scroll = this.view.scrollDOM.scrollTop;
    this.replacing = true;
    try {
      this.view.setState(this.createState(text));
      const len = text.length;
      this.view.dispatch({ selection: { anchor: Math.min(anchor, len), head: Math.min(head, len) } });
    } finally {
      this.replacing = false;
    }
    this.view.scrollDOM.scrollTop = scroll;
    this.remeasure();
    requestAnimationFrame(() => this.remeasure()); // again once the editor is laid out
  }

  saveState(): unknown {
    const saved: SavedEditor = { state: this.view.state, source: this.source, scroll: this.view.scrollDOM.scrollTop };
    return saved;
  }

  restoreState(saved: unknown | null, text: string): void {
    const s = saved as SavedEditor | null;
    this.replacing = true;
    try {
      this.source = s?.source ?? false;
      this.view.setState(s ? s.state : this.createState(text));
    } finally {
      this.replacing = false;
    }
    const scroll = s?.scroll ?? 0;
    this.view.scrollDOM.scrollTop = scroll;
    this.sourceListeners.forEach((cb) => cb(this.source));
    this.remeasure();
    requestAnimationFrame(() => {
      this.remeasure();
      this.view.scrollDOM.scrollTop = scroll;
    });
  }

  focus(): void {
    this.view.focus();
  }

  /**
   * Re-measure every line. CodeMirror doesn't notice when CSS alone changes line heights
   * (headings in a document that fits on screen, text zoom), and clicks then land on the
   * wrong line. This is what it does itself after web fonts load (internal flag).
   */
  remeasure(): void {
    (this.view as unknown as { viewState: { mustMeasureContent: boolean | string } }).viewState.mustMeasureContent = 'refresh';
    this.view.requestMeasure();
  }

  /**
   * When only the tail of a long wrapped line (or a blank line) shows at the top and the next
   * line starts in the upper half of the view, the next line is the one the reader is looking at.
   */
  lineAtTop(): number {
    const view = this.view;
    const doc = view.state.doc;
    const top = view.scrollDOM.scrollTop - view.documentPadding.top;
    const limit = top + view.scrollDOM.clientHeight * 0.5;
    let block = view.lineBlockAtHeight(top + 1);
    let n = doc.lineAt(block.from).number;
    const next = () => (n < doc.lines ? view.lineBlockAt(doc.line(n + 1).from) : null);
    const following = next();
    // A line counts as "scrolled past" only when a real part of it is hidden, not a few pixels.
    const hidden = top - block.top;
    if (hidden > Math.min(block.height / 2, 20) && following && following.top < limit) {
      n++;
      block = following;
    }
    while (!doc.line(n).text.trim() && n < doc.lines) {
      const after = next();
      if (!after || after.top >= limit) break;
      n++;
    }
    return n - 1;
  }

  private lineStart(line: number): number {
    const doc = this.view.state.doc;
    return doc.line(Math.max(1, Math.min(doc.lines, line + 1))).from;
  }

  scrollToLine(line: number, opts: { caret?: boolean; margin?: number } = {}): void {
    const pos = this.lineStart(line);
    if (line <= 0) {
      // The very top includes the editor's top padding: just go there.
      if (opts.caret) this.view.dispatch({ selection: { anchor: 0 } });
      this.view.scrollDOM.scrollTop = 0;
      return;
    }
    const scroll = () => EditorView.scrollIntoView(pos, { y: 'start', yMargin: opts.margin ?? 0 });
    this.view.dispatch({ selection: opts.caret ? { anchor: pos } : undefined, effects: scroll() });
    // Lines above the target are only estimated until they have been on screen; once the
    // first scroll has measured them, a second pass lands exactly on the line.
    requestAnimationFrame(() => this.view.dispatch({ effects: scroll() }));
  }

  lineTops(lines: number[]): number[] {
    return lines.map((l) => this.view.lineBlockAt(this.lineStart(l)).top + this.view.documentPadding.top);
  }

  scrollTop(): number {
    return this.view.scrollDOM.scrollTop;
  }

  scrollToBottom(): void {
    const el = this.view.scrollDOM;
    el.scrollTop = el.scrollHeight;
    // Heights below were estimates until now; settle on the real bottom next frame.
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight));
  }

  atBottom(): boolean {
    const el = this.view.scrollDOM;
    return el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop <= 1;
  }

  viewportHeight(): number {
    return this.view.scrollDOM.clientHeight;
  }

  select(from: number, to: number, center = false): void {
    const len = this.view.state.doc.length;
    const a = Math.min(from, len);
    const b = Math.min(to, len);
    this.view.dispatch({
      selection: { anchor: a, head: b },
      effects: center ? EditorView.scrollIntoView(a, { y: 'center' }) : undefined,
    });
  }

  selectedText(): string {
    const { from, to } = this.view.state.selection.main;
    return this.view.state.sliceDoc(from, to);
  }

  setSourceMode(on: boolean): void {
    this.source = on;
    this.view.dispatch({
      effects: [
        this.preview.reconfigure(on ? [] : this.previewExtensions()),
        this.sourceView.reconfigure(on ? this.sourceExtensions() : []),
      ],
    });
    this.sourceListeners.forEach((cb) => cb(on));
  }

  onSourceModeChange(cb: (on: boolean) => void): void {
    this.sourceListeners.push(cb);
  }

  isSourceMode(): boolean {
    return this.source;
  }

  onChange(cb: (text: string) => void): void {
    this.changeListeners.push(cb);
  }

  onScroll(cb: () => void): void {
    this.view.scrollDOM.addEventListener('scroll', cb);
  }
}

export function createLiveEditor(host: HTMLElement, ctx: EditorContext): LiveEditor {
  return new CodeMirrorEditor(host, ctx);
}
