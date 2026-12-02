/// <reference types="node" />
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('grants the opener URL scope so http(s)/mailto links can open', () => {
  const cap = JSON.parse(readFileSync('src-tauri/capabilities/default.json', 'utf8'));
  expect(cap.permissions).toContain('opener:default');
});

it("CSP forbids form submissions", () => {
  const conf = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
  expect(conf.app.security.csp).toContain("form-action 'none'");
});

it('macOS bundle declares Turkish so the web view reports the system language', () => {
  const plist = readFileSync('src-tauri/Info.plist', 'utf8');
  expect(plist).toContain('<key>CFBundleLocalizations</key>');
  expect(plist).toContain('<string>tr</string>');
});

it('CSP allows the GitHub API for the update check', () => {
  const conf = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
  const connect = conf.app.security.csp.split(';').find((d: string) => d.trim().startsWith('connect-src'));
  expect(connect).toContain('https://api.github.com');
});
