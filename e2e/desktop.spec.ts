import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

function finder(page: Page) {
  return page.getByRole('dialog', { name: 'Finder window', exact: true });
}

function textEdit(page: Page) {
  return page.getByRole('dialog', { name: 'TextEdit window', exact: true });
}

async function create(page: Page, kind: 'folder' | 'text note' | 'URL shortcut', name: string, url?: string) {
  await page.getByRole('navigation', { name: 'Dock', exact: true }).getByRole('button', { name: 'Finder', exact: true }).click();
  await finder(page).getByRole('button', { name: 'New item', exact: true }).click();
  await finder(page).getByRole('group', { name: 'Create an item' }).getByRole('button', { name: `New ${kind}`, exact: false }).click();
  const dialog = page.getByRole('dialog', { name: `New ${kind}`, exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (url !== undefined) await dialog.getByLabel('URL', { exact: true }).fill(url);
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

async function openFolder(page: Page, name: string) {
  await finder(page).getByRole('row', { name: `${name}, Folder`, exact: true }).dblclick();
  await expect(finder(page).getByRole('button', { name, exact: true }).last()).toBeVisible();
}

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error('The window should be visible');
  return bounds;
}

async function expectCompactDockSpacing(page: Page, appWindow: Locator, iconSize = 33) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Expected a configured desktop viewport');
  const dock = page.getByRole('navigation', { name: 'Dock' });
  const dockBounds = await box(dock);
  const bannerBounds = await box(page.locator('.menubar'));
  const iconBounds = await box(dock.locator('.app-icon').first());
  expect(iconBounds.width).toBeCloseTo(iconSize, 0);
  expect(iconBounds.height).toBeCloseTo(iconSize, 0);
  expect(dockBounds.height).toBeCloseTo(iconSize + 8, 0);
  expect(viewport.height - dockBounds.y - dockBounds.height).toBeCloseTo(6, 0);
  await expect.poll(async () => {
    const windowBounds = await box(appWindow);
    return {
      leftGap: Math.round(windowBounds.x),
      rightGap: Math.round(viewport.width - windowBounds.x - windowBounds.width),
      topGap: Math.round(windowBounds.y - bannerBounds.y - bannerBounds.height),
      bottomGap: Math.round(dockBounds.y - windowBounds.y - windowBounds.height),
    };
  }).toEqual({ leftGap: 0, rightGap: 0, topGap: 1, bottomGap: 1 });
}

async function openPreferences(page: Page) {
  await page.getByRole('button', { name: 'MyNotes menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Preferences...', exact: true }).click();
  return page.getByRole('dialog', { name: 'Settings window', exact: true });
}

async function beginSideSnap(page: Page, title: Locator, side: 'left' | 'right') {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Expected a configured desktop viewport');
  const start = await box(title);
  await page.mouse.move(start.x + start.width / 2, start.y + 20);
  await page.mouse.down();
  await page.mouse.move(side === 'left' ? 2 : viewport.width - 2, 250, { steps: 8 });
}

async function expectHalfBounds(page: Page, pane: Locator, side: 'left' | 'right') {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Expected a configured desktop viewport');
  const banner = await box(page.locator('.menubar'));
  const dock = await box(page.getByRole('navigation', { name: 'Dock' }));
  await expect.poll(async () => {
    const bounds = await box(pane);
    return {
      leftError: Math.round(bounds.x - (side === 'left' ? 0 : viewport.width / 2)),
      widthError: Math.round(bounds.width - viewport.width / 2),
      topGap: Math.round(bounds.y - banner.y - banner.height),
      bottomGap: Math.round(dock.y - bounds.y - bounds.height),
    };
  }).toEqual({ leftError: 0, widthError: 0, topGap: 1, bottomGap: 1 });
}

async function expectLocalDockPaints(page: Page) {
  const invalid = await page.getByRole('navigation', { name: 'Dock' }).locator('svg.app-icon').evaluateAll((icons) => icons.flatMap((icon) => {
    const outside = [...icon.querySelectorAll('[fill^="url("]')].some((paint) => {
      const reference = paint.getAttribute('fill')?.match(/^url\(#(.+)\)$/)?.[1];
      const target = reference ? document.getElementById(reference) : null;
      return !target || !icon.contains(target);
    });
    return outside ? [icon.closest('button')?.getAttribute('aria-label')] : [];
  }));
  expect(invalid, 'Dock paint references must not depend on a hidden app window').toEqual([]);
}

async function injectWriteFailure(page: Page) {
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'files' && Reflect.get(window, 'mynotesFailWrites')) {
        throw new DOMException('Test storage quota', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
  });
}

test.beforeEach(async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
});

test('creates nested folders and a Unicode note, then saves, reopens and recovers it after refresh', async ({ page }) => {
  await page.goto('/');
  await expect(finder(page).getByText('A little space for your thoughts.')).toBeVisible();
  await create(page, 'folder', 'Projects');
  await openFolder(page, 'Projects');
  await create(page, 'folder', 'Ideas 想法');
  await openFolder(page, 'Ideas 想法');
  await create(page, 'text note', 'First idea');
  const content = 'A first thought.\n中文内容也可以。\nOne more line.';
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill(content);
  await textEdit(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  await textEdit(page).getByRole('button', { name: 'Close TextEdit', exact: true }).click();
  await expect(textEdit(page)).not.toBeVisible();
  await finder(page).getByRole('row', { name: 'First idea.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
  await page.reload();
  await openFolder(page, 'Projects');
  await openFolder(page, 'Ideas 想法');
  await finder(page).getByRole('row', { name: 'First idea.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
});

test('keeps note identities correct when switching, minimizing and closing the editor', async ({ page }) => {
  await page.goto('/');
  await create(page, 'text note', 'Alpha');
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill('Alpha belongs here');
  await textEdit(page).getByRole('button', { name: 'Minimize TextEdit' }).click();
  await create(page, 'text note', 'Beta');
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill('Beta stays separate');
  await textEdit(page).getByRole('button', { name: 'Alpha.txt', exact: false }).click();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Alpha belongs here');
  await textEdit(page).getByRole('button', { name: 'Beta.txt', exact: false }).click();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Beta stays separate');
  await textEdit(page).getByRole('button', { name: 'Close TextEdit' }).click();
  await expect(textEdit(page)).not.toBeVisible();
  await page.reload();
  await finder(page).getByRole('row', { name: 'Alpha.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Alpha belongs here');
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'Finder', exact: true }).click();
  await finder(page).getByRole('row', { name: 'Beta.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Beta stays separate');
});

test('recovers pending edits after refreshing a failed save', async ({ page }) => {
  await injectWriteFailure(page);
  await page.goto('/');
  await create(page, 'text note', 'Recover me');
  await page.evaluate(() => Reflect.set(window, 'mynotesFailWrites', true));
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill('This never committed before the reload.');
  await expect(textEdit(page).getByRole('status', { name: 'Save status: error' })).toBeVisible();
  await page.reload();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('This never committed before the reload.');
  await expect(textEdit(page).getByText('Recovered your unsaved changes from the last reload.')).toBeVisible();
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
});

test('validates shortcut destinations and opens a deliberate, isolated real tab', async ({ page, context }) => {
  await context.route('https://example.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Shortcut destination</h1>' }));
  await page.goto('/');
  await finder(page).getByRole('button', { name: 'New item' }).click();
  await finder(page).getByRole('group', { name: 'Create an item' }).getByRole('button', { name: 'New URL shortcut', exact: false }).click();
  const dialog = page.getByRole('dialog', { name: 'New URL shortcut', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('Reference');
  await dialog.getByLabel('URL', { exact: true }).fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('https:// or http://');
  await dialog.getByLabel('URL', { exact: true }).fill('https://example.com/notes');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await finder(page).getByRole('row', { name: 'Reference.url, URL shortcut' }).dblclick();
  const shortcut = page.getByRole('dialog', { name: 'Open URL shortcut' });
  const external = shortcut.getByRole('link', { name: 'Open in new tab' });
  await expect(external).toHaveAttribute('href', 'https://example.com/notes');
  const popupPromise = page.waitForEvent('popup');
  await external.click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL('https://example.com/notes');
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
  await page.reload();
  await expect(finder(page).getByRole('row', { name: 'Reference.url, URL shortcut' })).toBeVisible();
});

test('supports drag, resize, maximize, minimize, close, focus and Dock restoration', async ({ page }) => {
  await page.goto('/');
  await expectLocalDockPaints(page);
  const initial = await box(finder(page));
  const title = await box(page.getByTestId('finder-titlebar'));
  await page.mouse.move(title.x + title.width / 2, title.y + 20);
  await page.mouse.down();
  await page.mouse.move(title.x + title.width / 2 + 50, title.y + 45, { steps: 5 });
  await page.mouse.up();
  const dragged = await box(finder(page));
  expect(dragged.x).toBeCloseTo(initial.x + 50, 0);
  expect(dragged.y).toBeCloseTo(initial.y + 25, 0);
  const handle = await box(page.getByTestId('finder-resize-se'));
  await page.mouse.move(handle.x + 6, handle.y + 6);
  await page.mouse.down();
  await page.mouse.move(handle.x + 86, handle.y + 46, { steps: 5 });
  await page.mouse.up();
  const resized = await box(finder(page));
  expect(resized.width).toBeCloseTo(dragged.width + 80, 0);
  expect(resized.height).toBeCloseTo(dragged.height + 40, 0);
  await finder(page).getByRole('button', { name: 'Maximize Finder' }).click();
  await expect(finder(page)).toHaveAttribute('data-maximized', 'true');
  await expectCompactDockSpacing(page, finder(page));
  await finder(page).getByRole('button', { name: 'Restore Finder' }).click();
  expect((await box(finder(page))).width).toBeCloseTo(resized.width, 0);
  await finder(page).getByRole('button', { name: 'Minimize Finder' }).click();
  await expect(finder(page)).not.toBeVisible();
  const dock = page.getByRole('navigation', { name: 'Dock' });
  await dock.getByRole('button', { name: 'Finder', exact: true }).click();
  await expect(finder(page)).toBeVisible();
  await dock.getByRole('button', { name: 'Terminal', exact: true }).click();
  const terminal = page.getByRole('dialog', { name: 'Terminal window' });
  await expect(terminal).toHaveAttribute('data-active', 'true');
  await expect(terminal.getByText('Qisheng - zsh - 80x24', { exact: true })).toBeVisible();
  await dock.getByRole('button', { name: 'Finder', exact: true }).click();
  await expect(finder(page)).toHaveAttribute('data-active', 'true');
  await finder(page).getByRole('button', { name: 'Close Finder' }).click();
  await expect(finder(page)).not.toBeVisible();
  await dock.getByRole('button', { name: 'Finder', exact: true }).click();
  await expect(finder(page)).toBeVisible();
  await dock.getByRole('button', { name: 'Safari', exact: true }).click();
  const safari = page.getByRole('dialog', { name: 'Safari window' });
  await expectLocalDockPaints(page);
  await safari.getByRole('textbox', { name: 'Website address' }).fill('javascript:alert(1)');
  await safari.getByRole('button', { name: 'Go to website' }).click();
  await expect(safari.getByRole('alert')).toContainText('https:// or http://');
  await safari.getByRole('button', { name: 'Close Safari' }).click();
  await expectLocalDockPaints(page);
});

test('keeps the title-bar cursor as an arrow until dragging and resets it after release or cancellation', async ({ page }) => {
  await page.goto('/');
  const dock = page.getByRole('navigation', { name: 'Dock', exact: true });
  for (const app of ['Finder', 'Terminal', 'Safari', 'TextEdit', 'Settings']) {
    if (app === 'Settings') await openPreferences(page);
    else await dock.getByRole('button', { name: app, exact: true }).click();
    const pane = page.getByRole('dialog', { name: `${app} window`, exact: true });
    const title = page.getByTestId(`${app.toLowerCase()}-titlebar`);
    const initial = await box(title);
    const x = initial.x + initial.width / 2;
    const y = initial.y + 20;
    await page.mouse.move(x, y);
    await expect(title).toHaveCSS('cursor', 'default');
    await page.mouse.down();
    await expect(title).toHaveCSS('cursor', 'default');
    await page.mouse.move(x + 1, y + 1);
    await expect(title).toHaveCSS('cursor', 'default');
    expect((await box(title)).x).toBeCloseTo(initial.x, 0);
    expect((await box(title)).y).toBeCloseTo(initial.y, 0);
    await page.mouse.move(x + 40, y + 25, { steps: 4 });
    await expect(title).toHaveCSS('cursor', 'move');
    await page.mouse.up();
    await expect(title).toHaveCSS('cursor', 'default');

    const moved = await box(title);
    await page.mouse.move(moved.x + moved.width / 2, moved.y + 20);
    await page.mouse.down();
    await page.mouse.move(moved.x + moved.width / 2 + 20, moved.y + 35, { steps: 3 });
    await expect(title).toHaveCSS('cursor', 'move');
    await page.keyboard.press('Escape');
    await expect(title).toHaveCSS('cursor', 'default');
    await expect(pane).toBeVisible();
    await page.mouse.up();
    await expect(title).toHaveCSS('cursor', 'default');
    await expect(pane.getByRole('button', { name: `Close ${app}`, exact: true })).toHaveCSS('cursor', 'pointer');
    await expect(page.getByTestId(`${app.toLowerCase()}-resize-se`)).toHaveCSS('cursor', 'nwse-resize');
  }
});

test('shows startup storage failure honestly and supports retry', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.set(window, 'mynotesFailOpen', true);
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name: string, version?: number) {
      if (Reflect.get(window, 'mynotesFailOpen')) throw new DOMException('Test blocked storage', 'SecurityError');
      return original.call(this, name, version);
    };
  });
  await page.goto('/');
  await expect(finder(page).getByRole('alert')).toContainText('storage is unavailable');
  await expect(finder(page).getByRole('button', { name: 'New item' })).toBeDisabled();
  await page.evaluate(() => Reflect.set(window, 'mynotesFailOpen', false));
  await finder(page).getByRole('button', { name: 'Retry storage' }).click();
  await expect(finder(page).getByText('A little space for your thoughts.')).toBeVisible();
  await create(page, 'text note', 'After retry');
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toBeVisible();
});

test('keeps TextEdit open on save failure and persists the draft after an explicit retry', async ({ page }) => {
  await injectWriteFailure(page);
  await page.goto('/');
  await create(page, 'text note', 'Important');
  await page.evaluate(() => Reflect.set(window, 'mynotesFailWrites', true));
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill('Keep this even if storage is full.');
  await textEdit(page).getByRole('button', { name: 'Close TextEdit' }).click();
  await expect(textEdit(page)).toBeVisible();
  await expect(textEdit(page).getByRole('alert')).toContainText('storage is full');
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Keep this even if storage is full.');
  await page.evaluate(() => Reflect.set(window, 'mynotesFailWrites', false));
  await textEdit(page).getByRole('button', { name: 'Retry save' }).click();
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  await textEdit(page).getByRole('button', { name: 'Close TextEdit' }).click();
  await finder(page).getByRole('row', { name: 'Important.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue('Keep this even if storage is full.');
});

test('retains a usable desktop layout in a narrow browser panel', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 720 });
  await page.goto('/');
  expect((await box(finder(page))).width).toBeLessThanOrEqual(368);
  await create(page, 'text note', 'Narrow desktop');
  const note = textEdit(page).getByRole('textbox', { name: 'Note content' });
  await note.fill('Small panel. Same note.');
  await note.press('Control+s');
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  const bounds = await box(textEdit(page));
  expect(bounds.x).toBeGreaterThanOrEqual(8);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(376);
  await textEdit(page).getByRole('button', { name: 'Minimize TextEdit' }).click();
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'TextEdit', exact: true }).click();
  await expect(note).toHaveValue('Small panel. Same note.');
  await textEdit(page).getByRole('button', { name: 'Maximize TextEdit' }).click();
  await expectCompactDockSpacing(page, textEdit(page));
  await page.setViewportSize({ width: 480, height: 760 });
  await expectCompactDockSpacing(page, textEdit(page));
});

