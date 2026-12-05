/** The open tabs of one window: order, which one is active, and lookup by file. */
export class Tabs<T extends { id: number; path: string | null }> {
  list: T[] = [];
  activeId: number | null = null;

  active(): T | null {
    return this.list.find((t) => t.id === this.activeId) ?? null;
  }

  /** Appends the tab and makes it the active one. */
  add(tab: T): void {
    this.list.push(tab);
    this.activeId = tab.id;
  }

  findByPath(path: string): T | undefined {
    return this.list.find((t) => t.path !== null && t.path === path);
  }

  activate(id: number): void {
    if (this.list.some((t) => t.id === id)) this.activeId = id;
  }

  /** Moves the selection by one tab, wrapping around. */
  next(dir: 1 | -1): void {
    const n = this.list.length;
    if (n === 0) return;
    const i = this.list.findIndex((t) => t.id === this.activeId);
    this.activeId = this.list[(i + dir + n) % n].id;
  }

  /** 1-based position, as in Ctrl+1…9; out-of-range numbers are ignored. */
  byIndex(n: number): void {
    const tab = this.list[n - 1];
    if (tab) this.activeId = tab.id;
  }

  /** Removes a tab. If it was active, the right neighbour (else the left one) becomes active. */
  close(id: number): T | undefined {
    const i = this.list.findIndex((t) => t.id === id);
    if (i < 0) return undefined;
    const [removed] = this.list.splice(i, 1);
    if (this.activeId === id) this.activeId = (this.list[i] ?? this.list[i - 1])?.id ?? null;
    return removed;
  }
}
