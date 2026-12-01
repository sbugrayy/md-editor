import { describe, expect, it } from 'vitest';
import { parseDocument, serializeDocument } from '../../src/document/model';

describe('document model', () => {
  it('round-trips CRLF with BOM byte-for-byte', () => {
    const raw = '\uFEFF# T\r\n\r\nline\r\n';
    const { body, meta } = parseDocument(raw);
    expect(body).toBe('# T\n\nline\n');
    expect(meta).toEqual({ eol: '\r\n', bom: true });
    expect(serializeDocument(body, meta)).toBe(raw);
  });

  it('keeps LF files LF and without BOM', () => {
    const { body, meta } = parseDocument('a\nb');
    expect(meta).toEqual({ eol: '\n', bom: false });
    expect(serializeDocument(body + 'c', meta)).toBe('a\nbc');
  });

  it('edited CRLF doc only changes the edited line', () => {
    const { body, meta } = parseDocument('a\r\nb\r\nc\r\n');
    expect(serializeDocument(body.replace('b', 'B'), meta)).toBe('a\r\nB\r\nc\r\n');
  });

  it('defaults to LF for a file without line endings', () => {
    expect(parseDocument('just text').meta).toEqual({ eol: '\n', bom: false });
  });
});
