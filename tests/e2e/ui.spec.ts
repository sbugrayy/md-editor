import { expect, test, type Page } from '@playwright/test';

/** State the dev-only mock platform records on window.__mock. */
async function mock<T>(page: Page, key: string): Promise<T> {
  return page.evaluate((k) => (window as any).__mock[k], key);
}

const mod = 'ControlOrMeta';

const setMock = (page: Page, key: string, value: unknown) =>
  page.evaluate(([k, v]) => ((window as any).__mock[k as string] = v), [key, value] as const);

// The live editor (CodeMirror) is reached through the dev-only window.__mdTest hook.
const content = (page: Page) => page.locator('#editor .cm-content');
const edText = (page: Page) => page.evaluate(() => (window as any).__mdTest.editor.getText() as string);
const edSel = (page: Page) =>
  page.evaluate(() => {
    const r = (window as any).__mdTest.editor.view.state.selection.main;
    return [r.from, r.to] as [number, number];
  });
const edScrollTop = (page: Page) => page.evaluate(() => (window as any).__mdTest.editor.scrollTop() as number);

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
  await expect(page).toHaveTitle('README.md — Mdot');
});

test('toggle to edit and back keeps edits', async ({ page }) => {
  await page.keyboard.press(`${mod}+e`);
  await expect(page.locator('#editor')).toBeVisible();
  const editor = content(page);
  await expect(page.locator('#toggle')).toHaveText('Preview');
  await editor.press(`${mod}+End`);
  await editor.pressSequentially('\n\n## Added heading\n');
  await expect(page).toHaveTitle('• README.md — Mdot');
  await page.keyboard.press(`${mod}+e`);
  await expect(page.locator('.markdown-body h2', { hasText: 'Added heading' })).toBeVisible();
  await expect(page.locator('#toggle')).toHaveText('Edit');
});

test('save clears dirty marker', async ({ page }) => {
  await page.locator('#toggle').click();
  await content(page).press(`${mod}+End`);
  await content(page).pressSequentially('x');
  await page.keyboard.press(`${mod}+s`);
  await expect(page).toHaveTitle('README.md — Mdot');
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

test('link to another markdown file opens a new tab', async ({ page }) => {
  await page.locator('.markdown-body a[href="docs/other.md"]').click();
  await expect(page.locator('#tabbar [role=tab]')).toHaveCount(2);
  await expect(page.locator('#tabbar [role=tab][aria-selected=true] .tab-name')).toHaveText('other.md');
  expect(await mock<string[]>(page, 'openedWindows')).toEqual([]);
});

test.describe('edge cases', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?file=/sample/edge.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Edge cases');
  });

  test('broken diagram shows an inline error and leaves nothing else behind', async ({ page }) => {
    await expect(page.locator('.mermaid-error')).toBeVisible({ timeout: 15000 });
    await page.keyboard.press(`${mod}+e`);
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('.mermaid-error')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('body > [id^="dmermaid"], body > [id^="mermaid"]')).toHaveCount(0);
    await expect(page.locator('text=Syntax error in text')).toHaveCount(0);
  });

  test('in-page link to a heading named like a document property scrolls to it', async ({ page }) => {
    await page.locator('.markdown-body a[href="#scripts"]').click();
    await expect.poll(() => page.locator('#viewer').evaluate((v) => v.scrollTop)).toBeGreaterThan(500);
  });

  test('a link that cannot be opened shows an error', async ({ page }) => {
    await page.locator('.markdown-body a[href="https://fail.example/"]').click();
    await expect.poll(() => mock<string[]>(page, 'errors')).toHaveLength(1);
  });
});

test('reload keys, context menu and unload are blocked while edits are unsaved', async ({ page }) => {
  await page.keyboard.press(`${mod}+e`);
  await content(page).pressSequentially('unsaved');
  const prevented = await page.evaluate(() => {
    const fire = (target: EventTarget, ev: Event) => (target.dispatchEvent(ev), ev.defaultPrevented);
    const key = (k: string, ctrlKey = false) =>
      fire(window, new KeyboardEvent('keydown', { key: k, ctrlKey, cancelable: true, bubbles: true }));
    return {
      f5: key('F5'),
      ctrlR: key('r', true),
      contextMenu: fire(document.querySelector('.markdown-body')!, new MouseEvent('contextmenu', { cancelable: true, bubbles: true })),
      beforeUnload: fire(window, new Event('beforeunload', { cancelable: true })),
    };
  });
  expect(prevented).toEqual({ f5: true, ctrlR: true, contextMenu: true, beforeUnload: true });
  await expect(page).toHaveTitle('• README.md — Mdot');
});

test.describe('outline', () => {
  test('at the top of the page the first heading is active', async ({ page }) => {
    await expect(page.locator('#outline li.active')).toHaveText('Mdot sample');
  });

  test('outline lists headings and jumps to one', async ({ page }) => {
    const outline = page.locator('#outline');
    await expect(outline).toBeVisible();
    await expect(outline.locator('li')).toHaveCount(7);
    await outline.getByRole('button', { name: 'Diagram' }).click();
    await expect.poll(() => page.locator('#viewer').evaluate((v) => v.scrollTop)).toBeGreaterThan(0);
    await expect(outline.locator('li.active')).toHaveText('Diagram');
  });

  test('Ctrl+Shift+L hides and shows the outline, remembered after reload', async ({ page }) => {
    await page.keyboard.press(`${mod}+Shift+L`);
    await expect(page.locator('#outline')).toBeHidden();
    await page.reload();
    await expect(page.locator('.markdown-body h1')).toBeVisible();
    await expect(page.locator('#outline')).toBeHidden();
    await page.keyboard.press(`${mod}+Shift+L`);
    await expect(page.locator('#outline')).toBeVisible();
  });

  test('outline in edit mode moves the caret to the heading line', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
    await page.locator('#outline').getByRole('button', { name: 'Code' }).click();
    const [caret] = await edSel(page);
    expect(caret).toBe((await edText(page)).indexOf('## Code'));
  });
});