test('moves windows behind the Dock and past both side edges, then drags them back', async ({ page }) => {
  await page.goto('/');
  const title = page.getByTestId('finder-titlebar');
  async function dragTo(x: number, y: number) {
    const start = await box(title);
    await page.mouse.move(start.x + start.width / 2, start.y + 20);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 6 });
    await page.mouse.up();
  }
  const start = await box(title);
  await dragTo(start.x + start.width / 2, 720);
  const low = await box(finder(page));
  const dock = await box(page.getByRole('navigation', { name: 'Dock' }));
  expect(low.y).toBeGreaterThan(650);
  expect(low.y + low.height).toBeGreaterThan(dock.y);
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.dock'), {
    x: dock.x + dock.width / 2, y: dock.y + dock.height / 2,
  })).toBe(true);
  await dragTo(260, 720);
  expect((await box(finder(page))).x).toBeLessThan(0);
  await dragTo(1320, 720);
  const right = await box(finder(page));
  expect(right.x + right.width).toBeGreaterThan(1440);
  await dragTo(720, 140);
  const returned = await box(finder(page));
  expect(returned.x).toBeGreaterThanOrEqual(0);
  expect(returned.x + returned.width).toBeLessThanOrEqual(1440);
  expect(returned.y + returned.height).toBeLessThan(dock.y);
  await finder(page).getByRole('button', { name: 'Close Finder' }).click();
  await expect(finder(page)).not.toBeVisible();
});

