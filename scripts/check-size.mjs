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

/** Markdown size table for release assets (by name); `.exe` assets count as installers. */
export function releaseNotesTable(assets, limit = LIMIT_BYTES) {
  const installers = assets.filter((a) => INSTALLER_EXTS.includes(extname(a.name).toLowerCase()));
  const rows = installers.map(
    (a) => `| ${a.name} | ${(a.size / 1_000_000).toFixed(2)} MB | ${a.size > limit ? '❌ over budget' : '✅'} |`,
  );
  const table = ['| Installer | Size | Budget (10 MB) |', '|---|---:|---|', ...rows].join('\n');
  return { table, over: oversized(installers, limit).map((a) => a.name), count: installers.length };
}

/** `--release-assets <file.json>`: prints the table for a release's assets; fails if any is over budget. */
function releaseMain(jsonFile) {
  const { table, over, count } = releaseNotesTable(JSON.parse(readFileSync(jsonFile, 'utf8')));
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
  if (process.argv[2] === '--release-assets') releaseMain(process.argv[3]);
  else main(process.argv[2] ?? 'src-tauri/target');
}