test.describe('find', () => {
  test('Ctrl+F finds and counts matches', async ({ page }) => {
    await page.keyboard.press(`${mod}+f`);
    const input = page.locator('#find-input');
    await expect(input).toBeFocused();
    await input.fill('markdown');
    const count = page.locator('#find-count');
    await expect(count).toHaveText(/^1 \/ \d+$/);
    const total = Number((await count.textContent())!.split('/ ')[1]);
    expect(total).toBeGreaterThanOrEqual(2);
    await expect(page.locator('mark.search-hit')).toHaveCount(total);
    await expect(page.locator('mark.search-hit.current')).toHaveCount(1);
    await input.press('Enter');
    await expect(count).toHaveText(`2 / ${total}`);
    await input.press('Shift+Enter');
    await expect(count).toHaveText(`1 / ${total}`);
    await input.press('Escape');
    await expect(page.locator('#findbar')).toBeHidden();
    await expect(page.locator('mark.search-hit')).toHaveCount(0);
  });

  test('shows no matches', async ({ page }) => {
    await page.keyboard.press(`${mod}+f`);
    await page.locator('#find-input').fill('zzzzqqq');
    await expect(page.locator('#find-count')).toHaveText('No matches');
  });

  test('find works in edit mode by selecting text', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
    await page.keyboard.press(`${mod}+f`);
    const input = page.locator('#find-input');
    await input.fill('Markdown');
    await expect.poll(async () => { const [a, b] = await edSel(page); return b - a; }).toBe(8);
    const first = await edSel(page);
    await input.press('Enter');
    const [second] = await edSel(page);
    expect(second).toBeGreaterThan(first[0]);
  });
});

test('copy button copies code', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const pre = page.locator('.markdown-body pre:has(code.hljs)').first();
  await pre.hover();
  const button = pre.locator('button.copy-code');
  await button.click();
  await expect(button).toHaveText('Copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('export function greet');
  await expect(button).toHaveText('Copy', { timeout: 3000 });
});

test('Ctrl+= enlarges text and Ctrl+0 resets', async ({ page }) => {
  const size = () => page.locator('.markdown-body').evaluate((el) => getComputedStyle(el).fontSize);
  expect(await size()).toBe('16px');
  await page.keyboard.press(`${mod}+=`);
  await expect.poll(size).toBe('17.6px');
  await page.reload();
  await expect(page.locator('.markdown-body h1')).toBeVisible();
  await expect.poll(size).toBe('17.6px');
  await page.keyboard.press(`${mod}+0`);
  await expect.poll(size).toBe('16px');
});

test('welcome screen lists recently opened files', async ({ page }) => {
  await page.goto('/?welcome');
  await expect(page.locator('#welcome')).toBeVisible();
  const item = page.locator('#recent li button', { hasText: 'README.md' });
  await expect(item).toBeVisible();
  await expect(item.locator('.dir')).toHaveText('/sample');
  await item.click();
  await expect(page.locator('.markdown-body h1')).toBeVisible();
});

test('welcome screen links open the issue form and the project page', async ({ page }) => {
  await page.goto('/?welcome');
  await page.locator('#link-issues').click();
  await page.locator('#link-project').click();
  expect(await mock<string[]>(page, 'openedUrls')).toEqual([
    'https://github.com/sbugrayy/mdot/issues/new/choose',
    'https://github.com/sbugrayy/mdot',
  ]);
});

test.describe('external changes', () => {
  test('clean document reloads after an external change', async ({ page }) => {
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', '# Changed outside\n\nNew text.\n'));
    await expect(page.locator('.markdown-body h1')).toHaveText('Changed outside', { timeout: 4000 });
    await expect(page).toHaveTitle('README.md — Mdot');
    expect(await mock<string[]>(page, 'reloadAsked')).toEqual([]);
  });

  test('dirty document asks before reloading and keeps edits on "keep"', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('MINE');
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', '# Theirs\n'));
    await expect.poll(() => mock<string[]>(page, 'reloadAsked'), { timeout: 4000 }).toEqual(['README.md']);
    await expect.poll(() => edText(page)).toMatch(/MINE$/);
    await expect(page).toHaveTitle('• README.md — Mdot');
  });

  test('saving does not count as an outside change', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('x');
    await page.keyboard.press(`${mod}+s`);
    await content(page).pressSequentially('y');
    await page.waitForTimeout(2500);
    expect(await mock<string[]>(page, 'reloadAsked')).toEqual([]);
    await expect.poll(() => edText(page)).toMatch(/xy$/);
  });
});

test.describe('review fixes', () => {
  test('typing while an outside change is being read is not lost', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await setMock(page, 'readDelayMs', 1500);
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', '# Theirs\n'));
    await page.waitForTimeout(2300); // the 2 s poll has started reading
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('MINE');
    await page.waitForTimeout(1500);
    await expect.poll(() => edText(page)).toMatch(/MINE$/);
    expect(await mock<string[]>(page, 'reloadAsked')).toEqual(['README.md']);
  });

  test('a change made while the file is being opened is noticed', async ({ page }) => {
    await page.goto('/?welcome');
    await setMock(page, 'readDelayMs', 600);
    await page.locator('#recent button', { hasText: 'README.md' }).click();
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', '# Newer\n'));
    await expect(page.locator('.markdown-body h1')).toHaveText('Newer', { timeout: 5000 });
  });

  test('find in edit mode stays correct after typing and shows the match', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await page.keyboard.press(`${mod}+f`);
    await page.locator('#find-input').fill('Markdown');
    await expect(page.locator('#find-count')).toHaveText(/^1 \//);
    await expect(page.locator('#editor .cm-selectionBackground').first()).toBeVisible();
    await content(page).press(`${mod}+Home`);
    await content(page).pressSequentially('xyz ');
    await page.locator('#find-input').press('Enter');
    const [a, b] = await edSel(page);
    expect((await edText(page)).slice(a, b).toLowerCase()).toBe('markdown');
  });

  test('outline click in edit mode reaches headings below long wrapped paragraphs', async ({ page }) => {
    await page.goto('/?file=/sample/long.md');
    await expect(page.locator('.markdown-body h2').first()).toHaveText('Section 1');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.locator('#outline').getByRole('button', { name: 'Section 10' }).click();
    await expect.poll(() => edScrollTop(page)).toBeGreaterThan(2500);
    await expect(page.locator('#outline li.active')).toHaveText('Section 10');
  });

  test('selecting across a code block does not copy the Copy label', async ({ page }) => {
    const text = await page.evaluate(() => {
      const sel = getSelection()!;
      sel.selectAllChildren(document.querySelector('.markdown-body')!);
      return sel.toString();
    });
    expect(text).toContain('export function greet');
    expect(text).not.toMatch(/\nCopy\n/);
  });

  test('Ctrl+Shift+L on the welcome screen does nothing', async ({ page }) => {
    await page.goto('/?welcome');
    await page.keyboard.press(`${mod}+Shift+L`);
    await page.locator('#recent button', { hasText: 'README.md' }).click();
    await expect(page.locator('#outline')).toBeVisible();
  });

  test("one window's settings do not drop files another window opened", async ({ page, context }) => {
    const other = await context.newPage();
    await other.goto('/?file=/sample/edge.md');
    await expect(other.locator('.markdown-body h1')).toHaveText('Edge cases');
    await page.keyboard.press(`${mod}+=`);
    const recent = await page.evaluate(() => JSON.parse(localStorage.getItem('mdot.prefs')!).recent);
    expect(recent).toContain('/sample/edge.md');
    expect(recent).toContain('/sample/README.md');
  });
});

