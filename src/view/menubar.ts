import { icon } from '../ui/icons';
import type { Menu, MenuItem } from './menu';

export interface MenuBarOptions {
  /** Called every time a menu opens, so labels and disabled states are current. */
  getMenus: () => Menu[];
  /** Runs a command id (never called for disabled items). */
  run: (id: string) => void;
  /** Alt+letter that opens each menu in order; '' turns this off (macOS types characters with Alt). */
  mnemonics: string;
}

export interface MenuBar {
  close(): void;
  isOpen(): boolean;
  /** Rebuilds the titles after the language or the menus changed. */
  refresh(): void;
}

/** An HTML menu bar with the keyboard behaviour of a desktop one (WAI-ARIA menubar pattern). */
export function mountMenuBar(host: HTMLElement, opts: MenuBarOptions): MenuBar {
  host.setAttribute('role', 'menubar');
  let open: number | null = null;
  let popup: HTMLElement | null = null;
  let sub: HTMLElement | null = null;
  const itemsOf = new WeakMap<HTMLElement, MenuItem[]>();

  const titles = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(':scope > .menu-title')];
  const enabled = (p: HTMLElement) => [...p.querySelectorAll<HTMLElement>(':scope > [role^=menuitem]:not([aria-disabled=true])')];

  function renderTitles(): void {
    host.replaceChildren(
      ...opts.getMenus().map((m, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'menu-title';
        b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-expanded', 'false');
        b.tabIndex = i === 0 ? 0 : -1;
        b.textContent = m.label;
        b.dataset.menu = m.id;
        b.addEventListener('mousedown', (e) => {
          e.preventDefault(); // keep the focus where it was until the menu takes it
          if (open === i) close();
          else openMenu(i, false);
        });
        b.addEventListener('mouseenter', () => {
          if (open !== null && open !== i) openMenu(i, false);
        });
        return b;
      }),
    );
  }

  function buildPopup(items: MenuItem[], sub: boolean): HTMLElement {
    const el = document.createElement('div');
    el.className = sub ? 'menu-popup menu-sub' : 'menu-popup';
    el.setAttribute('role', 'menu');
    for (const item of items) {
      if (item.separator) {
        const s = document.createElement('div');
        s.className = 'menu-sep';
        s.setAttribute('role', 'separator');
        el.append(s);
        continue;
      }
      const b = document.createElement('div');
      b.className = 'menu-item';
      b.setAttribute('role', item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem');
      if (item.checked !== undefined) b.setAttribute('aria-checked', String(item.checked));
      if (item.disabled) b.setAttribute('aria-disabled', 'true');
      if (item.submenu) b.setAttribute('aria-haspopup', 'menu');
      b.tabIndex = -1;
      const check = document.createElement('span');
      check.className = 'menu-check';
      if (item.checked) check.append(icon('check', 14));
      const label = document.createElement('span');
      label.className = 'menu-label';
      label.textContent = item.label;
      b.append(check, label);
      if (item.shortcut) {
        const k = document.createElement('span');
        k.className = 'menu-shortcut';
        k.textContent = item.shortcut;
        b.append(k);
      } else if (item.submenu) {
        const c = document.createElement('span');
        c.className = 'menu-shortcut';
        c.append(icon('chevronRight', 14));
        b.append(c);
      }
      b.addEventListener('mouseenter', () => {
        if (item.disabled) return;
        b.focus();
        if (item.submenu) openSub(b, item);
        else if (!sub) closeSub();
      });
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => activate(b, item));
      el.append(b);
    }
    return el;
  }

  function place(el: HTMLElement, anchor: DOMRect, below: boolean): void {
    host.append(el);
    const w = el.offsetWidth;
    let left = below ? anchor.left : anchor.right - 4;
    if (left + w > window.innerWidth - 4) left = below ? Math.max(4, window.innerWidth - w - 4) : anchor.left - w + 4;
    el.style.left = `${left}px`;
    el.style.top = `${below ? anchor.bottom : anchor.top - 5}px`;
  }

  function openMenu(i: number, focusFirst: boolean, last = false): void {
    closePopups();
    const menus = opts.getMenus();
    const menu = menus[i];
    const title = titles()[i];
    if (!menu || !title) return;
    open = i;
    titles().forEach((t, j) => {
      t.setAttribute('aria-expanded', String(j === i));
      t.tabIndex = j === i ? 0 : -1;
    });
    popup = buildPopup(menu.items, false);
    place(popup, title.getBoundingClientRect(), true);
    itemsOf.set(popup, menu.items);
    if (focusFirst) {
      const list = enabled(popup);
      (last ? list[list.length - 1] : list[0])?.focus();
    }
  }


  function openSub(anchor: HTMLElement, item: MenuItem, focusFirst = false): void {
    closeSub();
    if (!item.submenu || item.disabled || !popup) return;
    sub = buildPopup(item.submenu, true);
    anchor.setAttribute('aria-expanded', 'true');
    place(sub, anchor.getBoundingClientRect(), false);
    itemsOf.set(sub, item.submenu);
    if (focusFirst) enabled(sub)[0]?.focus();
  }

  function closeSub(): void {
    sub?.remove();
    sub = null;
    popup?.querySelectorAll('[aria-expanded=true]').forEach((e) => e.removeAttribute('aria-expanded'));
  }

  function closePopups(): void {
    closeSub();
    popup?.remove();
    popup = null;
    open = null;
    titles().forEach((t) => t.setAttribute('aria-expanded', 'false'));
  }

  function close(): void {
    closePopups();
  }

  function activate(el: HTMLElement, item: MenuItem): void {
    if (item.disabled) return;
    if (item.submenu) return openSub(el, item, true);
    if (!item.id) return;
    const id = item.id;
    close();
    opts.run(id);
  }

  function itemFor(el: Element | null): MenuItem | undefined {
    const parent = el?.closest<HTMLElement>('.menu-popup');
    if (!parent || !el) return undefined;
    const items = itemsOf.get(parent);
    const rows = [...parent.querySelectorAll(':scope > [role^=menuitem]')];
    const real = items?.filter((i) => !i.separator);
    return real?.[rows.indexOf(el as Element)];
  }

  host.addEventListener(
    'keydown',
    (e) => {
      const target = e.target as HTMLElement;
      const inTitle = target.classList.contains('menu-title');
      const current = sub ?? popup;
      const move = (dir: 1 | -1, to?: 'first' | 'last') => {
        if (!current) return;
        const list = enabled(current);
        if (!list.length) return;
        const i = list.indexOf(document.activeElement as HTMLElement);
        const next = to === 'first' ? 0 : to === 'last' ? list.length - 1 : (i + dir + list.length) % list.length;
        list[next].focus();
      };
      const switchMenu = (dir: 1 | -1) => {
        const n = titles().length;
        const from = open ?? titles().indexOf(target as HTMLButtonElement);
        const next = (from + dir + n) % n;
        if (open !== null) openMenu(next, true);
        else titles()[next].focus();
      };
      const handled = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      switch (e.key) {
        case 'ArrowDown':
          handled();
          if (inTitle) openMenu(titles().indexOf(target as HTMLButtonElement), true);
          else move(1);
          break;
        case 'ArrowUp':
          handled();
          if (inTitle) openMenu(titles().indexOf(target as HTMLButtonElement), true, true);
          else move(-1);
          break;
        case 'Home':
          if (!inTitle) (handled(), move(1, 'first'));
          break;
        case 'End':
          if (!inTitle) (handled(), move(1, 'last'));
          break;
        case 'ArrowRight': {
          handled();
          const item = inTitle ? undefined : itemFor(document.activeElement);
          if (item?.submenu) openSub(document.activeElement as HTMLElement, item, true);
          else switchMenu(1);
          break;
        }
        case 'ArrowLeft':
          handled();
          if (sub) {
            const parent = popup?.querySelector<HTMLElement>('[aria-expanded=true]');
            closeSub();
            parent?.focus();
          } else switchMenu(-1);
          break;
        case 'Enter':
        case ' ': {
          handled();
          if (inTitle) openMenu(titles().indexOf(target as HTMLButtonElement), true);
          else {
            const item = itemFor(document.activeElement);
            if (item) activate(document.activeElement as HTMLElement, item);
          }
          break;
        }
        case 'Escape': {
          if (open === null) break;
          handled();
          if (sub) {
            const parent = popup?.querySelector<HTMLElement>('[aria-expanded=true]');
            closeSub();
            parent?.focus();
          } else {
            const t = titles()[open];
            close();
            t?.focus();
          }
          break;
        }
        case 'Tab':
          close();
          break;
      }
    },
    true,
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (open !== null && !host.contains(e.target as Node)) close();
    },
    true,
  );
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  document.addEventListener('keydown', (e) => {
    if (!opts.mnemonics || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const i = opts.mnemonics.indexOf(e.key.toLowerCase());
    if (i < 0) return;
    e.preventDefault();
    openMenu(i, true);
  });

  renderTitles();
  return { close, isOpen: () => open !== null, refresh: () => (close(), renderTitles()) };
}
