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

describe('isReloadKey', async () => {
  const { isReloadKey } = await import('../../src/view/shortcuts');
  it('F5 and Ctrl/Cmd+R (with or without Shift) are reload keys', () => {
    expect(isReloadKey(key('F5'))).toBe(true);
    expect(isReloadKey(key('r', { ctrlKey: true }))).toBe(true);
    expect(isReloadKey(key('R', { ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(isReloadKey(key('r', { metaKey: true }))).toBe(true);
  });
  it('plain r is not', () => expect(isReloadKey(key('r'))).toBe(false));
});

describe('reading shortcuts', () => {
  it('Ctrl+F is find, Ctrl+B is outline', () => {
    expect(matchShortcut(key('f', { ctrlKey: true }), false)).toBe('find');
    expect(matchShortcut(key('B', { metaKey: true }), true)).toBe('outline');
  });
  it("Ctrl+= and Ctrl+Shift+= ('+') zoom in", () => {
    expect(matchShortcut(key('=', { ctrlKey: true }), false)).toBe('zoomIn');
    expect(matchShortcut(key('+', { ctrlKey: true, shiftKey: true }), false)).toBe('zoomIn');
  });
  it('Ctrl+- zooms out, Ctrl+0 resets', () => {
    expect(matchShortcut(key('-', { ctrlKey: true }), false)).toBe('zoomOut');
    expect(matchShortcut(key('0', { ctrlKey: true }), false)).toBe('zoomReset');
  });
  it('Ctrl+Shift+F is null', () => expect(matchShortcut(key('f', { ctrlKey: true, shiftKey: true }), false)).toBeNull());
});
