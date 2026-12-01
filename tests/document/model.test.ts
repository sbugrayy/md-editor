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

describe('mixed line endings', () => {
  it('mixed file round-trips unchanged', () => {
    const raw = 'a\r\nb\nc\r\n';
    const { body, meta } = parseDocument(raw);
    expect(body).toBe('a\nb\nc\n');
    expect(serializeDocument(body, meta)).toBe(raw);
  });

  it("editing one line keeps other lines' endings", () => {
    const { body, meta } = parseDocument('a\r\nb\nc\r\n');
    expect(serializeDocument(body.replace('a', 'A'), meta)).toBe('A\r\nb\nc\r\n');
  });

  it('changed and inserted lines take the majority ending', () => {
    const { meta } = parseDocument('a\r\nb\nc\r\n');
    expect(serializeDocument('a\nx\nb\nc\n', meta)).toBe('a\r\nx\r\nb\nc\r\n');
    expect(serializeDocument('a\nB\nc\n', meta)).toBe('a\r\nB\r\nc\r\n');
  });

  it('keeps a missing final newline', () => {
    const { body, meta } = parseDocument('a\r\nb\nc');
    expect(serializeDocument(body, meta)).toBe('a\r\nb\nc');
    expect(serializeDocument(body + '\nd', meta)).toBe('a\r\nb\nc\r\nd');
  });

  it('meta.original absent for uniform files', () => {
    expect(parseDocument('a\r\nb\r\n').meta.original).toBeUndefined();
    expect(parseDocument('a\nb\n').meta.original).toBeUndefined();
  });
});
