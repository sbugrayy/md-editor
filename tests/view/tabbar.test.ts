import { describe, expect, it, vi } from 'vitest';
import { renderTabBar } from '../../src/view/tabbar';

const tabs = [
  { id: 1, name: 'a.md', title: '/d/a.md', dirty: false, active: false },
  { id: 2, name: '<b>x</b>.md', title: '/d/<b>x</b>.md', dirty: true, active: true },
];

function mount() {
  const host = document.createElement('div');
  const on = { select: vi.fn(), close: vi.fn(), closeLabel: 'Close tab' };
  renderTabBar(host, tabs, on);
  return { host, on };
}

describe('renderTabBar', () => {
  it('renders one tab per entry with ARIA state', () => {
    const { host } = mount();
    const els = host.querySelectorAll('[role=tab]');
    expect(els).toHaveLength(2);
    expect(els[0].getAttribute('aria-selected')).toBe('false');
    expect(els[1].getAttribute('aria-selected')).toBe('true');
  });

  it('never interprets file names as HTML', () => {
    const { host } = mount();
    expect(host.querySelector('b')).toBeNull();
    expect(host.querySelectorAll('.tab-name')[1].textContent).toBe('<b>x</b>.md');
  });

  it('shows the unsaved dot only on dirty tabs', () => {
    const { host } = mount();
    const dots = [...host.querySelectorAll<HTMLElement>('.tab-dot')];
    expect(dots.map((d) => d.hidden)).toEqual([true, false]);
  });

  it('click selects, close button closes without selecting, middle click closes', () => {
    const { host, on } = mount();
    const first = host.querySelector<HTMLElement>('[data-tab-id="1"]')!;
    first.click();
    expect(on.select).toHaveBeenCalledWith(1);
    first.querySelector<HTMLElement>('.tab-close')!.click();
    expect(on.close).toHaveBeenCalledWith(1);
    expect(on.select).toHaveBeenCalledTimes(1);
    first.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }));
    expect(on.close).toHaveBeenCalledTimes(2);
  });

  it('labels the close button with the file name', () => {
    const { host } = mount();
    expect(host.querySelector('.tab-close')!.getAttribute('aria-label')).toBe('Close tab: a.md');
  });
});
