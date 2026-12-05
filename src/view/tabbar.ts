import { icon } from '../ui/icons';

export interface TabInfo {
  id: number;
  name: string;
  /** Full path, shown as a tooltip. */
  title: string;
  dirty: boolean;
  active: boolean;
}

export interface TabBarHandlers {
  select(id: number): void;
  close(id: number): void;
  closeLabel: string;
}

/** Rebuilds the tab strip. File names go in through textContent, never as HTML. */
export function renderTabBar(host: HTMLElement, tabs: TabInfo[], on: TabBarHandlers): void {
  host.replaceChildren(
    ...tabs.map((t) => {
      const tab = document.createElement('div');
      tab.className = 'tab';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(t.active));
      tab.tabIndex = t.active ? 0 : -1;
      tab.dataset.tabId = String(t.id);
      tab.title = t.title;
      if (t.active) tab.classList.add('active');

      const name = document.createElement('span');
      name.className = 'tab-name';
      name.textContent = t.name;
      const dot = document.createElement('span');
      dot.className = 'tab-dot';
      dot.hidden = !t.dirty;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'tab-close';
      close.tabIndex = -1;
      close.setAttribute('aria-label', `${on.closeLabel}: ${t.name}`);
      close.append(icon('x', 14));
      close.addEventListener('click', (e) => {
        e.stopPropagation();
        on.close(t.id);
      });

      tab.addEventListener('click', () => on.select(t.id));
      tab.addEventListener('auxclick', (e) => {
        if (e.button === 1) {
          e.preventDefault();
          on.close(t.id);
        }
      });
      tab.addEventListener('mousedown', (e) => {
        if (e.button === 1) e.preventDefault(); // no autoscroll cursor
      });
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          on.select(t.id);
        }
      });
      tab.append(name, dot, close);
      return tab;
    }),
  );
  host.querySelector('.tab.active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
