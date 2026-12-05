import type { Stamp } from '../document/watch';

/** Everything the UI needs from the host. Implemented over Tauri, and by a dev-only browser mock. */
export interface Platform {
  isMac: boolean;
  /** Path this window was opened for, if any (consumes it). */
  initialPath(): Promise<string | null>;
  readDocument(path: string): Promise<string>;
  saveDocument(path: string, contents: string): Promise<void>;
  pickFile(): Promise<string | null>;
  /** A new window; with a path it shows that file, with null the welcome screen. */
  openWindow(path: string | null): Promise<void>;
  documentLoaded(): Promise<void>;
  openUrl(url: string): Promise<void>;
  setTitle(title: string): Promise<void>;
  closeWindow(): Promise<void>;
  imageUrl(absPath: string): string;
  confirmUnsaved(name: string): Promise<'save' | 'discard' | 'cancel'>;
  showError(message: string): Promise<void>;
  onLoadFile(cb: (path: string) => void): Promise<void>;
  onFileDrop(cb: (paths: string[]) => void): Promise<void>;
  /** Called with true while files are dragged over the window, false when they leave or are dropped. */
  onFileDrag(cb: (over: boolean) => void): Promise<void>;
  /** Asks where to create a new document; the (empty) file exists afterwards. null if cancelled. */
  createDocument(suggestedName: string): Promise<string | null>;
  /** (modified time, size) of a file, or null if it is missing. */
  documentStamp(path: string): Promise<Stamp | null>;
  confirmReload(name: string): Promise<'reload' | 'keep'>;
  onFocus(cb: () => void): Promise<void>;
  appVersion(): Promise<string>;
  /** GitHub's "latest release" JSON; rejects on any network or HTTP error. */
  fetchLatestRelease(): Promise<unknown>;
  /** cb resolves false to keep the window open. */
  onCloseRequested(cb: () => Promise<boolean>): Promise<void>;
}
