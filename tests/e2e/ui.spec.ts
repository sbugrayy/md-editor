import { expect, test, type Page } from '@playwright/test';

/** State the dev-only mock platform records on window.__mock. */
async function mock<T>(page: Page, key: string): Promise<T> {
  return page.evaluate((k) => (window as any).__mock[k], key);
}

const mod = 'ControlOrMeta';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.markdown-body h1')).toBeVisible();
});

test('renders sample doc with table, code, image, math and diagram', async ({ page }) => {
  const body = page.locator('.markdown-body');
  await expect(body.locator('table')).toBeVisible();
  await expect(body.locator('.hljs-keyword').first()).toBeVisible();
  await expect(body.locator('img').first()).toBeVisible();
  await expect(body.locator('.katex').first()).toBeVisible();
  await expect(body.locator('.mermaid-diagram svg')).toBeVisible({ timeout: 15000 });
  await expect(page).toHaveTitle('README.md — md-editor');
});

test('toggle to edit and back keeps edits', async ({ page }) => {
  await page.keyboard.press(`${mod}+e`);
  const editor = page.locator('#editor');
  await expect(editor).toBeVisible();
  await expect(page.locator('#toggle')).toHaveText('Preview');
  await editor.press(`${mod}+End`);
  await editor.pressSequentially('\n\n## Added heading\n');
  await expect(page).toHaveTitle('• README.md — md-editor');
  await page.keyboard.press(`${mod}+e`);
  await expect(page.locator('.markdown-body h2', { hasText: 'Added heading' })).toBeVisible();
  await expect(page.locator('#toggle')).toHaveText('Edit');
});

test('save clears dirty marker', async ({ page }) => {
  await page.locator('#toggle').click();
  await page.locator('#editor').press(`${mod}+End`);
  await page.locator('#editor').pressSequentially('x');
  await page.keyboard.press(`${mod}+s`);
  await expect(page).toHaveTitle('README.md — md-editor');
  const saved = await mock<{ path: string; contents: string }[]>(page, 'saved');
  expect(saved).toHaveLength(1);
  expect(saved[0].path).toBe('/sample/README.md');
  expect(saved[0].contents.endsWith('x')).toBe(true);
});

test('external link calls openUrl, not navigation', async ({ page }) => {
  await page.locator('.markdown-body a[href^="https://"]').first().click();
  expect(await mock<string[]>(page, 'openedUrls')).toEqual(['https://example.com']);
  await expect(page).toHaveURL('http://localhost:1420/');
});

test('link to another markdown file opens a window', async ({ page }) => {
  await page.locator('.markdown-body a[href="docs/other.md"]').click();
  expect(await mock<string[]>(page, 'openedWindows')).toEqual(['/sample/docs/other.md']);
});
