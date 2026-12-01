import { describe, expect, it } from 'vitest';
import { matchShortcut } from '../../src/view/shortcuts';

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({
  key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods,
});

describe('matchShortcut', () => {
  it('Ctrl+S on Windows is save', () => expect(matchShortcut(key('s', { ctrlKey: true }), false)).toBe('save'));
  it('Cmd+S on mac is save', () => expect(matchShortcut(key('s', { metaKey: true }), true)).toBe('save'));
  it('Ctrl+S on mac is null', () => expect(matchShortcut(key('s', { ctrlKey: true }), true)).toBeNull());
  it('Ctrl+Shift+S is null', () => expect(matchShortcut(key('s', { ctrlKey: true, shiftKey: true }), false)).toBeNull());
  it('uppercase key works', () => expect(matchShortcut(key('E', { ctrlKey: true }), false)).toBe('toggle'));
  it('maps o and w', () => {
    expect(matchShortcut(key('o', { ctrlKey: true }), false)).toBe('open');
    expect(matchShortcut(key('w', { ctrlKey: true }), false)).toBe('close');
  });
  it('plain letters are null', () => expect(matchShortcut(key('s'), false)).toBeNull());
});
