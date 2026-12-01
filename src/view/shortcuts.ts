export type Shortcut = 'save' | 'toggle' | 'open' | 'close';

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const KEYS: Record<string, Shortcut> = { s: 'save', e: 'toggle', o: 'open', w: 'close' };

/** Cmd+key on macOS, Ctrl+key elsewhere; no Shift/Alt. */
export function matchShortcut(e: KeyLike, isMac: boolean): Shortcut | null {
  const primary = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!primary || e.shiftKey || e.altKey) return null;
  return KEYS[e.key.toLowerCase()] ?? null;
}
