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

describe('release download table', async () => {
  // @ts-expect-error plain .mjs script without type declarations
  const { downloadTable } = await import('../../scripts/check-size.mjs');
  const assets = [
    { name: 'md-editor_0.2.0_amd64.deb', size: 4_487_062 },
    { name: 'md-editor_0.2.0_x64_en-US.msi', size: 4_288_512 },
    { name: 'md-editor_0.2.0_x64.dmg', size: 4_223_259 },
    { name: 'md-editor-0.2.0-1.x86_64.rpm', size: 4_492_361 },
    { name: 'md-editor_0.2.0_x64-setup.exe', size: 3_721_928 },
    { name: 'md-editor_0.2.0_aarch64.dmg', size: 4_119_173 },
    { name: 'md-editor_aarch64.app.tar.gz', size: 1 },
  ];

  it('lists installers by system, in a fixed order, with download links', () => {
    const { table } = downloadTable(assets, 'sbugrayy/md-editor', 'v0.2.0');
    const rows = table.split('\n').slice(2);
    expect(rows).toEqual([
      '| 🪟 Windows 10/11 — installer | [md-editor_0.2.0_x64-setup.exe](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor_0.2.0_x64-setup.exe) | 3.72 MB |',
      '| 🪟 Windows 10/11 — MSI | [md-editor_0.2.0_x64_en-US.msi](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor_0.2.0_x64_en-US.msi) | 4.29 MB |',
      '| 🍎 macOS — Apple Silicon (M1 and newer) | [md-editor_0.2.0_aarch64.dmg](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor_0.2.0_aarch64.dmg) | 4.12 MB |',
      '| 🍎 macOS — Intel | [md-editor_0.2.0_x64.dmg](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor_0.2.0_x64.dmg) | 4.22 MB |',
      '| 🐧 Linux — Ubuntu, Debian, Mint (.deb) | [md-editor_0.2.0_amd64.deb](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor_0.2.0_amd64.deb) | 4.49 MB |',
      '| 🐧 Linux — Fedora, openSUSE (.rpm) | [md-editor-0.2.0-1.x86_64.rpm](https://github.com/sbugrayy/md-editor/releases/download/v0.2.0/md-editor-0.2.0-1.x86_64.rpm) | 4.49 MB |',
    ]);
    expect(table.split('\n')[0]).toBe('| System | File | Size |');
  });

  it('flags installers over the 10 MB budget and lists unknown installers last', () => {
    const { table, over, count } = downloadTable(
      [{ name: 'md-editor_0.3.0_aarch64.dmg', size: 12_000_000 }, { name: 'extra.exe', size: 5 }],
      'o/r',
      'v0.3.0',
    );
    expect(over).toEqual(['md-editor_0.3.0_aarch64.dmg']);
    expect(count).toBe(2);
    expect(table).toContain('| 12.00 MB ⚠️ over the 10 MB budget |');
    expect(table.split('\n').at(-1)).toContain('| Other | [extra.exe]');
  });

  it('escapes file names in links', () => {
    const { table } = downloadTable([{ name: 'a b.deb', size: 1 }], 'o/r', 'v1');
    expect(table).toContain('(https://github.com/o/r/releases/download/v1/a%20b.deb)');
  });
});
