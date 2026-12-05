import { describe, expect, it } from 'vitest';
import { canSplit, clampSplit, DEFAULT_SPLIT } from '../../src/view/split';

describe('canSplit', () => {
  it('needs a window of at least 720 px', () => {
    expect(canSplit(719)).toBe(false);
    expect(canSplit(720)).toBe(true);
  });
});

describe('clampSplit', () => {
  it('keeps ordinary ratios', () => expect(clampSplit(0.5, 1200)).toBe(0.5));
  it('limits to 25–75 % in wide windows', () => {
    expect(clampSplit(0.05, 2000)).toBe(0.25);
    expect(clampSplit(0.95, 2000)).toBe(0.75);
  });
  it('keeps both panes at least 280 px', () => {
    expect(clampSplit(0.25, 800)).toBeCloseTo(280 / 800);
    expect(clampSplit(0.75, 800)).toBeCloseTo(1 - 280 / 800);
  });
  it('falls back to half when there is no room for two panes', () => {
    expect(clampSplit(0.3, 500)).toBe(DEFAULT_SPLIT);
  });
  it('replaces NaN with the default', () => expect(clampSplit(NaN, 1200)).toBe(DEFAULT_SPLIT));
});