test('pulls a maximized note back under the pointer and snaps to the top only on release', async ({ page }) => {
  await page.goto('/');
  await create(page, 'text note', 'Window gestures');
  const content = 'Keep this text while moving and snapping the window.';
  const note = textEdit(page).getByRole('textbox', { name: 'Note content' });
  await note.fill(content);
  const normal = await box(textEdit(page));
  await textEdit(page).getByRole('button', { name: 'Maximize TextEdit' }).click();
  await expectCompactDockSpacing(page, textEdit(page));
  const title = page.getByTestId('textedit-titlebar');
  const maximum = await box(textEdit(page));
  const startX = maximum.x + maximum.width * .8;
  const startY = maximum.y + 20;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 1, startY + 1);
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'true');
  await page.mouse.move(startX - 90, startY + 180, { steps: 8 });
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'false');
  const pulled = await box(textEdit(page));
  expect(pulled.width).toBeCloseTo(normal.width, 0);
  expect(pulled.height).toBeCloseTo(normal.height, 0);
  expect(pulled.x + pulled.width * .8).toBeCloseTo(startX - 90, 0);
  expect(pulled.y + 20).toBeCloseTo(startY + 180, 0);
  await page.mouse.up();
  await expect(note).toHaveValue(content);
  const restoredTitle = await box(title);
  await page.mouse.move(restoredTitle.x + restoredTitle.width / 2, restoredTitle.y + 20);
  await page.mouse.down();
  await page.mouse.move(780, 42, { steps: 6 });
  await expect(page.getByTestId('textedit-snap-preview')).toBeVisible();
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'false');
  await page.mouse.up();
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'true');
  await expect(page.getByTestId('textedit-snap-preview')).not.toBeVisible();
  await expectCompactDockSpacing(page, textEdit(page));
  await title.dblclick({ position: { x: 500, y: 20 } });
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'false');
  const current = await box(title);
  await page.mouse.move(current.x + current.width / 2, current.y + 20);
  await page.mouse.down();
  await page.mouse.move(780, 230, { steps: 4 });
  await page.mouse.move(780, 42, { steps: 4 });
  await expect(page.getByTestId('textedit-snap-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('textedit-snap-preview')).not.toBeVisible();
  await page.mouse.up();
  await expect(textEdit(page)).toHaveAttribute('data-maximized', 'false');
  await expect(note).toHaveValue(content);
});

