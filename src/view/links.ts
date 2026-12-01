import { hasScheme, resolveAgainstDoc, safeDecode } from './paths';

export type LinkAction =
  | { kind: 'external'; url: string }
  | { kind: 'anchor'; id: string }
  | { kind: 'markdown'; path: string }
  | { kind: 'none' };

/** The heading for an in-page `#id` link (ids carry the sanitizer's `user-content-` prefix). */
export function findAnchor(root: ParentNode, id: string): Element | null {
  const all = [...root.querySelectorAll('[id]')];
  return all.find((e) => e.id === `user-content-${id}`) ?? all.find((e) => e.id === id) ?? null;
}

/** Decides what clicking a link in the rendered document should do. */
export function classifyLink(href: string, docPath: string | null): LinkAction {
  if (/^(https?|mailto):/i.test(href)) return { kind: 'external', url: href };
  if (href.startsWith('#')) return { kind: 'anchor', id: safeDecode(href.slice(1)) };
  if (hasScheme(href) || docPath === null) return { kind: 'none' };
  const pathPart = safeDecode(href.split(/[?#]/)[0]);
  if (!/\.(md|markdown)$/i.test(pathPart)) return { kind: 'none' };
  return { kind: 'markdown', path: resolveAgainstDoc(pathPart, docPath) };
}
