export type Eol = '\n' | '\r\n';

export interface DocMeta {
  eol: Eol;
  bom: boolean;
}

const BOM = '﻿';

/** Split raw file text into an LF-normalized body plus what's needed to write it back unchanged. */
export function parseDocument(raw: string): { body: string; meta: DocMeta } {
  const bom = raw.startsWith(BOM);
  const text = bom ? raw.slice(1) : raw;
  const firstLf = text.indexOf('\n');
  const eol: Eol = firstLf > 0 && text[firstLf - 1] === '\r' ? '\r\n' : '\n';
  return { body: text.replace(/\r\n/g, '\n'), meta: { eol, bom } };
}

/** Inverse of parseDocument. */
export function serializeDocument(body: string, meta: DocMeta): string {
  const text = meta.eol === '\r\n' ? body.replace(/\n/g, '\r\n') : body;
  return meta.bom ? BOM + text : text;
}