test('previews and commits left and right halves with responsive Dock clearance and intact notes', async ({ page }) => {
  await page.setViewportSize({ width: 1441, height: 900 });
  await page.goto('/');
  await create(page, 'text note', 'Half-screen note');
  const note = textEdit(page).getByRole('textbox', { name: 'Note content' });
  const content = 'The same note, in the right half of the desktop.';
  await note.fill(content);
  await beginSideSnap(page, page.getByTestId('textedit-titlebar'), 'right');
  const rightPreview = page.getByTestId('textedit-snap-preview');
  await expect(rightPreview).toHaveAttribute('data-snap-target', 'right');
  await expectHalfBounds(page, rightPreview, 'right');
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'none');
  await page.mouse.up();
  await expect(rightPreview).not.toBeVisible();
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'right');
  await expectHalfBounds(page, textEdit(page), 'right');
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'Finder', exact: true }).click();
  await beginSideSnap(page, page.getByTestId('finder-titlebar'), 'left');
  await expectHalfBounds(page, page.getByTestId('finder-snap-preview'), 'left');
  await page.mouse.up();
  await expect(finder(page)).toHaveAttribute('data-snapped', 'left');
  await expectHalfBounds(page, finder(page), 'left');
  const left = await box(finder(page));
  const right = await box(textEdit(page));
  expect(right.x - left.x - left.width).toBeCloseTo(0, 0);
  await expect(note).toHaveValue(content);
  const preferences = await openPreferences(page);
  await preferences.getByRole('slider', { name: 'Dock size' }).press('End');
  await preferences.getByRole('button', { name: 'Done' }).click();
  await expectHalfBounds(page, finder(page), 'left');
  await expectHalfBounds(page, textEdit(page), 'right');
  await page.setViewportSize({ width: 480, height: 760 });
  await expectHalfBounds(page, finder(page), 'left');
  await expectHalfBounds(page, textEdit(page), 'right');
  await expect(note).toHaveValue(content);
  const save = await box(textEdit(page).getByRole('button', { name: 'Save', exact: true }));
  const pane = await box(textEdit(page));
  expect(save.x).toBeGreaterThanOrEqual(pane.x);
  expect(save.x + save.width).toBeLessThanOrEqual(pane.x + pane.width);
  await textEdit(page).getByRole('button', { name: 'Minimize TextEdit' }).click();
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'TextEdit', exact: true }).click();
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'right');
  await expectHalfBounds(page, textEdit(page), 'right');
});

