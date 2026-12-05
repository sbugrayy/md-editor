import { beforeEach, describe, expect, it } from 'vitest';
import { applyLocale } from '../../src/strings';
import { buildMenus, type Menu, type MenuContext, MAX_RECENT_IN_MENU, shortcutText } from '../../src/view/menu';

const base: MenuContext = {
  isMac: false,
  hasDoc: true,
  editing: false,
  split: false,
  canSplit: true,
  source: false,
  outlineAvailable: true,
  outlineOpen: false,
  theme: 'system',
  recent: [],
};

beforeEach(() => applyLocale('en-US', false));

const find = (menus: Menu[], id: string) => {
  const walk = (items: Menu['items']): Menu['items'][number] | undefined => {
    for (const i of items) {
      if (i.id === id) return i;
      const hit = i.submenu && walk(i.submenu);
      if (hit) return hit;
    }
    return undefined;
  };
  return menus.map((m) => walk(m.items)).find(Boolean);
};

describe('shortcutText', () => {
  it('uses Ctrl on Windows/Linux and the Command symbol on mac', () => {
    expect(shortcutText(false, 'S')).toBe('Ctrl+S');
    expect(shortcutText(false, 'W', true)).toBe('Ctrl+Shift+W');
    expect(shortcutText(true, 'S')).toBe('⌘S');
    expect(shortcutText(true, 'L', true)).toBe('⇧⌘L');
  });
});

describe('buildMenus', () => {
  it('has File, Edit, View and Help in that order', () => {
    expect(buildMenus(base).map((m) => m.id)).toEqual(['file', 'edit', 'view', 'help']);
  });

  it('without a document, document commands are disabled and New/Open are not', () => {
    const m = buildMenus({ ...base, hasDoc: false });
    for (const id of ['save', 'closeTab', 'find', 'toggleMode', 'copy']) expect(find(m, id)?.disabled).toBe(true);
    for (const id of ['new', 'open', 'closeWindow', 'newWindow']) expect(find(m, id)?.disabled).toBeFalsy();
  });

  it('text-editing commands need the editor', () => {
    const reading = buildMenus(base);
    for (const id of ['undo', 'redo', 'cut', 'paste']) expect(find(reading, id)?.disabled).toBe(true);
    expect(find(reading, 'copy')?.disabled).toBeFalsy();
    const editing = buildMenus({ ...base, editing: true });
    for (const id of ['undo', 'redo', 'cut', 'paste']) expect(find(editing, id)?.disabled).toBeFalsy();
  });

  it('shows the shortcut for each platform', () => {
    expect(find(buildMenus(base), 'save')?.shortcut).toBe('Ctrl+S');
    expect(find(buildMenus({ ...base, isMac: true }), 'save')?.shortcut).toBe('⌘S');
    expect(find(buildMenus(base), 'redo')?.shortcut).toBe('Ctrl+Y');
    expect(find(buildMenus({ ...base, isMac: true }), 'redo')?.shortcut).toBe('⇧⌘Z');
  });

  it('the recent submenu lists at most 8 files by name and is disabled when empty', () => {
    const empty = buildMenus(base)[0].items.find((i) => i.submenu)!;
    expect(empty.disabled).toBe(true);
    const many = Array.from({ length: 12 }, (_, i) => `/docs/note${i}.md`);
    const sub = buildMenus({ ...base, recent: many })[0].items.find((i) => i.submenu)!;
    expect(sub.submenu).toHaveLength(MAX_RECENT_IN_MENU);
    expect(sub.submenu![0]).toMatchObject({ id: 'recent:/docs/note0.md', label: 'note0.md' });
  });

  it('the mode item names the other mode', () => {
    expect(find(buildMenus(base), 'toggleMode')?.label).toBe('Edit');
    expect(find(buildMenus({ ...base, editing: true }), 'toggleMode')?.label).toBe('Preview');
  });

  it('split is checked when on and disabled when the window is too narrow', () => {
    expect(find(buildMenus({ ...base, split: true, editing: true }), 'split')?.checked).toBe(true);
    expect(find(buildMenus({ ...base, canSplit: false }), 'split')?.disabled).toBe(true);
  });

  it('source view is only available while editing without the split', () => {
    expect(find(buildMenus(base), 'source')?.disabled).toBe(true);
    expect(find(buildMenus({ ...base, editing: true }), 'source')?.disabled).toBeFalsy();
    expect(find(buildMenus({ ...base, editing: true, split: true }), 'source')?.disabled).toBe(true);
  });

  it('marks the chosen theme', () => {
    const m = buildMenus({ ...base, theme: 'dark' });
    expect(find(m, 'theme:dark')?.checked).toBe(true);
    expect(find(m, 'theme:light')?.checked).toBe(false);
  });

  it('is translated', () => {
    applyLocale('tr-TR', false);
    expect(buildMenus(base).map((m) => m.label)).toEqual(['Dosya', 'Düzen', 'Görünüm', 'Yardım']);
  });
});
