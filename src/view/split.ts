/** Split view: source on the left, rendered preview on the right. */

/** The split needs a window at least this wide; narrower windows show the editor alone. */
export const SPLIT_MIN_WINDOW = 720;
/** Each pane keeps at least this many pixels. */
const MIN_PANE_PX = 280;
const MIN_RATIO = 0.25;
const MAX_RATIO = 0.75;
export const DEFAULT_SPLIT = 0.5;

export const canSplit = (windowWidth: number): boolean => windowWidth >= SPLIT_MIN_WINDOW;

/** Share of the document area given to the source pane, kept within 25–75 % and both panes ≥ 280 px. */
export function clampSplit(ratio: number, availableWidth: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_SPLIT;
  const lo = Math.max(MIN_RATIO, MIN_PANE_PX / availableWidth);
  const hi = Math.min(MAX_RATIO, 1 - MIN_PANE_PX / availableWidth);
  if (!(lo <= hi)) return DEFAULT_SPLIT; // too little room for any split: the window falls back anyway
  return Math.min(hi, Math.max(lo, ratio));
}