test('restores a half-screen window by dragging, cancels side previews, and resizes from its displayed size', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await create(page, 'text note', 'Side restore');
  const note = textEdit(page).getByRole('textbox', { name: 'Note content' });
  const content = 'Preserve this draft through side snaps and restoration.';
  await note.fill(content);
  const normal = await box(textEdit(page));
  const title = page.getByTestId('textedit-titlebar');
  await beginSideSnap(page, title, 'right');
  await page.mouse.up();
  await expectHalfBounds(page, textEdit(page), 'right');
  const half = await box(textEdit(page));
  const startX = half.x + half.width * .6;
  const startY = half.y + 20;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX - 200, startY + 150, { steps: 8 });
  await page.mouse.up();
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'none');
  const restored = await box(textEdit(page));
  expect(restored.width).toBeCloseTo(normal.width, 0);
  expect(restored.height).toBeCloseTo(normal.height, 0);
  expect(restored.x + restored.width * .6).toBeCloseTo(startX - 200, 0);
  await beginSideSnap(page, title, 'left');
  await expect(page.getByTestId('textedit-snap-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByTestId('textedit-snap-preview')).not.toBeVisible();
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'none');
  const currentTitle = await box(title);
  await page.mouse.move(currentTitle.x + currentTitle.width / 2, currentTitle.y + 20);
  await page.mouse.down();
  await page.mouse.move(640, 280, { steps: 6 });
  await page.mouse.up();
  await beginSideSnap(page, title, 'left');
  await page.mouse.up();
  const left = await box(textEdit(page));
  const edge = await box(page.getByTestId('textedit-resize-e'));
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 40);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2 + 60, edge.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(textEdit(page)).toHaveAttribute('data-snapped', 'none');
  expect((await box(textEdit(page))).width).toBeCloseTo(left.width + 60, 0);
  await expect(note).toHaveValue(content);
  await textEdit(page).getByRole('button', { name: 'Maximize TextEdit' }).click();
  const maximum = await box(textEdit(page));
  await page.mouse.move(maximum.x + maximum.width / 2, maximum.y + 20);
  await page.mouse.down();
  await page.mouse.move(2, maximum.y + 20, { steps: 8 });
  await expect(page.getByTestId('textedit-snap-preview')).toHaveAttribute('data-snap-target', 'left');
  await page.mouse.up();
  await expectHalfBounds(page, textEdit(page), 'left');
  await expect(note).toHaveValue(content);
});