test.describe('update notice', () => {
  const newer = {
    tag_name: 'v9.9.9',
    html_url: 'https://github.com/sbugrayy/mdot/releases/tag/v9.9.9',
    draft: false,
    prerelease: false,
  };
  const withRelease = async (page: Page, release: unknown) => {
    await page.addInitScript((r) => {
      // Start each test from a clean state, once (a reload keeps what the test did).
      if (!sessionStorage.getItem('prefs-cleared')) {
        localStorage.removeItem('mdot.prefs');
        sessionStorage.setItem('prefs-cleared', '1');
      }
      localStorage.setItem('mock.latestRelease', JSON.stringify(r));
    }, release);
    await page.goto('/');
    await expect(page.locator('.markdown-body h1')).toBeVisible();
  };

  test('shows the update bar for a newer release and opens its page', async ({ page }) => {
    await withRelease(page, newer);
    const bar = page.locator('#update-bar');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('9.9.9');
    await page.locator('#update-download').click();
    await expect(bar).toBeHidden();
    expect(await mock<string[]>(page, 'openedUrls')).toEqual([newer.html_url]);
  });

  test('Later hides it and it stays hidden after reload', async ({ page }) => {
    await withRelease(page, newer);
    await page.locator('#update-later').click();
    await expect(page.locator('#update-bar')).toBeHidden();
    await page.reload();
    await expect(page.locator('.markdown-body h1')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator('#update-bar')).toBeHidden();
  });

  test('no bar when already up to date', async ({ page }) => {
    await withRelease(page, { ...newer, tag_name: 'v0.3.0' });
    await page.waitForTimeout(300);
    await expect(page.locator('#update-bar')).toBeHidden();
  });
});

test.describe('outline size', () => {
  const width = (page: Page) => page.locator('#outline').evaluate((el) => Math.round(el.getBoundingClientRect().width));

  test('dragging the divider resizes the outline and it is remembered', async ({ page }) => {
    expect(await width(page)).toBe(240);
    const box = (await page.locator('#outline-resizer').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 100, box.y + 200, { steps: 5 });
    await page.mouse.up();
    expect(Math.abs((await width(page)) - 340)).toBeLessThanOrEqual(3);
    await page.reload();
    await expect(page.locator('.markdown-body h1')).toBeVisible();
    expect(Math.abs((await width(page)) - 340)).toBeLessThanOrEqual(3);
    await page.locator('#outline-resizer').dblclick();
    expect(await width(page)).toBe(240);
  });

  test('zoom also scales the outline', async ({ page }) => {
    const size = () => page.locator('#outline li.lvl-2 button').first().evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size()).toBe('13px');
    await page.keyboard.press(`${mod}+=`);
    await expect.poll(size).toBe('14.3px');
  });
});

test.describe('edit position', () => {
  const topLineText = (page: Page) =>
    page.evaluate(() => {
      const ed = (window as any).__mdTest.editor;
      return (ed.getText() as string).split('\n')[ed.lineAtTop() as number];
    });
  const caretLineText = async (page: Page) => {
    const [from] = await edSel(page);
    const text = await edText(page);
    return text.split('\n')[text.slice(0, from).split('\n').length - 1];
  };

  const openLong = async (page: Page) => {
    await page.goto('/?file=/sample/long.md');
    await expect(page.locator('.markdown-body h2').first()).toHaveText('Section 1');
  };

  test('switching to edit keeps the section on screen', async ({ page }) => {
    await openLong(page);
    await page.locator('.markdown-body h2', { hasText: 'Section 6' }).evaluate((h) => h.scrollIntoView({ block: 'start' }));
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect.poll(() => topLineText(page)).toBe('## Section 6');
    expect(await caretLineText(page)).toBe('## Section 6');
  });

  test('top of document maps to top of editor', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect.poll(() => edScrollTop(page)).toBe(0);
  });

  test('switching back keeps the position', async ({ page }) => {
    await openLong(page);
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.locator('#outline').getByRole('button', { name: 'Section 8' }).click();
    await expect.poll(() => topLineText(page)).toBe('## Section 8');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#viewer')).toBeVisible();
    const offset = await page.evaluate(() => {
      const h = [...document.querySelectorAll('.markdown-body h2')].find((e) => e.textContent === 'Section 8')!;
      return h.getBoundingClientRect().top - document.querySelector('#viewer')!.getBoundingClientRect().top;
    });
    expect(Math.abs(offset)).toBeLessThanOrEqual(40);
  });
});

