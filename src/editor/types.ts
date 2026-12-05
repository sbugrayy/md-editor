/** Formatting actions the toolbar can run on the editor. */
export type FormatCommand =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'heading'
  | 'link'
  | 'image'
  | 'quote'
  | 'codeBlock'
  | 'bulletList'
  | 'numberedList'
  | 'table';

/** What the app needs from the editor. Implemented with CodeMirror in live.ts (lazy-loaded). */
export interface LiveEditor {
  readonly dom: HTMLElement;
  getText(): string;
  /** Replaces the whole text (e.g. a new file or a reload): history starts over, scroll is kept. */
  setText(text: string): void;
  /** Snapshot of everything one tab needs back later: text, selection, undo history, scroll, source mode. */
  saveState(): unknown;
  /** Shows a snapshot from `saveState()`; with null, a fresh editor holding `text` (history starts over). */
  restoreState(saved: unknown | null, text: string): void;
  focus(): void;
  /** Re-measure line heights after a CSS-only change (e.g. text zoom). */
  remeasure(): void;
  /** 0-based line at the top of the visible area. */
  lineAtTop(): number;
  scrollToLine(line: number, opts?: { caret?: boolean; margin?: number }): void;
  /** Content-space tops (px) of the given 0-based lines. */
  lineTops(lines: number[]): number[];
  scrollTop(): number;
  scrollToBottom(): void;
  /** Scrolled all the way down (and not a document that fits on screen). */
  atBottom(): boolean;
  viewportHeight(): number;
  select(from: number, to: number, center?: boolean): void;
  selectedText(): string;
  /** Applies a formatting action to the selection and keeps the focus in the editor. */
  runCommand(command: FormatCommand): void;
  /** Edit-menu actions; clipboard ones use the system clipboard and quietly do nothing if it is denied. */
  runEdit(action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll'): void;
  setSourceMode(on: boolean): void;
  isSourceMode(): boolean;
  onSourceModeChange(cb: (on: boolean) => void): void;
  /** Called after the user changes the text (not after setText). */
  onChange(cb: (text: string) => void): void;
  onScroll(cb: () => void): void;
}

export interface EditorContext {
  imageUrl(absPath: string): string;
  docPath(): string | null;
  openLink(href: string): void;
}
