#!/usr/bin/env node
// Fails the build when any installer is larger than the 10 MB budget.
// Usage: node scripts/check-size.mjs <dir-to-scan>
import { appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const INSTALLER_EXTS = ['.msi', '.exe', '.dmg', '.deb', '.rpm'];
export const LIMIT_BYTES = 10_000_000;

/** Every installer under dir (recursive). `.exe` counts only inside an `nsis` folder. */
export function findInstallers(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.endsWith('.app')) out.push(...findInstallers(p));
      continue;
    }
    const ext = extname(entry.name).toLowerCase();
    if (!INSTALLER_EXTS.includes(ext)) continue;
    if (ext === '.exe' && basename(dirname(p)) !== 'nsis') continue;
    out.push({ name: entry.name, path: p, size: statSync(p).size });
  }
  return out;
}

export function oversized(files, limit = LIMIT_BYTES) {
  return files.filter((f) => f.size > limit);
}

/** Which system each installer is for, in the order they are listed. */
const SYSTEMS = [
  { test: /-setup\.exe$/i, label: '🪟 Windows 10/11 — installer' },
  { test: /\.msi$/i, label: '🪟 Windows 10/11 — MSI' },
  { test: /_aarch64\.dmg$/i, label: '🍎 macOS — Apple Silicon (M1 and newer)' },
  { test: /_x64\.dmg$/i, label: '🍎 macOS — Intel' },
  { test: /\.deb$/i, label: '🐧 Linux — Ubuntu, Debian, Mint (.deb)' },
  { test: /\.rpm$/i, label: '🐧 Linux — Fedora, openSUSE (.rpm)' },
];

/**
 * The "Download" table for release notes: one row per installer, labelled with its system,
 * linked to the release download and showing its size. `.exe` assets count as installers.
 */
export function downloadTable(assets, repo, tag, limit = LIMIT_BYTES) {
  const installers = assets.filter((a) => INSTALLER_EXTS.includes(extname(a.name).toLowerCase()));
  const rank = (a) => {
    const i = SYSTEMS.findIndex((s) => s.test.test(a.name));
    return i === -1 ? SYSTEMS.length : i;
  };
  const rows = [...installers]
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .map((a) => {
      const label = SYSTEMS[rank(a)]?.label ?? 'Other';
      const url = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(a.name)}`;
      const size = `${(a.size / 1_000_000).toFixed(2)} MB${a.size > limit ? ' ⚠️ over the 10 MB budget' : ''}`;
      return `| ${label} | [${a.name}](${url}) | ${size} |`;
    });
  const table = ['| System | File | Size |', '|---|---|---:|', ...rows].join('\n');
  return { table, over: oversized(installers, limit).map((a) => a.name), count: installers.length };
}

/**
 * `--release-assets <file.json> --repo <owner/name> --tag <tag>`: prints the download table for a
 * release's assets; fails if there are none or any is over budget.
 */
function releaseMain(args) {
  const opt = (name) => args[args.indexOf(name) + 1];
  const assets = JSON.parse(readFileSync(args[0], 'utf8'));
  const { table, over, count } = downloadTable(assets, opt('--repo'), opt('--tag'));
  console.log(table);
  if (count === 0 || over.length > 0) {
    console.error(count === 0 ? 'No installers in the release' : `Over budget: ${over.join(', ')}`);
    process.exit(1);
  }
}

function main(dir) {
  const files = findInstallers(dir);
  const rows = files.map((f) => `| ${f.name} | ${(f.size / 1_000_000).toFixed(2)} MB | ${f.size > LIMIT_BYTES ? '❌ over budget' : '✅'} |`);
  const table = ['| Installer | Size | Budget (10 MB) |', '|---|---:|---|', ...rows].join('\n');
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  if (files.length === 0) {
    console.error(`No installers found under ${dir}`);
    process.exit(1);
  }
  const big = oversized(files);
  if (big.length > 0) {
    console.error(`Over the ${LIMIT_BYTES} byte budget: ${big.map((f) => f.name).join(', ')}`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv[2] === '--release-assets') releaseMain(process.argv.slice(3));
  else main(process.argv[2] ?? 'src-tauri/target');
}