test.describe('review fixes: positions and update bar', () => {

  test('reading at the bottom opens the editor at the bottom', async ({ page }) => {
    await page.goto('/?file=/sample/list.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Doc');
    await page.locator('#viewer').evaluate((v) => (v.scrollTop = v.scrollHeight));
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect.poll(() => page.locator('#editor .cm-scroller').evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop)).toBeLessThanOrEqual(2);
  });

  test('editing at the bottom returns to the bottom of the reading view', async ({ page }) => {
    await page.goto('/?file=/sample/list.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Doc');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.locator('#editor .cm-scroller').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await page.waitForTimeout(100);
    await page.locator('#editor .cm-scroller').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#viewer')).toBeVisible();
    await expect.poll(() => page.locator('#viewer').evaluate((v) => v.scrollHeight - v.clientHeight - v.scrollTop)).toBeLessThanOrEqual(2);
  });

  test('the middle of a long code block maps to the middle of the code', async ({ page }) => {
    await page.goto('/?file=/sample/code.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Code');
    await page.locator('#viewer').evaluate((v) => {
      const pre = v.querySelector('pre')!;
      v.scrollTop += pre.getBoundingClientRect().top - v.getBoundingClientRect().top + pre.getBoundingClientRect().height / 2;
    });
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect
      .poll(async () => {
        const top = await page.evaluate(() => {
          const ed = (window as any).__mdTest.editor;
          return (ed.getText() as string).split('\n')[ed.lineAtTop() as number];
        });
        return Math.abs(Number(/^line(\d+)/.exec(top)?.[1] ?? -1) - 150);
      })
      .toBeLessThanOrEqual(25);
  });

  test('the top line is not hidden under the toolbar after switching', async ({ page }) => {
    await page.goto('/?file=/sample/long.md');
    await expect(page.locator('.markdown-body h2').first()).toHaveText('Section 1');
    await page.locator('.markdown-body h2', { hasText: 'Section 6' }).evaluate((h) => h.scrollIntoView({ block: 'start' }));
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const ed = (window as any).__mdTest.editor;
          const line = (ed.getText() as string).split('\n').indexOf('## Section 6');
          return ed.lineTops([line])[0] - ed.scrollTop();
        }),
      )
      .toBeGreaterThanOrEqual(16);
  });

  test('Download also hides the bar in new windows for a day', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('prefs-cleared')) {
        localStorage.removeItem('mdot.prefs');
        sessionStorage.setItem('prefs-cleared', '1');
      }
      localStorage.setItem('mock.latestRelease', JSON.stringify({ tag_name: 'v9.9.9', html_url: 'https://github.com/sbugrayy/mdot/releases/tag/v9.9.9', draft: false, prerelease: false }));
    });
    await page.goto('/');
    await page.locator('#update-download').click();
    await page.reload();
    await expect(page.locator('.markdown-body h1')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator('#update-bar')).toBeHidden();
  });

  test('Later in one window hides the bar in the others', async ({ page, context }) => {
    await context.addInitScript(() => {
      if (!sessionStorage.getItem('prefs-cleared')) {
        localStorage.removeItem('mdot.prefs');
        sessionStorage.setItem('prefs-cleared', '1');
      }
      localStorage.setItem('mock.latestRelease', JSON.stringify({ tag_name: 'v9.9.9', html_url: 'https://github.com/sbugrayy/mdot/releases/tag/v9.9.9', draft: false, prerelease: false }));
    });
    await page.goto('/');
    await expect(page.locator('#update-bar')).toBeVisible();
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.locator('#update-bar')).toBeVisible();
    await page.locator('#update-later').click();
    await expect(other.locator('#update-bar')).toBeHidden();
  });

  test('the divider ignores right clicks and works with arrow keys', async ({ page }) => {
    const width = () => page.locator('#outline').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const box = (await page.locator('#outline-resizer').boundingBox())!;
    await page.mouse.move(box.x + 3, box.y + 200);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(box.x + 103, box.y + 200, { steps: 4 });
    await page.mouse.up({ button: 'right' });
    expect(await width()).toBe(240);
    await page.locator('#outline-resizer').focus();
    await page.keyboard.press('ArrowRight');
    expect(await width()).toBe(256);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await width()).toBe(224);
  });
});

test.describe('live editor widgets', () => {
  test.beforeEach(async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
  });

  test('editor shows rendered table, math and diagram', async ({ page }) => {
    await expect(page.locator('#editor .cm-table-widget table')).toBeVisible();
    // The editor only draws what is on screen: scroll down to the math and the diagram.
    await page.evaluate(() => (window as any).__mdTest.editor.scrollToBottom());
    await expect(page.locator('#editor .cm-math-widget .katex').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#editor .cm-mermaid-widget svg')).toBeVisible({ timeout: 15000 });
  });

  test('clicking a task box toggles [ ] in the text', async ({ page }) => {
    await page.locator('#editor .cm-task-box').nth(1).click();
    await expect.poll(() => edText(page)).toContain('- [x] Take over the world');
    await expect(page).toHaveTitle('• README.md — Mdot');
  });

  test('clicking a rendered table shows its Markdown for editing', async ({ page }) => {
    await page.locator('#editor .cm-table-widget').click();
    await expect(page.locator('#editor .cm-table-widget')).toHaveCount(0);
    await expect(content(page)).toContainText('| Feature | Supported |');
  });
});

test('a rendered table in the editor is one table without gaps', async ({ page }) => {
  await page.keyboard.press(`${mod}+e`);
  await expect(page.locator('#editor .cm-table-widget table')).toBeVisible();
  const gap = await page.evaluate(() => {
    const t = document.querySelector('#editor .cm-table-widget table')!;
    const head = t.querySelector('thead')!.getBoundingClientRect();
    const body = t.querySelector('tbody')!.getBoundingClientRect();
    return body.top - head.bottom;
  });
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);
});

test.describe('formatting and source view', () => {
  test.beforeEach(async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
  });

  test('Ctrl+B in the editor makes text bold and does not toggle the outline', async ({ page }) => {
    await page.evaluate(() => {
      const ed = (window as any).__mdTest.editor;
      const at = (ed.getText() as string).indexOf('Take over');
      ed.select(at, at + 4);
    });
    await page.keyboard.press(`${mod}+b`);
    await expect.poll(() => edText(page)).toContain('**Take** over the world');
    await expect(page.locator('#outline')).toBeVisible();
  });

  test('Ctrl+/ shows the raw marks and back', async ({ page }) => {
    const source = page.locator('#source');
    await expect(source).toBeVisible();
    await expect(source).toHaveText('Source');
    await expect(page.locator('#editor .cm-editor.cm-live')).toHaveCount(1);
    await content(page).press(`${mod}+/`);
    await expect(page.locator('#editor .cm-editor.cm-live')).toHaveCount(0);
    await expect(content(page)).toContainText('## Table');
    await expect(source).toHaveAttribute('aria-pressed', 'true');
    await source.click();
    await expect(page.locator('#editor .cm-editor.cm-live')).toHaveCount(1);
    await expect(source).toHaveAttribute('aria-pressed', 'false');
  });

  test('the source button is only shown while editing', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#viewer')).toBeVisible();
    await expect(page.locator('#source')).toBeHidden();
  });
});

