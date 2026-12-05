export type Shortcut =
  | 'save'
  | 'toggle'
  | 'open'
  | 'new'
  | 'close'
  | 'closeWindow'
  | 'nextTab'
  | 'prevTab'
  | 'tab1' | 'tab2' | 'tab3' | 'tab4' | 'tab5' | 'tab6' | 'tab7' | 'tab8' | 'tab9'
  | 'split'
  | 'find'
  | 'outline'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset';

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const KEYS: Record<string, Shortcut> = {
  s: 'save',
  e: 'toggle',
  o: 'open',
  n: 'new',
  w: 'close',
  f: 'find',
  '=': 'zoomIn',
  '+': 'zoomIn',
  '-': 'zoomOut',
  '0': 'zoomReset',
  '\\': 'split',
  '1': 'tab1', '2': 'tab2', '3': 'tab3', '4': 'tab4', '5': 'tab5', '6': 'tab6', '7': 'tab7', '8': 'tab8', '9': 'tab9',
};

/** Shift is part of typing '+' on many keyboards, so zoom-in accepts it. */
const SHIFT_OK = new Set(['=', '+']);
/** Shortcuts that need Shift (Ctrl/Cmd+Shift+key). */
const WITH_SHIFT: Record<string, Shortcut> = { l: 'outline', w: 'closeWindow' };

/** Keys that would reload the web view (and silently drop unsaved edits). */
export function isReloadKey(e: KeyLike): boolean {
  return e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
}

/** Cmd+key on macOS, Ctrl+key elsewhere; no Alt, and no Shift except for zoom-in. */
export function matchShortcut(e: KeyLike, isMac: boolean): Shortcut | null {
  // Ctrl+Tab cycles tabs on every platform (Cmd+Tab belongs to macOS).
  if (e.key === 'Tab' && e.ctrlKey && !e.metaKey && !e.altKey) return e.shiftKey ? 'prevTab' : 'nextTab';
  const primary = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  const key = e.key.toLowerCase();
  if (!primary || e.altKey) return null;
  if (e.shiftKey && WITH_SHIFT[key]) return WITH_SHIFT[key];
  if (e.shiftKey && !SHIFT_OK.has(key)) return null;
  return KEYS[key] ?? null;
}
