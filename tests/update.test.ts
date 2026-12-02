import { describe, expect, it } from 'vitest';
import { compareVersions, needsCheck, parseLatestRelease, updateToShow, type UpdateState } from '../src/update';

const DAY = 86_400_000;
const release = (over: Record<string, unknown> = {}) => ({
  tag_name: 'v0.3.0',
  html_url: 'https://github.com/sbugrayy/md-editor/releases/tag/v0.3.0',
  draft: false,
  prerelease: false,
  ...over,
});

describe('update check', () => {
  it('compareVersions orders numerically, ignores v, puts pre-releases first', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('v0.3.0', '0.3.0')).toBe(0);
    expect(compareVersions('0.3.0-beta', '0.3.0')).toBeLessThan(0);
    expect(compareVersions('1.0', '1.0.1')).toBeLessThan(0);
    expect(compareVersions('0.2.0', '0.3.0')).toBeLessThan(0);
  });

  it('parseLatestRelease accepts a published release', () => {
    expect(parseLatestRelease(release())).toEqual({
      version: '0.3.0',
      url: 'https://github.com/sbugrayy/md-editor/releases/tag/v0.3.0',
    });
  });

  it('rejects unsafe or incomplete releases', () => {
    expect(parseLatestRelease(release({ tag_name: undefined }))).toBeNull();
    expect(parseLatestRelease(release({ draft: true }))).toBeNull();
    expect(parseLatestRelease(release({ prerelease: true }))).toBeNull();
    expect(parseLatestRelease(release({ html_url: 'https://evil.example/x' }))).toBeNull();
    expect(parseLatestRelease(release({ html_url: 'https://github.com/someone/else/releases/x' }))).toBeNull();
    expect(parseLatestRelease('nope')).toBeNull();
    expect(parseLatestRelease(null)).toBeNull();
  });

  it('needsCheck after 24 h only', () => {
    const s: UpdateState = { lastCheck: 1_000, latest: null, snoozed: null };
    expect(needsCheck(s, 1_000 + DAY - 1)).toBe(false);
    expect(needsCheck(s, 1_000 + DAY)).toBe(true);
    expect(needsCheck({ ...s, lastCheck: 0 }, 5)).toBe(false);
    expect(needsCheck({ ...s, lastCheck: 0 }, DAY)).toBe(true);
  });

  it('updateToShow', () => {
    const latest = { version: '0.3.0', url: 'https://github.com/sbugrayy/md-editor/releases/tag/v0.3.0' };
    const base: UpdateState = { lastCheck: 0, latest, snoozed: null };
    expect(updateToShow('0.2.0', base, 10)).toEqual(latest);
    expect(updateToShow('0.3.0', base, 10)).toBeNull();
    expect(updateToShow('0.4.0', base, 10)).toBeNull();
    expect(updateToShow('0.2.0', { ...base, latest: null }, 10)).toBeNull();
    expect(updateToShow('0.2.0', { ...base, snoozed: { version: '0.3.0', until: 100 } }, 50)).toBeNull();
    expect(updateToShow('0.2.0', { ...base, snoozed: { version: '0.3.0', until: 100 } }, 150)).toEqual(latest);
    expect(updateToShow('0.2.0', { ...base, snoozed: { version: '0.2.5', until: 100 } }, 50)).toEqual(latest);
  });
});

describe('review fixes: update', () => {
  it('checks again when the saved check time is in the future', () => {
    expect(needsCheck({ lastCheck: 10_000, latest: null, snoozed: null }, 5_000)).toBe(true);
  });
});
