/** Notices when another program changes the open file, by polling its (modified time, size). */

export interface Stamp {
  modified: number;
  size: number;
}

const same = (a: Stamp | null, b: Stamp | null) =>
  a !== null && b !== null && a.modified === b.modified && a.size === b.size;

export class FileWatcher {
  private path: string | null = null;
  private seen: Stamp | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private checking = false;
  /** Bumped by watch()/acknowledge(); a check that started earlier is ignored. */
  private generation = 0;

  constructor(
    private readonly getStamp: (path: string) => Promise<Stamp | null>,
    private readonly onChange: (stamp: Stamp) => void,
  ) {}

  watch(path: string | null, stamp: Stamp | null): void {
    this.path = path;
    this.seen = stamp;
    this.generation++;
  }

  /** Marks a stamp as already known (e.g. right after our own save). */
  acknowledge(stamp: Stamp | null): void {
    if (stamp) this.seen = stamp;
    this.generation++;
  }

  async check(): Promise<void> {
    const path = this.path;
    if (!path || this.checking) return;
    this.checking = true;
    const generation = this.generation;
    try {
      const stamp = await this.getStamp(path).catch(() => null);
      if (generation !== this.generation || stamp === null || same(stamp, this.seen)) return;
      this.seen = stamp;
      this.onChange(stamp);
    } finally {
      this.checking = false;
    }
  }

  start(intervalMs = 2000): void {
    this.stop();
    this.timer = setInterval(() => void this.check(), intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
