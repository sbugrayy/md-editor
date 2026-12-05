import { describe, expect, it } from 'vitest';
import { Tabs } from '../../src/document/tabs';

const t = (id: number, path: string | null = `/d/${id}.md`) => ({ id, path });

function three() {
  const tabs = new Tabs<{ id: number; path: string | null }>();
  tabs.add(t(1));
  tabs.add(t(2));
  tabs.add(t(3));
  return tabs;
}

describe('Tabs', () => {
  it('starts empty with no active tab', () => {
    const tabs = new Tabs();
    expect(tabs.list).toEqual([]);
    expect(tabs.active()).toBeNull();
  });

  it('add appends and activates', () => {
    const tabs = three();
    expect(tabs.list.map((x) => x.id)).toEqual([1, 2, 3]);
    expect(tabs.active()?.id).toBe(3);
  });

  it('findByPath finds an open file', () => {
    const tabs = three();
    expect(tabs.findByPath('/d/2.md')?.id).toBe(2);
    expect(tabs.findByPath('/nope.md')).toBeUndefined();
  });

  it('activate ignores unknown ids', () => {
    const tabs = three();
    tabs.activate(1);
    tabs.activate(99);
    expect(tabs.active()?.id).toBe(1);
  });

  it('closing the active tab activates the right neighbour, else the left', () => {
    const tabs = three();
    tabs.activate(2);
    tabs.close(2);
    expect(tabs.active()?.id).toBe(3);
    tabs.close(3);
    expect(tabs.active()?.id).toBe(1);
    tabs.close(1);
    expect(tabs.active()).toBeNull();
    expect(tabs.list).toEqual([]);
  });

  it('closing a background tab keeps the active one', () => {
    const tabs = three();
    tabs.activate(1);
    expect(tabs.close(3)?.id).toBe(3);
    expect(tabs.active()?.id).toBe(1);
  });

  it('close returns undefined for an unknown id', () => {
    expect(three().close(42)).toBeUndefined();
  });

  it('next wraps around in both directions', () => {
    const tabs = three();
    tabs.activate(3);
    tabs.next(1);
    expect(tabs.active()?.id).toBe(1);
    tabs.next(-1);
    expect(tabs.active()?.id).toBe(3);
  });

  it('byIndex is 1-based and ignores out-of-range numbers', () => {
    const tabs = three();
    tabs.byIndex(2);
    expect(tabs.active()?.id).toBe(2);
    tabs.byIndex(9);
    tabs.byIndex(0);
    expect(tabs.active()?.id).toBe(2);
  });

  it('untitled tabs (null path) never match a path', () => {
    const tabs = new Tabs<{ id: number; path: string | null }>();
    tabs.add(t(1, null));
    expect(tabs.findByPath('')).toBeUndefined();
  });
});
