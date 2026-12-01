import { describe, expect, it } from 'vitest';
import { addRecent, DEFAULT_PREFS, loadPrefs, removeRecent, savePrefs, stepZoom } from '../src/prefs';

function memory(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  };
}

describe('prefs', () => {
  it('defaults when storage is null, empty, or throws', () => {
    expect(loadPrefs(null)).toEqual(DEFAULT_PREFS);
    expect(loadPrefs(memory())).toEqual(DEFAULT_PREFS);
    expect(loadPrefs({ getItem: () => { throw new Error('blocked'); } })).toEqual(DEFAULT_PREFS);
  });

  it('ignores corrupt JSON and wrong types per field', () => {
    const s = memory();
    s.setItem('md-editor.prefs', '{not json');
    expect(loadPrefs(s)).toEqual(DEFAULT_PREFS);
    s.setItem('md-editor.prefs', JSON.stringify({ zoom: 'big', outlineOpen: false, recent: ['/a.md', 3] }));
    expect(loadPrefs(s)).toEqual({ zoom: 100, outlineOpen: false, recent: ['/a.md'] });
    s.setItem('md-editor.prefs', JSON.stringify({ zoom: 133 }));
    expect(loadPrefs(s).zoom).toBe(100);
  });

  it('round-trips through save/load', () => {
    const s = memory();
    const p = { outlineOpen: false, zoom: 125, recent: ['/x.md'] };
    savePrefs(s, p);
    expect(loadPrefs(s)).toEqual(p);
    expect(() => savePrefs({ setItem: () => { throw new Error('full'); } }, p)).not.toThrow();
  });

  it('stepZoom walks the steps and clamps', () => {
    expect(stepZoom(100, 1)).toBe(110);
    expect(stepZoom(110, -1)).toBe(100);
    expect(stepZoom(70, -1)).toBe(70);
    expect(stepZoom(200, 1)).toBe(200);
    expect(stepZoom(150, 0)).toBe(100);
  });

  it('addRecent dedupes, moves to front, keeps 8', () => {
    let list: string[] = [];
    for (let i = 1; i <= 9; i++) list = addRecent(list, `/f${i}.md`);
    expect(list).toHaveLength(8);
    expect(list[0]).toBe('/f9.md');
    list = addRecent(list, '/f5.md');
    expect(list[0]).toBe('/f5.md');
    expect(list.filter((p) => p === '/f5.md')).toHaveLength(1);
  });

  it('removeRecent', () => {
    expect(removeRecent(['/a.md', '/b.md'], '/a.md')).toEqual(['/b.md']);
  });
});
