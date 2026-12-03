/** Rendered stand-ins for Markdown the reader shouldn't have to read as source. */
import { type EditorView, WidgetType } from '@codemirror/view';
import { renderMermaidBlocks } from '../markdown/mermaid';
import { renderMarkdown } from '../markdown/render';
import { resolveImagePath } from '../view/images';
import { toggleTask } from './format';
import type { EditorContext } from './types';

/**
 * Clicking a rendered block puts the cursor in its source, so it can be edited. Links in it
 * never navigate the window: Ctrl/Cmd+click opens them like elsewhere in the editor.
 */
function editOnClick(dom: HTMLElement, view: EditorView, ctx: EditorContext | null = null): void {
  dom.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const link = (e.target as Element).closest('a');
    if (link && (e.ctrlKey || e.metaKey)) {
      ctx?.openLink(link.getAttribute('href') ?? '');
      return;
    }
    view.dispatch({ selection: { anchor: view.posAtDOM(dom) } });
    view.focus();
  });
  dom.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) e.preventDefault();
  });
}

export class ImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
    readonly ctx: EditorContext | null,
  ) {
    super();
  }
  eq(other: ImageWidget): boolean {
    return other.src === this.src && other.alt === this.alt;
  }
  toDOM(): HTMLElement {
    const img = document.createElement('img');
    img.className = 'cm-image-widget';
    img.alt = this.alt;
    const docPath = this.ctx?.docPath();
    const local = docPath ? resolveImagePath(this.src, docPath) : null;
    img.src = local && this.ctx ? this.ctx.imageUrl(local) : this.src;
    return img;
  }
}

let katexModule: Promise<typeof import('katex')> | null = null;

export class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly display: boolean,
  ) {
    super();
  }
  eq(other: MathWidget): boolean {
    return other.tex === this.tex && other.display === this.display;
  }
  toDOM(view: EditorView): HTMLElement {
    const el = document.createElement(this.display ? 'div' : 'span');
    el.className = this.display ? 'cm-math-widget cm-math-block' : 'cm-math-widget';
    el.textContent = this.tex;
    katexModule ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([k]) => k);
    void katexModule.then((k) => {
      el.innerHTML = k.default.renderToString(this.tex, { displayMode: this.display, throwOnError: false });
      view.requestMeasure();
    });
    if (this.display) editOnClick(el, view);
    return el;
  }
  get estimatedHeight(): number {
    return this.display ? 60 : -1;
  }
}

export class MermaidWidget extends WidgetType {
  constructor(readonly code: string) {
    super();
  }
  eq(other: MermaidWidget): boolean {
    return other.code === this.code;
  }
  toDOM(view: EditorView): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-mermaid-widget markdown-body';
    const pre = document.createElement('pre');
    pre.className = 'mermaid';
    pre.textContent = this.code;
    el.append(pre);
    void renderMermaidBlocks(el).then(() => view.requestMeasure());
    editOnClick(el, view);
    return el;
  }
  get estimatedHeight(): number {
    return 200;
  }
}

export class TableWidget extends WidgetType {
  constructor(
    readonly source: string,
    readonly ctx: EditorContext | null = null,
  ) {
    super();
  }
  eq(other: TableWidget): boolean {
    return other.source === this.source;
  }
  toDOM(view: EditorView): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-table-widget markdown-body';
    void renderMarkdown(this.source).then((html) => {
      el.innerHTML = html;
      view.requestMeasure();
    });
    editOnClick(el, view, this.ctx);
    return el;
  }
}

export class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked;
  }
  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-task-box';
    box.checked = this.checked;
    box.tabIndex = -1; // toggled with the mouse; from the keyboard, edit the [ ] text
    box.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch(toggleTask(view.state, view.posAtDOM(box)));
    });
    return box;
  }
  ignoreEvent(): boolean {
    return false;
  }
}
