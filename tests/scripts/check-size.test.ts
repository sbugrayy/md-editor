/// <reference types="node" />
// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without type declarations
import { findInstallers, LIMIT_BYTES, oversized } from '../../scripts/check-size.mjs';

function file(root: string, rel: string, size: number) {
  const p = join(root, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, Buffer.alloc(size));
}

describe('check-size', () => {
  it('finds installers recursively and ignores other files', () => {
    const root = mkdtempSync(join(tmpdir(), 'size-'));
    file(root, 'release/bundle/msi/a.msi', 3);
    file(root, 'release/bundle/nsis/a-setup.exe', 4);
    file(root, 'release/bundle/macos/a.app/Contents/MacOS/x', 5);
    file(root, 'release/bundle/deb/a.deb', 6);
    file(root, 'release/bundle/rpm/a.rpm', 7);
    file(root, 'release/md-editor.exe', 8);
    file(root, 'aarch64-apple-darwin/release/bundle/dmg/a.dmg', 9);
    const found = findInstallers(root)
      .map((f: { name: string; size: number }) => `${f.name}:${f.size}`)
      .sort();
    expect(found).toEqual(['a-setup.exe:4', 'a.deb:6', 'a.dmg:9', 'a.msi:3', 'a.rpm:7']);
  });

  it('oversized flags files above the limit', () => {
    expect(LIMIT_BYTES).toBe(10_000_000);
    const files = [
      { name: 'ok.msi', size: 10_000_000 },
      { name: 'big.dmg', size: 10_000_001 },
    ];
    expect(oversized(files).map((f: { name: string }) => f.name)).toEqual(['big.dmg']);
  });
});

describe('release notes table', async () => {
  // @ts-expect-error plain .mjs script without type declarations
  const { releaseNotesTable } = await import('../../scripts/check-size.mjs');
  it('lists installer assets with sizes and flags oversized ones', () => {
    const { table, over } = releaseNotesTable([
      { name: 'md-editor_0.1.0_x64-setup.exe', size: 4_500_000 },
      { name: 'md-editor_0.1.0_aarch64.dmg', size: 12_000_000 },
      { name: 'md-editor.app.tar.gz', size: 1 },
    ]);
    expect(table).toContain('| md-editor_0.1.0_x64-setup.exe | 4.50 MB |');
    expect(table).toContain('| md-editor_0.1.0_aarch64.dmg | 12.00 MB |');
    expect(table).not.toContain('tar.gz');
    expect(over).toEqual(['md-editor_0.1.0_aarch64.dmg']);
  });
});