test('adjusts the thin Dock live through Preferences and restores the choice without changing notes', async ({ page }) => {
  await page.goto('/');
  await create(page, 'text note', 'Keep my note');
  const content = 'Dock preferences must not change this note.';
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill(content);
  await textEdit(page).getByRole('button', { name: 'Maximize TextEdit' }).click();
  const menuButton = page.getByRole('button', { name: 'MyNotes menu', exact: true });
  await menuButton.focus();
  await menuButton.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Preferences...' })).toBeFocused();
  await page.getByRole('menuitem', { name: 'Preferences...' }).press('Escape');
  await expect(page.getByRole('menu', { name: 'MyNotes menu' })).not.toBeVisible();
  await expect(menuButton).toBeFocused();
  const preferences = await openPreferences(page);
  const slider = preferences.getByRole('slider', { name: 'Dock size' });
  await slider.press('Home');
  await expect(slider).toHaveValue('20');
  const smallDock = await box(page.locator('.dock'));
  expect(smallDock.height).toBeCloseTo(28, 0);
  await preferences.getByRole('button', { name: 'Done' }).click();
  await expectCompactDockSpacing(page, textEdit(page), 20);
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  await page.reload();
  await finder(page).getByRole('row', { name: 'Keep my note.txt, Text document' }).dblclick();
  await textEdit(page).getByRole('button', { name: 'Maximize TextEdit' }).click();
  await expectCompactDockSpacing(page, textEdit(page), 20);
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
  await openPreferences(page);
  await expect(slider).toHaveValue('20');
  await slider.press('End');
  await expect(slider).toHaveValue('56');
  await preferences.getByRole('button', { name: 'Done' }).click();
  await page.setViewportSize({ width: 384, height: 720 });
  await expectCompactDockSpacing(page, textEdit(page), 56);
  await openPreferences(page);
  const settingsBounds = await box(preferences);
  expect(settingsBounds.x).toBeGreaterThanOrEqual(0);
  expect(settingsBounds.x + settingsBounds.width).toBeLessThanOrEqual(384);
  const dockBounds = await box(page.getByRole('navigation', { name: 'Dock' }));
  expect(settingsBounds.y + settingsBounds.height).toBeLessThan(dockBounds.y);
  await preferences.getByRole('button', { name: 'Reset to default' }).click();
  await expect(slider).toHaveValue('33');
  await slider.press('Escape');
  await expect(preferences).not.toBeVisible();
  await expectCompactDockSpacing(page, textEdit(page));
  expect(await page.locator('.desktop').evaluate((element) => element.scrollLeft)).toBe(0);
});

