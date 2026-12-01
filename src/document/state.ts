import { type DocMeta, parseDocument, serializeDocument } from './model';

export type WriteFn = (path: string, contents: string) => Promise<void>;

/** The document shown in one window: its path, current text and saved text. */
export class DocState {
  private _path: string | null = null;
  private _meta: DocMeta = { eol: '\n', bom: false };
  private _body = '';
  private _saved = '';

  constructor(path: string | null, raw: string) {
    this.load(path, raw);
  }

  get path(): string | null {
    return this._path;
  }
  get body(): string {
    return this._body;
  }
  get meta(): DocMeta {
    return this._meta;
  }
  get dirty(): boolean {
    return this._body !== this._saved;
  }
  get fileName(): string | null {
    if (this._path === null) return null;
    const parts = this._path.split(/[\\/]/);
    return parts[parts.length - 1] || null;
  }

  load(path: string | null, raw: string): void {
    const { body, meta } = parseDocument(raw);
    this._path = path;
    this._meta = meta;
    this._body = body;
    this._saved = body;
  }

  setBody(body: string): void {
    this._body = body;
  }

  /** Writes the document; it becomes clean only if the write succeeds. */
  async save(write: WriteFn): Promise<void> {
    if (this._path === null) throw new Error('Document has no file path');
    const body = this._body;
    const contents = serializeDocument(body, this._meta);
    await write(this._path, contents);
    this._saved = body;
    // What is on disk now is the new "original" for keeping line endings on the next save.
    this._meta = parseDocument(contents).meta;
  }
}