test.describe('live editor review fixes', () => {
  const open = async (page: Page, file: string) => {
    await page.goto(`/?file=/sample/${file}`);
    await expect(page.locator('.markdown-body h1, .markdown-body h2').first()).toBeVisible();
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
  };
  const caretLine = (page: Page) =>
    page.evaluate(() => {
      const v = (window as any).__mdTest.editor.view;
      return v.state.doc.lineAt(v.state.selection.main.head).text as string;
    });

  test('clicks land on the clicked line in a short document, also after zooming', async ({ page }) => {
    await open(page, 'short.md');
    await page.waitForTimeout(300);
    await content(page).getByText('other', { exact: true }).click();
    expect(await caretLine(page)).toBe('other');
    await page.keyboard.press(`${mod}+=`);
    await page.waitForTimeout(300);
    await content(page).getByText('last line').click();
    expect(await caretLine(page)).toBe('last line');
  });

  test('pressing Ctrl+E twice quickly makes one editor', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await page.keyboard.press(`${mod}+e`);
    await page.waitForTimeout(800);
    expect(await page.locator('.cm-editor').count()).toBeLessThanOrEqual(1);
  });

  test('a large document is styled to the end without clicking', async ({ page }) => {
    await open(page, 'big.md');
    await page.evaluate(() => (window as any).__mdTest.editor.scrollToBottom());
    await expect(page.locator('#editor .cm-h2', { hasText: 'Heading 999' })).toBeVisible({ timeout: 8000 });
  });

  test('a link inside a rendered table does not navigate the window', async ({ page }) => {
    await open(page, 'table-link.md');
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('x');
    await page.locator('#editor .cm-table-widget a', { hasText: 'other' }).click();
    await page.waitForTimeout(300);
    expect(page.url()).toContain('table-link.md');
    await expect(page).toHaveTitle(/^• /);
  });

  test('Ctrl+click on a link in a rendered table opens it', async ({ page }) => {
    await open(page, 'table-link.md');
    await page.locator('#editor .cm-table-widget a', { hasText: 'other' }).click({ modifiers: ['ControlOrMeta'] });
    await expect(page.locator('#tabbar [role=tab][aria-selected=true] .tab-name')).toHaveText('other.md');
  });

  test('undo still works after previewing and editing again', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('ZZZ');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#viewer')).toBeVisible();
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
    await content(page).press(`${mod}+z`);
    await expect.poll(() => edText(page)).not.toContain('ZZZ');
  });

  test('task boxes in the editor are not keyboard-focusable', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor .cm-task-box').first()).toBeVisible();
    expect(await page.locator('#editor .cm-task-box').first().evaluate((b) => (b as HTMLInputElement).tabIndex)).toBe(-1);
  });

  test('the outline follows the scroll in a long document', async ({ page }) => {
    await open(page, 'big.md');
    await page.evaluate(() => (window as any).__mdTest.editor.scrollToLine(3600, {}));
    await page.waitForTimeout(600);
    await page.evaluate(() => (window as any).__mdTest.editor.scrollToLine(3600, {}));
    await page.waitForTimeout(600);
    const top = await page.evaluate(() => {
      const ed = (window as any).__mdTest.editor;
      const lines = (ed.getText() as string).split('\n');
      for (let i = ed.lineAtTop(); i >= 0; i--) if (lines[i].startsWith('## ')) return lines[i].slice(3);
      return '';
    });
    // The active entry is the last heading in the top 30% of the view: the top one or a few below.
    const n = Number(top.replace('Heading ', ''));
    await expect
      .poll(async () => Number(((await page.locator('#outline li.active').textContent()) ?? '').replace('Heading ', '')) - n)
      .toBeGreaterThanOrEqual(0);
    const active = Number(((await page.locator('#outline li.active').textContent()) ?? '').replace('Heading ', ''));
    expect(active - n).toBeLessThanOrEqual(4);
  });

  test('find in edit mode is right after the file changes on disk', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(content(page)).toBeVisible();
    await page.keyboard.press(`${mod}+f`);
    await page.locator('#find-input').fill('needle');
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', 'xxxxxxxxxx needle\n\nyy needle\n'));
    await expect.poll(() => edText(page)).toContain('xxxxxxxxxx');
    await page.locator('#find-input').press('Enter');
    const [a, b] = await edSel(page);
    expect((await edText(page)).slice(a, b)).toBe('needle');
  });
});

