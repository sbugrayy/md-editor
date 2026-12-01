import { describe, expect, it, vi } from 'vitest';
import { renderRecent } from '../../src/view/recent';
import { strings } from '../../src/strings';

describe('renderRecent', () => {
  it('shows name and folder, calls onOpen', () => {
    const el = document.createElement('div');
    const onOpen = vi.fn();
    renderRecent(el, ['/home/a/notes.md', 'C:\\Users\\Ayşe\\Belgeler\\plan.md'], onOpen);
    expect(el.querySelector('h2')?.textContent).toBe(strings.recentFiles);
    const items = [...el.querySelectorAll('li button')];
    expect(items.map((b) => b.querySelector('.name')?.textContent)).toEqual(['notes.md', 'plan.md']);
    expect(items.map((b) => b.querySelector('.dir')?.textContent)).toEqual(['/home/a', 'C:\\Users\\Ayşe\\Belgeler']);
    (items[1] as HTMLButtonElement).click();
    expect(onOpen).toHaveBeenCalledWith('C:\\Users\\Ayşe\\Belgeler\\plan.md');
  });

  it('renders nothing for an empty list', () => {
    const el = document.createElement('div');
    el.innerHTML = '<p>old</p>';
    renderRecent(el, [], vi.fn());
    expect(el.innerHTML).toBe('');
  });
});
