/** Minimal path helpers for POSIX (`/a/b`), Windows (`C:\a\b`) and UNC (`\\server\share\a`) paths. */

/** True for `scheme:` URLs; a Windows drive letter (`C:`) is not a scheme. */
export function hasScheme(s: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9+.-]+:/.test(s);
}

export function isAbsolutePath(p: string): boolean {
  return p.startsWith('/') || p.startsWith('\\') || /^[a-zA-Z]:[\\/]/.test(p);
}

/** Separator used by a path: `\` only when it has backslashes and no forward slashes. */
export function separatorOf(p: string): '/' | '\\' {
  return p.includes('\\') && !p.includes('/') ? '\\' : '/';
}

export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Splits a path into its root (null when relative) and the remaining segments. */
function splitRoot(p: string, sep: string): { root: string | null; segments: string[] } {
  const unc = /^[\\/]{2}([^\\/]+)(.*)$/.exec(p);
  if (unc) return { root: `${sep}${sep}${unc[1]}`, segments: unc[2].split(/[\\/]/) };
  const drive = /^([a-zA-Z]:)(.*)$/.exec(p);
  if (drive) return { root: drive[1], segments: drive[2].split(/[\\/]/) };
  if (p.startsWith('/') || p.startsWith('\\')) return { root: '', segments: p.split(/[\\/]/) };
  return { root: null, segments: p.split(/[\\/]/) };
}

function normalize(root: string | null, segments: string[], sep: string): string {
  const out: string[] = [];
  for (const seg of segments) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return root === null ? out.join(sep) : root + sep + out.join(sep);
}

/** Resolves `rel` (already decoded) against the directory containing `docPath`. */
export function resolveAgainstDoc(rel: string, docPath: string): string {
  const sep = separatorOf(docPath);
  if (isAbsolutePath(rel)) {
    const { root, segments } = splitRoot(rel, separatorOf(rel));
    return normalize(root, segments, separatorOf(rel));
  }
  const { root, segments } = splitRoot(docPath, sep);
  return normalize(root, [...segments.slice(0, -1), ...rel.split(/[\\/]/)], sep);
}