test.describe('Mdot design: welcome, chrome and settings', () => {
  const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

  test('welcome screen has the brand, a drop zone and both ways to start', async ({ page }) => {
    await page.goto('/?welcome');
    await expect(page.locator('.wl-name')).toHaveText('Mdot');
    await expect(page.locator('#wl-title')).toBeVisible();
    await expect(page.locator('#dropzone')).toBeVisible();
    await expect(page.locator('#open')).toHaveText('Open a Markdown file');
    await expect(page.locator('#new-doc')).toHaveText('New document');
    await expect(page.locator('#topbar')).toBeHidden();
    await expect(page.locator('#statusbar')).toBeHidden();
  });

  test('dragging a file over the window changes the drop zone, and it resets', async ({ page }) => {
    await page.goto('/?welcome');
    const zone = page.locator('#dropzone');
    const before = await zone.evaluate((el) => getComputedStyle(el).borderTopStyle);
    expect(before).toBe('dashed');
    await page.evaluate(() => (window as any).__mock.dragOver(true));
    await expect(zone).toHaveCSS('border-top-style', 'solid');
    await expect(page.locator('#drop-overlay')).toBeHidden(); // the zone itself shows it on the welcome screen
    await page.evaluate(() => (window as any).__mock.dragOver(false));
    await expect(zone).toHaveCSS('border-top-style', 'dashed');
  });

  test('dragging over an open document shows a full-window drop notice', async ({ page }) => {
    await page.evaluate(() => (window as any).__mock.dragOver(true));
    await expect(page.locator('#drop-overlay')).toBeVisible();
    await expect(page.locator('#drop-overlay')).toContainText('Drop to open');
    await page.evaluate(() => (window as any).__mock.dragOver(false));
    await expect(page.locator('#drop-overlay')).toBeHidden();
  });

  test('New document creates a file and opens it for typing', async ({ page }) => {
    await page.goto('/?welcome');
    await page.locator('#new-doc').click();
    await expect(content(page)).toBeVisible();
    await expect(page.locator('#doc-name')).toHaveText('Untitled.md');
    await expect(page.locator('#status-words')).toHaveText('0 words');
    await page.keyboard.type('Hello brave new world');
    await expect(page.locator('#status-words')).toHaveText('4 words');
    await expect(page.locator('#status-save')).toHaveAttribute('data-state', 'unsaved');
    await page.keyboard.press(`${mod}+s`);
    await expect(page.locator('#status-save')).toHaveAttribute('data-state', 'saved');
    const saved = await mock<{ path: string; contents: string }[]>(page, 'saved');
    expect(saved[saved.length - 1]).toEqual({
      path: '/sample/Untitled.md',
      contents: 'Hello brave new world',
    });
  });

  test('cancelling the new-document dialog changes nothing', async ({ page }) => {
    await page.goto('/?welcome');
    await page.evaluate(() => ((window as any).__mock.createAnswer = null));
    await page.locator('#new-doc').click();
    await expect(page.locator('#welcome')).toBeVisible();
  });

  test('top bar shows the file, a dirty dot, and the status bar the counts', async ({ page }) => {
    await expect(page.locator('#topbar')).toBeVisible();
    await expect(page.locator('#doc-name')).toHaveText('README.md');
    await expect(page.locator('#dirty-dot')).toBeHidden();
    await expect(page.locator('#status-save')).toHaveText('Saved');
    await expect(page.locator('#status-type')).toHaveText('.md');
    await expect(page.locator('#status-words')).toContainText(/\d+ words/);
    await expect(page.locator('#status-lines')).toContainText(/\d+ lines/);
    await page.keyboard.press(`${mod}+e`);
    await content(page).click();
    await page.keyboard.type('x');
    await expect(page.locator('#dirty-dot')).toBeVisible();
    await expect(page.locator('#status-save')).toHaveText('Unsaved changes');
  });

  test('the formatting toolbar appears only while editing and formats the selection', async ({ page }) => {
    await expect(page.locator('#toolbar')).toBeHidden();
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#toolbar')).toBeVisible();
    await expect(page.locator('#toolbar [data-cmd]')).toHaveCount(11);
    await page.evaluate(() => {
      const ed = (window as any).__mdTest.editor;
      ed.view.dispatch({ changes: { from: 0, to: ed.view.state.doc.length, insert: 'one\ntwo' }, selection: { anchor: 0, head: 3 } });
    });
    await page.locator('[data-cmd="bold"]').click();
    await expect.poll(() => edText(page)).toBe('**one**\ntwo');
    await page.locator('[data-cmd="quote"]').click();
    await expect.poll(() => edText(page)).toBe('> **one**\ntwo');
    await page.locator('[data-cmd="table"]').click();
    await expect.poll(() => edText(page)).toContain('| Column 1 | Column 2 |');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#toolbar')).toBeHidden();
  });

  test('the source view shows line numbers', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor .cm-lineNumbers')).toHaveCount(0);
    await page.locator('#source').click();
    await expect(page.locator('#editor .cm-lineNumbers')).toBeVisible();
  });

  test('settings: theme choice applies at once and is remembered', async ({ page }) => {
    await page.locator('#settings-btn').click();
    await expect(page.locator('#settings-panel')).toBeVisible();
    await page.locator('[data-theme-pref="dark"]').click();
    expect(await theme(page)).toBe('dark');
    await expect(page.locator('[data-theme-pref="dark"]')).toHaveAttribute('aria-checked', 'true');
    const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(dark).toBe('rgb(13, 17, 23)');
    await page.locator('[data-theme-pref="light"]').click();
    expect(await theme(page)).toBe('light');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.reload();
    expect(await theme(page)).toBe('light');
  });

  test('settings: text size stepper, Escape closes and returns focus', async ({ page }) => {
    const btn = page.locator('#settings-btn');
    await btn.click();
    await expect(page.locator('#zoom-value')).toHaveText('100%');
    await page.locator('#zoom-in').click();
    await expect(page.locator('#zoom-value')).toHaveText('110%');
    await page.keyboard.press('Escape');
    await expect(page.locator('#settings-panel')).toBeHidden();
    await expect(btn).toBeFocused();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
  });

  test('clicking elsewhere closes the settings panel', async ({ page }) => {
    await page.locator('#settings-btn').click();
    await expect(page.locator('#settings-panel')).toBeVisible();
    await page.locator('.markdown-body h1').click();
    await expect(page.locator('#settings-panel')).toBeHidden();
  });

  test('the layout fits a narrow window without horizontal scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 700 });
    await page.keyboard.press(`${mod}+e`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.goto('/?welcome');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test.describe('tabs', () => {
  const tabNames = (page: Page) => page.locator('#tabbar [role=tab] .tab-name').allTextContents();
  const activeTab = (page: Page) => page.locator('#tabbar [role=tab][aria-selected=true] .tab-name');
  const loadFile = (page: Page, path: string) => page.evaluate((p) => (window as any).__mock.loadFile(p), path);

  test('opening files adds tabs; the same file again shows its tab', async ({ page }) => {
    expect(await tabNames(page)).toEqual(['README.md']);
    await loadFile(page, '/sample/third.md');
    await expect(activeTab(page)).toHaveText('third.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Third');
    await loadFile(page, '/sample/README.md');
    await expect(activeTab(page)).toHaveText('README.md');
    expect(await tabNames(page)).toEqual(['README.md', 'third.md']);
  });

  test('dropping several files opens all of them', async ({ page }) => {
    await page.evaluate(() => (window as any).__mock.dropFiles(['/sample/third.md', '/sample/docs/other.md', '/sample/notes.txt']));
    await expect(page.locator('#tabbar [role=tab]')).toHaveCount(3);
    await expect(activeTab(page)).toHaveText('other.md');
  });

  test('switching tabs keeps unsaved text and undo history', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).press(`${mod}+End`);
    await content(page).pressSequentially('ZZZ');
    await loadFile(page, '/sample/third.md');
    await expect(activeTab(page)).toHaveText('third.md');
    await page.locator('#tabbar [role=tab]', { hasText: 'README.md' }).click();
    await expect(content(page)).toBeVisible();
    await expect.poll(() => edText(page)).toContain('ZZZ');
    await expect(page.locator('#tabbar [role=tab]', { hasText: 'README.md' }).locator('.tab-dot')).toBeVisible();
    await content(page).press(`${mod}+z`);
    await expect.poll(() => edText(page)).not.toContain('ZZZ');
  });

  test('each tab keeps its own mode and scroll', async ({ page }) => {
    await page.goto('/?file=/sample/long.md');
    await expect(page.locator('.markdown-body h2').first()).toHaveText('Section 1');
    await page.locator('#viewer').evaluate((el) => (el.scrollTop = 1200));
    await loadFile(page, '/sample/third.md');
    await expect(page.locator('.markdown-body h1')).toHaveText('Third');
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.keyboard.press(`${mod}+1`);
    await expect(page.locator('#viewer')).toBeVisible();
    await expect.poll(() => page.locator('#viewer').evaluate((el) => el.scrollTop)).toBeGreaterThan(1000);
    await page.keyboard.press(`${mod}+2`);
    await expect(page.locator('#editor')).toBeVisible();
  });

  test('Ctrl+Tab and Ctrl+Shift+Tab cycle through the tabs', async ({ page }) => {
    await loadFile(page, '/sample/third.md');
    await expect(activeTab(page)).toHaveText('third.md');
    await page.keyboard.press('Control+Tab');
    await expect(activeTab(page)).toHaveText('README.md');
    await page.keyboard.press('Control+Shift+Tab');
    await expect(activeTab(page)).toHaveText('third.md');
  });

  test('closing a clean tab selects its neighbour; Ctrl+W on the last tab shows the welcome screen', async ({ page }) => {
    await loadFile(page, '/sample/third.md');
    await expect(activeTab(page)).toHaveText('third.md');
    await page.keyboard.press(`${mod}+w`);
    await expect(activeTab(page)).toHaveText('README.md');
    await page.keyboard.press(`${mod}+w`);
    await expect(page.locator('#welcome')).toBeVisible();
    await expect(page.locator('#tabbar')).toBeHidden();
    expect(await mock<number>(page, 'closeWindowCalls')).toBe(0);
    await page.keyboard.press(`${mod}+w`);
    expect(await mock<number>(page, 'closeWindowCalls')).toBe(1);
  });

  test('Ctrl+Shift+W closes the window', async ({ page }) => {
    await page.keyboard.press(`${mod}+Shift+w`);
    expect(await mock<number>(page, 'closeWindowCalls')).toBe(1);
  });

  test('closing a changed tab asks first, and cancel keeps it', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).pressSequentially('x');
    await setMock(page, 'unsavedAnswer', 'cancel');
    await page.locator('#tabbar [role=tab] .tab-close').click();
    await expect(page.locator('#tabbar [role=tab]')).toHaveCount(1);
    expect(await mock<string[]>(page, 'unsavedAsked')).toEqual(['README.md']);
    await setMock(page, 'unsavedAnswer', 'discard');
    await page.locator('#tabbar [role=tab] .tab-close').click();
    await expect(page.locator('#welcome')).toBeVisible();
  });

  test('closing the window asks about every changed tab', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).pressSequentially('x');
    await loadFile(page, '/sample/third.md');
    await page.keyboard.press(`${mod}+e`);
    await content(page).pressSequentially('y');
    await setMock(page, 'unsavedAnswer', 'discard');
    expect(await page.evaluate(() => (window as any).__mock.requestClose())).toBe(true);
    expect(await mock<string[]>(page, 'unsavedAsked')).toEqual(['README.md', 'third.md']);
    await page.evaluate(() => ((window as any).__mock.unsavedAsked.length = 0));
    await setMock(page, 'unsavedAnswer', 'cancel');
    expect(await page.evaluate(() => (window as any).__mock.requestClose())).toBe(false);
  });

  test('an outside change reloads only its own tab', async ({ page }) => {
    await loadFile(page, '/sample/third.md');
    await expect(activeTab(page)).toHaveText('third.md');
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/README.md', '# Changed\n'));
    await page.evaluate(() => (window as any).__mock.writeExternally('/sample/third.md', '# Third new\n'));
    await expect(page.locator('.markdown-body h1')).toHaveText('Third new', { timeout: 5000 });
    await page.locator('#tabbar [role=tab]', { hasText: 'README.md' }).click();
    await expect(page.locator('.markdown-body h1')).toHaveText('Changed', { timeout: 5000 });
  });

  test('tab names are text, not HTML', async ({ page }) => {
    expect(await page.locator('#tabbar b').count()).toBe(0);
  });
});

