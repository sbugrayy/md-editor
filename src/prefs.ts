import { isThemePref, type ThemePref } from './theme';
import { DEFAULT_UPDATE_STATE, RELEASE_PAGE_PREFIX, type UpdateState } from './update';

/** Per-user preferences shared by all windows (stored in the web view's localStorage). */

export interface Prefs {
  outlineOpen: boolean;
  zoom: number;
  recent: string[];
  update: UpdateState;
  outlineWidth: number;
  theme: ThemePref;
  /** Share of the document area taken by the source pane in the split view. */
  splitRatio: number;
}

export const DEFAULT_PREFS: Prefs = { outlineOpen: true, zoom: 100, recent: [], update: DEFAULT_UPDATE_STATE, outlineWidth: 240, theme: 'system', splitRatio: 0.5 };
export const ZOOM_STEPS = [70, 80, 90, 100, 110, 125, 150, 175, 200];
const KEY = 'mdot.prefs';
const MAX_RECENT = 8;

/** Reads preferences; anything missing, unreadable or of the wrong type falls back to its default. */
export function loadPrefs(storage: Pick<Storage, 'getItem'> | null): Prefs {
  let raw: unknown = null;
  try {
    raw = JSON.parse(storage?.getItem(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    outlineOpen: typeof o.outlineOpen === 'boolean' ? o.outlineOpen : DEFAULT_PREFS.outlineOpen,
    zoom: typeof o.zoom === 'number' && ZOOM_STEPS.includes(o.zoom) ? o.zoom : DEFAULT_PREFS.zoom,
    recent: Array.isArray(o.recent)
      ? o.recent.filter((p): p is string => typeof p === 'string').slice(0, MAX_RECENT)
      : [],
    update: readUpdate(o.update),
    outlineWidth:
      typeof o.outlineWidth === 'number' && o.outlineWidth >= 160 && o.outlineWidth <= 4000
        ? o.outlineWidth
        : DEFAULT_PREFS.outlineWidth,
    theme: isThemePref(o.theme) ? o.theme : DEFAULT_PREFS.theme,
    splitRatio: typeof o.splitRatio === 'number' && o.splitRatio >= 0.2 && o.splitRatio <= 0.8 ? o.splitRatio : DEFAULT_PREFS.splitRatio,
  };
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readUpdate(v: unknown): UpdateState {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const latest = o.latest as Record<string, unknown> | null | undefined;
  const snoozed = o.snoozed as Record<string, unknown> | null | undefined;
  return {
    lastCheck: isNum(o.lastCheck) ? o.lastCheck : 0,
    latest:
      latest && isStr(latest.version) && isStr(latest.url) && latest.url.startsWith(RELEASE_PAGE_PREFIX)
        ? { version: latest.version, url: latest.url }
        : null,
    snoozed: snoozed && isStr(snoozed.version) && isNum(snoozed.until) ? { version: snoozed.version, until: snoozed.until } : null,
  };
}

export function savePrefs(storage: Pick<Storage, 'setItem'> | null, prefs: Prefs): void {
  try {
    storage?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable or full: preferences just aren't remembered */
  }
}

/** Next zoom level: +1 bigger, -1 smaller, 0 back to 100. */
export function stepZoom(current: number, dir: 1 | -1 | 0): number {
  if (dir === 0) return 100;
  const i = ZOOM_STEPS.indexOf(current);
  const from = i === -1 ? ZOOM_STEPS.indexOf(100) : i;
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, from + dir))];
}

export function addRecent(list: string[], path: string): string[] {
  return [path, ...list.filter((p) => p !== path)].slice(0, MAX_RECENT);
}

export function removeRecent(list: string[], path: string): string[] {
  return list.filter((p) => p !== path);
}
