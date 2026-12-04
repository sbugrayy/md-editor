import { strings } from '../strings';
import { icon } from '../ui/icons';

/** The "Recent files" list on the welcome screen. */
export function renderRecent(container: HTMLElement, paths: string[], onOpen: (path: string) => void): void {
  const title = document.createElement('h2');
  title.textContent = strings.recentFiles;
  if (paths.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'recent-empty';
    empty.textContent = strings.recentEmpty;
    container.replaceChildren(title, empty);
    return;
  }
  const list = document.createElement('ul');
  for (const path of paths) {
    const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    const button = document.createElement('button');
    button.type = 'button';
    button.title = path;
    const glyph = document.createElement('span');
    glyph.className = 'rc-icon';
    glyph.append(icon('fileText'));
    const text = document.createElement('span');
    text.className = 'rc-text';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = path.slice(cut + 1);
    const dir = document.createElement('span');
    dir.className = 'dir';
    dir.textContent = cut > 0 ? path.slice(0, cut) : '';
    text.append(name, dir);
    button.append(glyph, text);
    button.addEventListener('click', () => onOpen(path));
    const li = document.createElement('li');
    li.append(button);
    list.append(li);
  }
  container.replaceChildren(title, list);
}
