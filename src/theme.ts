/** Light/dark theme: the user's choice ("system" follows the OS) resolved onto <html data-theme>. */

export type ThemePref = 'system' | 'dark' | 'light';
export type Theme = 'dark' | 'light';

export const THEME_PREFS: readonly ThemePref[] = ['system', 'dark', 'light'];

export const isThemePref = (v: unknown): v is ThemePref => typeof v === 'string' && (THEME_PREFS as readonly string[]).includes(v);

export function resolveTheme(pref: ThemePref, systemIsLight: boolean): Theme {
  if (pref === 'system') return systemIsLight ? 'light' : 'dark';
  return pref;
}

const lightQuery = () => (typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: light)') : undefined);

export function currentTheme(root: HTMLElement = document.documentElement): Theme {
  return root.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Applies the preference now; returns the resolved theme. */
export function applyTheme(pref: ThemePref, root: HTMLElement = document.documentElement): Theme {
  const theme = resolveTheme(pref, lightQuery()?.matches ?? false);
  root.dataset.theme = theme;
  return theme;
}

/** Calls `onChange` whenever the OS theme changes (the caller re-applies if its preference is "system"). */
export function watchSystemTheme(onChange: () => void): void {
  lightQuery()?.addEventListener?.('change', onChange);
}