test('reports preference load and save errors, keeps the live size, and supports retry', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'mynotes.preferences.v1';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, '{broken');
    Reflect.set(window, 'mynotesFailPreferences', true);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === key && Reflect.get(window, 'mynotesFailPreferences')) {
        throw new DOMException('Test preferences quota', 'QuotaExceededError');
      }
      return original.call(this, name, value);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('default Dock size is in use');
  await page.getByRole('button', { name: 'Dismiss notification' }).click();
  const preferences = await openPreferences(page);
  await expect(preferences.getByRole('alert')).toContainText('could not be loaded');
  const slider = preferences.getByRole('slider', { name: 'Dock size' });
  await slider.press('Home');
  await expect(preferences.getByRole('alert')).toContainText('could not be saved');
  expect((await box(page.locator('.dock'))).height).toBeCloseTo(28, 0);
  await page.evaluate(() => Reflect.set(window, 'mynotesFailPreferences', false));
  await preferences.getByRole('button', { name: 'Retry saving' }).click();
  await expect(preferences.getByRole('alert')).not.toBeVisible();
  await preferences.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await finder(page).getByRole('button', { name: 'Maximize Finder' }).click();
  await expectCompactDockSpacing(page, finder(page), 20);
});

test('polishes settings with persistent appearance and clock preferences while preserving a legacy Dock size and note content', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'mynotes.preferences.v1';
    if (localStorage.getItem(key) === null) localStorage.setItem(key, '{"version":1,"dockIconSize":24}');
  });
  await page.goto('/');
  await create(page, 'text note', 'Settings stay separate');
  const content = 'My original note stays intact while the desktop changes.';
  await textEdit(page).getByRole('textbox', { name: 'Note content' }).fill(content);
  const preferences = await openPreferences(page);
  await expect(preferences.getByRole('slider', { name: 'Dock size' })).toHaveValue('24');
  await preferences.getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await preferences.getByRole('radio', { name: 'Automatic', exact: true }).click();
  await expect(page.locator('.desktop')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('.desktop')).toHaveAttribute('data-theme', 'light');
  await preferences.getByRole('radio', { name: 'Dark', exact: true }).click();
  await preferences.getByRole('radio', { name: 'Purple', exact: true }).click();
  await preferences.getByRole('radio', { name: 'Twilight', exact: true }).click();
  await expect(page.locator('.desktop')).toHaveAttribute('data-theme', 'dark');
  expect(await page.locator('.wallpaper').evaluate((element) => getComputedStyle(element).filter)).not.toBe('none');
  await preferences.getByRole('textbox', { name: 'Search settings' }).fill('clock');
  await expect(preferences.getByRole('button', { name: 'Menu Bar', exact: true })).toBeVisible();
  await expect(preferences.getByRole('button', { name: 'Appearance', exact: true })).not.toBeVisible();
  await preferences.getByRole('button', { name: 'Menu Bar', exact: true }).click();
  await preferences.getByLabel('Time format', { exact: true }).selectOption('24h');
  await preferences.getByRole('switch', { name: 'Show date', exact: true }).click();
  await preferences.getByRole('switch', { name: 'Show seconds', exact: true }).click();
  await preferences.getByRole('switch', { name: 'Show network icon', exact: true }).click();
  await preferences.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Network status', exact: true })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Clock and calendar' })).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.desktop')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Network status', exact: true })).not.toBeVisible();
  expect((await box(page.locator('.dock .app-icon').first())).width).toBeCloseTo(24, 0);
  await expect(page.getByRole('navigation', { name: 'Dock' }).getByRole('button')).toHaveCount(4);
  await finder(page).getByRole('row', { name: 'Settings stay separate.txt, Text document' }).dblclick();
  await expect(textEdit(page).getByRole('textbox', { name: 'Note content' })).toHaveValue(content);
});

