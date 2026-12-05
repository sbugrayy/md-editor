import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLocale } from '../../src/strings';
import { buildMenus, type MenuContext } from '../../src/view/menu';
import { mountMenuBar } from '../../src/view/menubar';

const ctx: MenuContext = {
  isMac: false, hasDoc: true, editing: false, split: false, canSplit: true, source: false,
  outlineAvailable: true, outlineOpen: false, theme: 'system', recent: ['/a/one.md', '/a/two.md'],
};

let host: HTMLElement;
let run: ReturnType<typeof vi.fn<(id: string) => void>>;
let current: MenuContext;

function mount(mnemonics = 'fevh', c: Partial<MenuContext> = {}) {
  current = { ...ctx, ...c };
  host = document.createElement('div');
  document.body.append(host);
  run = vi.fn<(id: string) => void>();
  return mountMenuBar(host, { getMenus: () => buildMenus(current), run, mnemonics });
}

const titles = () => [...host.querySelectorAll<HTMLElement>('.menu-title')];
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
const items = () => [...host.querySelectorAll<HTMLElement>('.menu-popup:not(.menu-sub) > [role^=menuitem]')];

beforeEach(() => applyLocale('en-US', false));
afterEach(() => document.body.replaceChildren());

describe('mountMenuBar', () => {
  it('renders the four menu titles as a menubar', () => {
    mount();
    expect(host.getAttribute('role')).toBe('menubar');
    expect(titles().map((t) => t.textContent)).toEqual(['File', 'Edit', 'View', 'Help']);
  });

  it('opens on mousedown and closes on a second mousedown', () => {
    const bar = mount();
    titles()[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(bar.isOpen()).toBe(true);
    expect(titles()[0].getAttribute('aria-expanded')).toBe('true');
    titles()[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(bar.isOpen()).toBe(false);
  });

  it('ArrowDown opens the menu and focuses its first item; Enter runs it and closes', () => {
    const bar = mount();
    titles()[0].focus();
    key(titles()[0], 'ArrowDown');
    expect(document.activeElement?.textContent).toContain('New document');
    key(document.activeElement!, 'Enter');
    expect(run).toHaveBeenCalledWith('new');
    expect(bar.isOpen()).toBe(false);
  });

  it('arrow keys skip disabled items', () => {
    mount('fevh', { hasDoc: false });
    titles()[0].focus();
    key(titles()[0], 'ArrowDown'); // New document
    key(document.activeElement!, 'ArrowDown'); // Open
    key(document.activeElement!, 'ArrowDown'); // Recent is disabled (no document does not matter) -> next enabled
    const label = document.activeElement?.textContent ?? '';
    expect(label).not.toContain('Save'); // Save is disabled without a document
  });

  it('disabled items never run', () => {
    mount('fevh', { hasDoc: false });
    titles()[0].focus();
    key(titles()[0], 'ArrowDown');
    const save = items().find((i) => i.textContent?.includes('Save'))!;
    expect(save.getAttribute('aria-disabled')).toBe('true');
    save.click();
    expect(run).not.toHaveBeenCalled();
  });

  it('Escape closes the menu and returns focus to the title', () => {
    const bar = mount();
    titles()[1].focus();
    key(titles()[1], 'ArrowDown');
    key(document.activeElement!, 'Escape');
    expect(bar.isOpen()).toBe(false);
    expect(document.activeElement).toBe(titles()[1]);
  });

  it('ArrowRight moves to the next menu, wrapping at the end', () => {
    mount();
    titles()[3].focus();
    key(titles()[3], 'ArrowDown');
    key(document.activeElement!, 'ArrowRight');
    expect(titles()[0].getAttribute('aria-expanded')).toBe('true');
  });

  it('Alt+letter opens a menu; without mnemonics it does nothing', () => {
    const bar = mount();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', altKey: true, bubbles: true }));
    expect(titles()[2].getAttribute('aria-expanded')).toBe('true');
    bar.close();
    document.body.replaceChildren();
    const off = mount('');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', altKey: true, bubbles: true }));
    expect(off.isOpen()).toBe(false);
  });

  it('opens the recent submenu with ArrowRight and runs an entry', () => {
    const bar = mount();
    titles()[0].focus();
    key(titles()[0], 'ArrowDown');
    key(document.activeElement!, 'ArrowDown'); // Open
    key(document.activeElement!, 'ArrowDown'); // Recent files
    key(document.activeElement!, 'ArrowRight');
    expect(document.activeElement?.textContent).toBe('one.md');
    key(document.activeElement!, 'Enter');
    expect(run).toHaveBeenCalledWith('recent:/a/one.md');
    expect(bar.isOpen()).toBe(false);
  });

  it('a click outside closes the menu', () => {
    const bar = mount();
    titles()[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(bar.isOpen()).toBe(false);
  });

  it('shows checkmarks with aria-checked', () => {
    mount('fevh', { editing: true, source: true });
    titles()[0].focus();
    key(titles()[2], 'ArrowDown');
    const source = [...host.querySelectorAll('[role=menuitemcheckbox]')].find((i) => i.textContent?.includes('Source'))!;
    expect(source.getAttribute('aria-checked')).toBe('true');
  });
});
