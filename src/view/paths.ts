/** Minimal path helpers that work for both POSIX (`/a/b`) and Windows (`C:\a\b`) paths. */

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

function normalize(segments: string[], sep: string): string {
  const out: string[] = [];
  segments.forEach((seg, i) => {
    if (i === 0) {
      out.push(seg); // '' for POSIX root, 'C:' for a drive
      return;
    }
    if (seg === '' || seg === '.') return;
    if (seg === '..') {
      if (out.length > 1) out.pop();
      return;
    }
    out.push(seg);
  });
  return out.length === 1 ? out[0] + sep : out.join(sep);
}

/** Resolves `rel` (already decoded) against the directory containing `docPath`. */
export function resolveAgainstDoc(rel: string, docPath: string): string {
  const sep = separatorOf(docPath);
  if (isAbsolutePath(rel)) return normalize(rel.split(/[\\/]/), sep);
  const dir = docPath.split(/[\\/]/).slice(0, -1);
  return normalize([...dir, ...rel.split(/[\\/]/)], sep);
}