test('keeps Control Center and status popovers truthful, synchronized, and keyboard-dismissable', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 25, 18, 40, 9));
  await page.goto('/');
  const controlButton = page.getByRole('button', { name: 'Control Center', exact: true });
  await controlButton.click();
  const controls = page.getByRole('dialog', { name: 'Control Center', exact: true });
  await controls.getByRole('slider', { name: 'Dock size' }).press('Home');
  await controls.getByRole('switch', { name: 'Reduce motion' }).click();
  await controls.getByRole('button', { name: 'Dark appearance' }).click();
  await expect(page.locator('.desktop')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.desktop')).toHaveAttribute('data-reduced-motion', 'true');
  await controls.getByRole('button', { name: 'Open Settings...', exact: true }).click();
  const preferences = page.getByRole('dialog', { name: 'Settings window', exact: true });
  await expect(preferences.getByRole('radio', { name: 'Dark', exact: true })).toHaveAttribute('aria-checked', 'true');
  await preferences.getByRole('button', { name: 'Desktop & Dock', exact: true }).click();
  await expect(preferences.getByRole('slider', { name: 'Dock size' })).toHaveValue('20');
  await expect(preferences.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute('aria-checked', 'true');
  await preferences.getByRole('button', { name: 'Done' }).click();
  await context.setOffline(true);
  const networkButton = page.getByRole('button', { name: 'Network status', exact: true });
  await networkButton.click();
  const network = page.getByRole('dialog', { name: 'Network status', exact: true });
  await expect(network).toContainText('Browser reports offline');
  await expect(network).toContainText('cannot read Wi-Fi network names');
  await page.getByRole('button', { name: 'Battery information', exact: true }).click();
  await expect(network).not.toBeVisible();
  const battery = page.getByRole('dialog', { name: 'Battery information', exact: true });
  await expect(battery).toContainText('No battery reading available');
  await expect(battery).not.toContainText('100%');
  await page.keyboard.press('Escape');
  await expect(battery).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Battery information', exact: true })).toBeFocused();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Clock and calendar' }).click();
  const calendar = page.getByRole('dialog', { name: 'Calendar', exact: true });
  await expect(calendar.getByRole('heading', { name: 'November 2026' })).toBeVisible();
  await calendar.getByRole('button', { name: 'Next month' }).click();
  await expect(calendar.getByRole('heading', { name: 'December 2026' })).toBeVisible();
  await calendar.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(calendar.getByRole('heading', { name: 'November 2026' })).toBeVisible();
  await calendar.getByRole('button', { name: 'Clock Settings...', exact: true }).click();
  await expect(preferences.getByRole('heading', { name: 'Menu Bar', exact: true })).toBeVisible();
  await preferences.getByRole('button', { name: 'Done' }).click();
  await controlButton.click();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await expect(controls).not.toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'File', exact: true })).toBeFocused();
});

test('routes application menus through existing saving and window workflows', async ({ page }) => {
  await injectWriteFailure(page);
  await page.goto('/');
  const fileButton = page.getByRole('button', { name: 'File', exact: true });
  await fileButton.click();
  await expect(page.getByRole('menuitem', { name: 'Save', exact: true })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'New text note', exact: true }).click();
  const createDialog = page.getByRole('dialog', { name: 'New text note', exact: true });
  await createDialog.getByLabel('Name', { exact: true }).fill('Menu note');
  await createDialog.getByRole('button', { name: 'Create', exact: true }).click();
  const content = 'Safe editing, through the menu bar too.';
  await page.evaluate(() => Reflect.set(window, 'mynotesFailWrites', true));
  const note = textEdit(page).getByRole('textbox', { name: 'Note content' });
  await note.fill(content);
  await fileButton.click();
  await page.getByRole('menuitem', { name: 'Close Window', exact: true }).click();
  await expect(textEdit(page)).toBeVisible();
  await expect(note).toHaveValue(content);
  await expect(textEdit(page).getByRole('status', { name: 'Save status: error' })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss notification' }).click();
  await page.evaluate(() => Reflect.set(window, 'mynotesFailWrites', false));
  await fileButton.click();
  await page.getByRole('menuitem', { name: 'Save', exact: true }).click();
  await expect(textEdit(page).getByRole('status', { name: 'Save status: saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Select All', exact: true }).click();
  expect(await note.evaluate((element: HTMLTextAreaElement) => element.selectionEnd - element.selectionStart)).toBe(content.length);
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Tile Left', exact: true }).click();
  await expectHalfBounds(page, textEdit(page), 'left');
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Show Desktop', exact: true }).click();
  await expect(textEdit(page)).not.toBeVisible();
  await page.getByRole('button', { name: 'Window', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'TextEdit', exact: true }).click();
  await expectHalfBounds(page, textEdit(page), 'left');
  await expect(note).toHaveValue(content);
  await page.getByRole('navigation', { name: 'Dock' }).getByRole('button', { name: 'Finder', exact: true }).click();
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Icon view', exact: true }).click();
  await expect(finder(page).getByRole('button', { name: 'Icon view', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await page.getByRole('menuitem', { name: 'MyNotes Help & Shortcuts', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'MyNotes Help', exact: true })).toContainText('Ctrl / Cmd + S');
});
