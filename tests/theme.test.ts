import { describe, expect, it } from 'vitest';
import { applyTheme, currentTheme, isThemePref, resolveTheme } from '../src/theme';
import { DEFAULT_PREFS, loadPrefs } from '../src/prefs';
import { countStats } from '../src/view/stats';

describe('theme', () => {
  it('"system" follows the OS, explicit choices win', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('applies the resolved theme to the root element', () => {
    const root = document.createElement('div');
    expect(applyTheme('light', root)).toBe('light');
    expect(root.dataset.theme).toBe('light');
    expect(currentTheme(root)).toBe('light');
    applyTheme('dark', root);
    expect(currentTheme(root)).toBe('dark');
  });

  it('recognises only valid preferences', () => {
    expect(isThemePref('dark')).toBe(true);
    expect(isThemePref('blue')).toBe(false);
    expect(isThemePref(3)).toBe(false);
  });

  it('prefs keep a valid theme and fall back to system otherwise', () => {
    const store = (v: unknown) => ({ getItem: () => JSON.stringify({ theme: v }) });
    expect(loadPrefs(store('light')).theme).toBe('light');
    expect(loadPrefs(store('neon')).theme).toBe(DEFAULT_PREFS.theme);
    expect(DEFAULT_PREFS.theme).toBe('system');
  });
});

describe('countStats', () => {
  it('counts words, characters and lines', () => {
    expect(countStats('Hello world\nsecond line')).toEqual({ words: 4, characters: 23, lines: 2 });
  });
  it('does not count Markdown marks as words', () => {
    expect(countStats('# Title\n\n---\n\n- item').words).toBe(2);
  });
  it('handles Turkish letters, apostrophes and hyphens', () => {
    expect(countStats('İstanbul’un güzel-çok ışığı').words).toBe(3);
  });
  it('counts emoji as one character and an empty text as one line', () => {
    expect(countStats('a😀')).toEqual({ words: 1, characters: 2, lines: 1 });
    expect(countStats('')).toEqual({ words: 0, characters: 0, lines: 1 });
  });
});
