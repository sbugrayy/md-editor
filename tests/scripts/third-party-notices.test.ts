/// <reference types="node" />
// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without type declarations
import { renderNotices } from '../../scripts/third-party-notices.mjs';

const MIT_A = 'MIT License\n\nCopyright (c) A\n\nPermission is hereby granted...';
const MIT_B = 'MIT License\n\nCopyright (c) B\n\nPermission is hereby granted...';

describe('renderNotices', () => {
  const pkgs = [
    { ecosystem: 'npm', name: 'zeta', version: '1.0.0', license: 'MIT', texts: [MIT_A] },
    { ecosystem: 'cargo', name: 'alpha', version: '2.1.0', license: 'MIT OR Apache-2.0', texts: [MIT_A] },
    { ecosystem: 'npm', name: 'beta', version: '0.3.0', license: 'BSD-3-Clause', texts: [] },
    { ecosystem: 'cargo', name: 'gamma', version: '1.0.0', license: 'MIT', texts: [MIT_B] },
  ];
  const out = renderNotices(pkgs);

  it('lists every package once, sorted, with its license', () => {
    expect(out).toContain('| alpha | 2.1.0 | MIT OR Apache-2.0 | Rust |');
    expect(out).toContain('| zeta | 1.0.0 | MIT | JavaScript |');
    const rows = out.split('\n').filter((l: string) => /^\| (alpha|beta|gamma|zeta) \|/.test(l));
    expect(rows.map((r: string) => r.split('|')[1].trim())).toEqual(['alpha', 'beta', 'gamma', 'zeta']);
  });

  it('prints each distinct license text once, naming the packages that use it', () => {
    expect(out.split('Copyright (c) A').length - 1).toBe(1);
    expect(out).toContain('Used by: alpha 2.1.0, zeta 1.0.0');
    expect(out).toContain('Copyright (c) B');
  });

  it('says so when a package ships no license file', () => {
    expect(out).toContain('beta 0.3.0: no license file in the package (license: BSD-3-Clause)');
    expect(out).toContain('the standard texts of those licenses appear above');
  });

  it('is deterministic', () => {
    expect(renderNotices([...pkgs].reverse())).toBe(out);
  });
});
