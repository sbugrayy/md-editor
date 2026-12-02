/** "A newer version is available" — checking GitHub's latest published release. */

export const LATEST_RELEASE_URL = 'https://api.github.com/repos/sbugrayy/md-editor/releases/latest';
export const RELEASE_PAGE_PREFIX = 'https://github.com/sbugrayy/md-editor/releases/';
const DAY_MS = 86_400_000;

export interface UpdateInfo {
  version: string;
  url: string;
}

export interface UpdateState {
  lastCheck: number;
  latest: UpdateInfo | null;
  snoozed: { version: string; until: number } | null;
}

export const DEFAULT_UPDATE_STATE: UpdateState = { lastCheck: 0, latest: null, snoozed: null };

/** Compares dotted versions; a leading "v" is ignored and "1.2.0-beta" sorts before "1.2.0". */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const [core, pre] = v.replace(/^v/i, '').split('-', 2);
    return { nums: core.split('.').map((n) => parseInt(n, 10) || 0), pre: pre ?? null };
  };
  const x = split(a);
  const y = split(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d !== 0) return d;
  }
  if (x.pre === y.pre) return 0;
  if (x.pre === null) return 1;
  if (y.pre === null) return -1;
  return x.pre < y.pre ? -1 : 1;
}

/** The release GitHub reports as latest, if it is a published, non-pre-release md-editor release. */
export function parseLatestRelease(json: unknown): UpdateInfo | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as Record<string, unknown>;
  if (typeof r.tag_name !== 'string' || !r.tag_name.trim()) return null;
  if (r.draft !== false || r.prerelease !== false) return null;
  if (typeof r.html_url !== 'string' || !r.html_url.startsWith(RELEASE_PAGE_PREFIX)) return null;
  return { version: r.tag_name.trim().replace(/^v/i, ''), url: r.html_url };
}

export function needsCheck(state: UpdateState, now: number): boolean {
  // A check time in the future means the clock was wrong when it was saved: check now.
  return now < state.lastCheck || now - state.lastCheck >= DAY_MS;
}

/** The update to announce, unless it isn't newer or the user said "Later" for it recently. */
export function updateToShow(current: string, state: UpdateState, now: number): UpdateInfo | null {
  const latest = state.latest;
  if (!latest || compareVersions(latest.version, current) <= 0) return null;
  const s = state.snoozed;
  if (s && s.version === latest.version && now < s.until) return null;
  return latest;
}

export const SNOOZE_MS = DAY_MS;
