import { strings } from '../strings';

/** The "Recent files" list on the welcome screen. */
export function renderRecent(container: HTMLElement, paths: string[], onOpen: (path: string) => void): void {
  if (paths.length === 0) {
    container.replaceChildren();
    return;
  }
  const title = document.createElement('h2');
  title.textContent = strings.recentFiles;
  const list = document.createElement('ul');
  for (const path of paths) {
    const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    const button = document.createElement('button');
    button.type = 'button';
    button.title = path;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = path.slice(cut + 1);
    const dir = document.createElement('span');
    dir.className = 'dir';
    dir.textContent = cut > 0 ? path.slice(0, cut) : '';
    button.append(name, dir);
    button.addEventListener('click', () => onOpen(path));
    const li = document.createElement('li');
    li.append(button);
    list.append(li);
  }
  container.replaceChildren(title, list);
}
