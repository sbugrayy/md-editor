import { strings } from '../strings';
import type { ThemePref } from '../theme';

export interface MenuItem {
  /** Command id passed to the runner; submenu parents have none. */
  id?: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  /** Shows a check mark (a toggle that is on, or the chosen theme). */
  checked?: boolean;
  separator?: boolean;
  submenu?: MenuItem[];
}

export interface Menu {
  id: 'file' | 'edit' | 'view' | 'help';
  label: string;
  items: MenuItem[];
}

export interface MenuContext {
  isMac: boolean;
  hasDoc: boolean;
  /** The text editor is showing (edit or split). */
  editing: boolean;
  split: boolean;
  canSplit: boolean;
  source: boolean;
  outlineAvailable: boolean;
  outlineOpen: boolean;
  theme: ThemePref;
  recent: string[];
}

export const MAX_RECENT_IN_MENU = 8;

const SEP: MenuItem = { label: '', separator: true };

const fileName = (p: string) => p.split(/[\\/]/).pop() || p;

/** "Ctrl+S" on Windows and Linux, "⌘S" on macOS. */
export function shortcutText(isMac: boolean, keys: string, shift = false): string {
  if (isMac) return `${shift ? '⇧' : ''}⌘${keys}`;
  return `Ctrl+${shift ? 'Shift+' : ''}${keys}`;
}

/** The menu bar as data: labels, shortcuts and which items are available right now. */
export function buildMenus(c: MenuContext): Menu[] {
  const k = (keys: string, shift = false) => shortcutText(c.isMac, keys, shift);
  const doc = !c.hasDoc;
  const noEdit = !(c.hasDoc && c.editing);
  const recent = c.recent.slice(0, MAX_RECENT_IN_MENU);
  return [
    {
      id: 'file',
      label: strings.menuFile,
      items: [
        { id: 'new', label: strings.newDocument, shortcut: k('N') },
        { id: 'open', label: strings.openFile, shortcut: k('O') },
        {
          label: strings.recentFiles,
          disabled: recent.length === 0,
          submenu: recent.map((p) => ({ id: `recent:${p}`, label: fileName(p) })),
        },
        SEP,
        { id: 'save', label: strings.save, shortcut: k('S'), disabled: doc },
        SEP,
        { id: 'closeTab', label: strings.closeTab, shortcut: k('W'), disabled: doc },
        { id: 'newWindow', label: strings.newWindow },
        { id: 'closeWindow', label: strings.closeWindow, shortcut: k('W', true) },
      ],
    },
    {
      id: 'edit',
      label: strings.menuEdit,
      items: [
        { id: 'undo', label: strings.undo, shortcut: k('Z'), disabled: noEdit },
        { id: 'redo', label: strings.redo, shortcut: c.isMac ? k('Z', true) : k('Y'), disabled: noEdit },
        SEP,
        { id: 'cut', label: strings.cut, shortcut: k('X'), disabled: noEdit },
        { id: 'copy', label: strings.copy, shortcut: k('C'), disabled: doc },
        { id: 'paste', label: strings.paste, shortcut: k('V'), disabled: noEdit },
        { id: 'selectAll', label: strings.selectAll, shortcut: k('A'), disabled: doc },
        SEP,
        { id: 'find', label: strings.findMenu, shortcut: k('F'), disabled: doc },
      ],
    },
    {
      id: 'view',
      label: strings.menuView,
      items: [
        { id: 'toggleMode', label: c.editing ? strings.preview : strings.edit, shortcut: k('E'), disabled: doc },
        { id: 'split', label: strings.splitView, shortcut: k('\\'), checked: c.split, disabled: doc || !c.canSplit },
        { id: 'source', label: strings.sourceView, shortcut: k('/'), checked: c.source, disabled: doc || !c.editing || c.split },
        { id: 'outline', label: strings.outline, shortcut: k('L', true), checked: c.outlineOpen, disabled: !c.outlineAvailable },
        SEP,
        { id: 'zoomIn', label: strings.zoomInMenu, shortcut: k('+') },
        { id: 'zoomOut', label: strings.zoomOutMenu, shortcut: k('-') },
        { id: 'zoomReset', label: strings.zoomReset, shortcut: k('0') },
        SEP,
        {
          label: strings.theme,
          submenu: [
            { id: 'theme:system', label: strings.themeSystem, checked: c.theme === 'system' },
            { id: 'theme:dark', label: strings.themeDark, checked: c.theme === 'dark' },
            { id: 'theme:light', label: strings.themeLight, checked: c.theme === 'light' },
          ],
        },
      ],
    },
    {
      id: 'help',
      label: strings.menuHelp,
      items: [
        { id: 'about', label: strings.aboutMdot },
        { id: 'issues', label: strings.reportIssue },
        { id: 'project', label: strings.projectPage },
        SEP,
        { id: 'update', label: strings.checkUpdates },
      ],
    },
  ];
}
