import { hasScheme, resolveAgainstDoc, safeDecode } from './paths';

/** Absolute file path for a local image `src`, or null for remote/data/other-scheme sources. */
export function resolveImagePath(src: string, docPath: string): string | null {
  if (!src || hasScheme(src)) return null;
  const pathPart = src.split(/[?#]/)[0];
  if (!pathPart) return null;
  return resolveAgainstDoc(safeDecode(pathPart), docPath);
}

/** Points every local `<img>` under root at the URL `toUrl` gives for its absolute path. */
export function rewriteLocalImages(root: ParentNode, docPath: string, toUrl: (absPath: string) => string): void {
  root.querySelectorAll('img[src]').forEach((img) => {
    const abs = resolveImagePath(img.getAttribute('src') ?? '', docPath);
    if (abs !== null) img.setAttribute('src', toUrl(abs));
  });
}
