import { describe, expect, it, vi } from 'vitest';
import { FileWatcher, type Stamp } from '../../src/document/watch';

function setup(initial: Stamp | null) {
  let current: Stamp | null = initial;
  const onChange = vi.fn();
  const w = new FileWatcher(async () => current, onChange);
  return { w, onChange, set: (s: Stamp | null) => (current = s) };
}

describe('FileWatcher', () => {
  it('fires once for a new stamp', async () => {
    const { w, onChange, set } = setup({ modified: 1, size: 10 });
    w.watch('/a.md', { modified: 1, size: 10 });
    await w.check();
    expect(onChange).not.toHaveBeenCalled();
    set({ modified: 2, size: 10 });
    await w.check();
    await w.check();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ modified: 2, size: 10 });
  });

  it('acknowledged stamp does not fire', async () => {
    const { w, onChange, set } = setup({ modified: 1, size: 10 });
    w.watch('/a.md', { modified: 1, size: 10 });
    set({ modified: 5, size: 12 });
    w.acknowledge({ modified: 5, size: 12 });
    await w.check();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('missing file does not fire', async () => {
    const { w, onChange, set } = setup({ modified: 1, size: 10 });
    w.watch('/a.md', { modified: 1, size: 10 });
    set(null);
    await w.check();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('watching a new path resets state and nothing fires without a path', async () => {
    const { w, onChange, set } = setup({ modified: 1, size: 10 });
    await w.check();
    expect(onChange).not.toHaveBeenCalled();
    w.watch('/a.md', { modified: 1, size: 10 });
    set({ modified: 9, size: 9 });
    w.watch('/b.md', { modified: 9, size: 9 });
    await w.check();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('start polls on an interval and stop ends it', async () => {
    vi.useFakeTimers();
    const { w, onChange, set } = setup({ modified: 1, size: 1 });
    w.watch('/a.md', { modified: 1, size: 1 });
    w.start(2000);
    set({ modified: 2, size: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
    w.stop();
    set({ modified: 3, size: 1 });
    await vi.advanceTimersByTimeAsync(4000);
    expect(onChange).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
