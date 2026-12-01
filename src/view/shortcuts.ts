export type Shortcut =
  | 'save'
  | 'toggle'
  | 'open'
  | 'close'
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
  w: 'close',
  f: 'find',
  b: 'outline',
  '=': 'zoomIn',
  '+': 'zoomIn',
  '-': 'zoomOut',
  '0': 'zoomReset',
};

/** Shift is part of typing '+' on many keyboards, so zoom-in accepts it. */
const SHIFT_OK = new Set(['=', '+']);

/** Keys that would reload the web view (and silently drop unsaved edits). */
export function isReloadKey(e: KeyLike): boolean {
  return e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
}

/** Cmd+key on macOS, Ctrl+key elsewhere; no Alt, and no Shift except for zoom-in. */
export function matchShortcut(e: KeyLike, isMac: boolean): Shortcut | null {
  const primary = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  const key = e.key.toLowerCase();
  if (!primary || e.altKey || (e.shiftKey && !SHIFT_OK.has(key))) return null;
  return KEYS[key] ?? null;
}
