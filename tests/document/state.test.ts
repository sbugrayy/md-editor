import { describe, expect, it, vi } from 'vitest';
import { DocState } from '../../src/document/state';

describe('DocState', () => {
  it('starts clean', () => {
    const s = new DocState('/x.md', 'a\n');
    expect(s.dirty).toBe(false);
    expect(s.body).toBe('a\n');
  });

  it('setBody makes it dirty, setting original back makes it clean', () => {
    const s = new DocState('/x.md', 'a\n');
    s.setBody('b\n');
    expect(s.dirty).toBe(true);
    s.setBody('a\n');
    expect(s.dirty).toBe(false);
  });

  it('save writes serialized contents and becomes clean', async () => {
    const s = new DocState('/x.md', 'a\r\n');
    s.setBody('a\nb');
    const write = vi.fn().mockResolvedValue(undefined);
    await s.save(write);
    expect(write).toHaveBeenCalledWith('/x.md', 'a\r\nb');
    expect(s.dirty).toBe(false);
  });

  it('stays dirty when save fails', async () => {
    const s = new DocState('/x.md', 'a\n');
    s.setBody('edited');
    const write = vi.fn().mockRejectedValue(new Error('read-only'));
    await expect(s.save(write)).rejects.toThrow('read-only');
    expect(s.dirty).toBe(true);
    expect(s.body).toBe('edited');
  });

  it('fileName returns basename for both / and \\ separators', () => {
    expect(new DocState('/home/a/notes.md', '').fileName).toBe('notes.md');
    expect(new DocState('C:\\Users\\Ayşe\\notlar.md', '').fileName).toBe('notlar.md');
    expect(new DocState(null, '').fileName).toBeNull();
  });

  it('load replaces the document and is clean', () => {
    const s = new DocState(null, '');
    s.setBody('x');
    s.load('/y.md', '\uFEFFhello\r\n');
    expect(s.path).toBe('/y.md');
    expect(s.body).toBe('hello\n');
    expect(s.meta).toEqual({ eol: '\r\n', bom: true });
    expect(s.dirty).toBe(false);
  });
});

describe('review fixes: state', () => {
  it('a second save keeps endings of lines untouched by either edit', async () => {
    const s = new DocState('/m.md', 'a\r\nb\nc\r\nd\ne\r\n');
    const write = vi.fn().mockResolvedValue(undefined);
    s.setBody('A\nb\nc\nd\ne\n');
    await s.save(write);
    expect(write).toHaveBeenLastCalledWith('/m.md', 'A\r\nb\nc\r\nd\ne\r\n');
    s.setBody('A\nb\nc\nd\nE\n');
    await s.save(write);
    expect(write).toHaveBeenLastCalledWith('/m.md', 'A\r\nb\nc\r\nd\nE\r\n');
  });
});
