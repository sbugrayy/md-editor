import { strings } from '../strings';

const FEEDBACK_MS = 1500;

/** Adds a Copy button to every code block (not front matter or diagrams). */
export function addCopyButtons(root: ParentNode, copy: (text: string) => Promise<void>): void {
  root.querySelectorAll<HTMLElement>('pre:not(.front-matter):not(.mermaid)').forEach((pre) => {
    const code = [...pre.children].find((c) => c.tagName === 'CODE');
    if (!code || pre.querySelector(':scope > button.copy-code')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code';
    button.textContent = strings.copy;
    let timer = 0;
    button.addEventListener('click', async () => {
      await copy(code.textContent ?? '');
      button.textContent = strings.copied;
      button.classList.add('done');
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        button.textContent = strings.copy;
        button.classList.remove('done');
      }, FEEDBACK_MS);
    });
    pre.append(button);
  });
}

/** Copies text to the clipboard, falling back to execCommand where the async API is unavailable. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    /* fall through */
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}