test.describe('menu bar', () => {
  const title = (page: Page, name: string) => page.locator('#menubar .menu-title', { hasText: name });
  const item = (page: Page, name: string) => page.locator('.menu-popup [role^=menuitem]', { hasText: name }).first();

  test('has File, Edit, View and Help, also on the welcome screen', async ({ page }) => {
    await expect(page.locator('#menubar .menu-title')).toHaveText(['File', 'Edit', 'View', 'Help']);
    await page.goto('/?welcome');
    await expect(page.locator('#menubar .menu-title')).toHaveCount(4);
    await title(page, 'File').click();
    await expect(item(page, 'Save')).toHaveAttribute('aria-disabled', 'true');
    await expect(item(page, 'New document')).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('keyboard: open with Alt+F, move with arrows, run with Enter', async ({ page }) => {
    await page.keyboard.press('Alt+f');
    await expect(page.locator('.menu-popup')).toBeVisible();
    await expect(item(page, 'New document')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu-popup')).toBeHidden();
    await title(page, 'View').focus();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Preview').or(item(page, 'Edit'))).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#editor')).toBeVisible();
  });

  test('File > Recent files opens a file in a new tab', async ({ page }) => {
    await loadRecent(page);
    await title(page, 'File').click();
    await item(page, 'Recent files').hover();
    await page.locator('.menu-sub [role=menuitem]', { hasText: 'third.md' }).click();
    await expect(page.locator('#tabbar [role=tab][aria-selected=true] .tab-name')).toHaveText('third.md');
  });

  test('View > Dark theme and Help > About', async ({ page }) => {
    await title(page, 'View').click();
    await item(page, 'Theme').hover();
    await page.locator('.menu-sub [role=menuitemcheckbox]', { hasText: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await title(page, 'Help').click();
    await item(page, 'About Mdot').click();
    await expect(page.locator('#about')).toBeVisible();
    await expect(page.locator('#about-version')).toContainText('Version');
    await page.keyboard.press('Escape');
    await expect(page.locator('#about')).toBeHidden();
  });

  test('Edit menu: undo and select all work in the editor, copy is available when reading', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await content(page).pressSequentially('QQQ');
    await title(page, 'Edit').click();
    await item(page, 'Undo').click();
    await expect.poll(() => edText(page)).not.toContain('QQQ');
    await title(page, 'Edit').click();
    await item(page, 'Select all').click();
    const [a, b] = await edSel(page);
    expect(b - a).toBe((await edText(page)).length);
    await page.keyboard.press(`${mod}+e`);
    await title(page, 'Edit').click();
    await expect(item(page, 'Undo')).toHaveAttribute('aria-disabled', 'true');
    await expect(item(page, 'Copy')).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('a click outside closes the menu', async ({ page }) => {
    await title(page, 'File').click();
    await expect(page.locator('.menu-popup')).toBeVisible();
    await page.locator('.markdown-body h1').click();
    await expect(page.locator('.menu-popup')).toBeHidden();
  });

  test('Help > Check for updates says when up to date', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('mock.latestRelease', JSON.stringify({ tag_name: 'v0.3.0', draft: false, prerelease: false, html_url: 'https://github.com/sbugrayy/mdot/releases/tag/v0.3.0' })));
    await title(page, 'Help').click();
    await item(page, 'Check for updates').click();
    await expect(page.locator('#toast')).toHaveText('Mdot is up to date.');
  });
});

async function loadRecent(page: Page): Promise<void> {
  await page.evaluate(() => (window as any).__mock.loadFile('/sample/third.md'));
  await expect(page.locator('#tabbar [role=tab]')).toHaveCount(2);
  await page.locator('#tabbar [role=tab]', { hasText: 'README.md' }).click();
}

test.describe('split view', () => {
  const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;

  test('Ctrl+\\ shows source and preview side by side, and typing updates the preview', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect(page.locator('#viewer')).toBeVisible();
    await expect(page.locator('#split-toggle')).toHaveAttribute('aria-pressed', 'true');
    const e = await box(page, '#editor');
    const v = await box(page, '#viewer');
    expect(v.x).toBeGreaterThanOrEqual(e.x + e.width - 1);
    await expect(page.locator('#editor .cm-gutters')).toBeVisible(); // source view: line numbers
    await content(page).press(`${mod}+Home`);
    await content(page).pressSequentially('# Brand new title\n\n');
    await expect(page.locator('#viewer .markdown-body h1').first()).toHaveText('Brand new title');
  });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 800 });
  });

  test('the divider moves with the keyboard and the ratio is kept within limits', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor')).toBeVisible();
    const before = (await box(page, '#editor')).width;
    await page.locator('#split-divider').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await box(page, '#editor')).width).toBeGreaterThan(before + 20);
    for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
    const w = (await box(page, '#editor')).width;
    expect(w / page.viewportSize()!.width).toBeLessThanOrEqual(0.76);
    await page.locator('#split-divider').dblclick();
    await expect.poll(async () => Math.round((await box(page, '#editor')).width)).toBeLessThanOrEqual(Math.round(before) + 1);
  });

  test('dragging the divider changes the split', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor')).toBeVisible();
    const d = await box(page, '#split-divider');
    const before = (await box(page, '#editor')).width;
    await page.mouse.move(d.x + d.width / 2, d.y + 200);
    await page.mouse.down();
    await page.mouse.move(d.x + d.width / 2 - 150, d.y + 200, { steps: 5 });
    await page.mouse.up();
    expect((await box(page, '#editor')).width).toBeLessThan(before - 100);
  });

  test('scrolling the source scrolls the preview', async ({ page }) => {
    await page.goto('/?file=/sample/long.md');
    await expect(page.locator('.markdown-body h2').first()).toHaveText('Section 1');
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.evaluate(() => {
      const ed = (window as any).__mdTest.editor;
      ed.view.scrollDOM.scrollTop = 1500;
    });
    await expect.poll(() => page.locator('#viewer').evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
  });

  test('Ctrl+E from the split goes to reading; Ctrl+\\ again from edit returns to the split', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#split-toggle')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#editor')).toBeVisible();
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeHidden();
    await expect(page.locator('#viewer')).toBeVisible();
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor')).toBeVisible();
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#viewer')).toBeVisible();
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#viewer')).toBeHidden();
    await expect(page.locator('#editor')).toBeVisible();
  });

  test('leaving the split restores live editing, not the source view', async ({ page }) => {
    await page.keyboard.press(`${mod}+e`);
    await expect(page.locator('#editor .cm-gutters')).toHaveCount(0);
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor .cm-gutters')).toBeVisible();
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#editor .cm-gutters')).toHaveCount(0);
  });

  test('a narrow window shows the editor alone, and the split returns when it widens', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#viewer')).toBeVisible();
    await page.setViewportSize({ width: 600, height: 700 });
    await expect(page.locator('#viewer')).toBeHidden();
    await expect(page.locator('#editor')).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.locator('#viewer')).toBeVisible();
  });

  test('in a narrow window the split cannot be started', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 700 });
    await page.keyboard.press(`${mod}+\\`);
    await expect(page.locator('#toast')).toHaveText('The window is too narrow for the split view');
    await expect(page.locator('#editor')).toBeHidden();
  });

  test('each tab remembers whether it was split', async ({ page }) => {
    await page.keyboard.press(`${mod}+\\`);
    await page.evaluate(() => (window as any).__mock.loadFile('/sample/third.md'));
    await expect(page.locator('#viewer .markdown-body h1')).toHaveText('Third');
    await expect(page.locator('#editor')).toBeHidden(); // the new tab is reading
    await page.keyboard.press(`${mod}+1`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect(page.locator('#viewer')).toBeVisible();
  });

  test('View > Split view in the menu toggles it', async ({ page }) => {
    await page.locator('#menubar .menu-title', { hasText: 'View' }).click();
    await page.locator('.menu-popup [role^=menuitem]', { hasText: 'Split view' }).click();
    await expect(page.locator('#split-toggle')).toHaveAttribute('aria-pressed', 'true');
  });
});
