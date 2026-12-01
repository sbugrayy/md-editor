export type Eol = '\n' | '\r\n';

export interface DocMeta {
  /** Ending for new or changed lines: the file's majority ending. */
  eol: Eol;
  bom: boolean;
  /** Only for files that mix CRLF and LF: the original lines and each line's ending. */
  original?: { lines: string[]; eols: (Eol | '')[] };
}

const BOM = '﻿';

/** Split raw file text into an LF-normalized body plus what's needed to write it back unchanged. */
export function parseDocument(raw: string): { body: string; meta: DocMeta } {
  const bom = raw.startsWith(BOM);
  const text = bom ? raw.slice(1) : raw;
  const parts = text.split(/(\r\n|\n)/);
  const lines: string[] = [];
  const eols: (Eol | '')[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    lines.push(parts[i]);
    eols.push((parts[i + 1] as Eol | undefined) ?? '');
  }
  const crlf = eols.filter((e) => e === '\r\n').length;
  const lf = eols.filter((e) => e === '\n').length;
  const first = eols.find((e) => e !== '') || '\n';
  const eol: Eol = crlf > lf ? '\r\n' : lf > crlf ? '\n' : first;
  const meta: DocMeta = { eol, bom };
  if (crlf > 0 && lf > 0) meta.original = { lines, eols };
  return { body: lines.join('\n'), meta };
}

/** Inverse of parseDocument. In mixed files, unchanged leading/trailing lines keep their own endings. */
export function serializeDocument(body: string, meta: DocMeta): string {
  const prefix = meta.bom ? BOM : '';
  if (!meta.original) {
    return prefix + (meta.eol === '\r\n' ? body.replace(/\n/g, '\r\n') : body);
  }
  const { lines: old, eols } = meta.original;
  const lines = body.split('\n');
  let head = 0;
  while (head < lines.length && head < old.length && lines[head] === old[head]) head++;
  let tail = 0;
  const room = Math.min(lines.length, old.length) - head;
  while (tail < room && lines[lines.length - 1 - tail] === old[old.length - 1 - tail]) tail++;

  const shift = old.length - lines.length;
  const endingOf = (i: number): Eol => {
    const j = i < head ? i : i >= lines.length - tail ? i + shift : -1;
    return j >= 0 && eols[j] ? (eols[j] as Eol) : meta.eol;
  };
  let out = prefix;
  lines.forEach((line, i) => {
    out += line;
    if (i < lines.length - 1) out += endingOf(i);
  });
  return out;
}
