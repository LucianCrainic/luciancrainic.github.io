import { expect, test, type Page } from '@playwright/test';

import { expectNoAxeViolations } from './helpers';

const paletteDialog = (page: Page) => page.getByRole('dialog', { name: 'Command palette' });
const paletteSearch = (page: Page) =>
  paletteDialog(page).getByRole('combobox', { name: 'Search pages and views' });

async function openPalette(page: Page): Promise<void> {
  await page.keyboard.press('Control+k');
  await expect(paletteDialog(page)).toBeVisible();
  await expect(paletteSearch(page)).toBeFocused();
}

test.describe('command palette', () => {
  test('opens with both platform shortcuts, restores focus, and opens the best match', async ({
    page
  }) => {
    await page.goto('/about');
    const opener = page.getByRole('button', { name: 'Open command palette' });
    await opener.focus();

    await openPalette(page);
    await expect(page.locator('body')).toHaveAttribute('data-modal-open', 'true');

    await page.keyboard.press('Escape');
    await expect(paletteDialog(page)).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(page.locator('body')).not.toHaveAttribute('data-modal-open');

    await page.keyboard.press('Meta+k');
    await expect(paletteDialog(page)).toBeVisible();
    await paletteSearch(page).fill('proj');
    await expect(paletteDialog(page).getByRole('option', { selected: true })).toHaveAccessibleName(
      /^Projects/
    );
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/projects\/?$/);
  });

  test('groups pages and views, marks the current page, and moves with the arrows', async ({
    page
  }) => {
    await page.goto('/about');
    await openPalette(page);
    const dialog = paletteDialog(page);
    const search = paletteSearch(page);

    await expect(dialog.getByRole('group', { name: 'Pages' })).toBeVisible();
    await expect(dialog.getByRole('group', { name: 'Views' })).toBeVisible();
    await expect(dialog.getByRole('option', { name: /^About/ })).toContainText('here');

    const selected = dialog.getByRole('option', { selected: true });
    await expect(selected).toHaveAccessibleName(/^About/);
    await expect(search).toHaveAttribute('aria-activedescendant', 'command-about');

    await page.keyboard.press('ArrowDown');
    await expect(selected).toHaveAccessibleName(/^Projects/);
    await expect(search).toBeFocused();

    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(selected).toHaveAccessibleName(/^Research view/);

    await search.fill('checkout research');
    await expect(dialog.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/research\/?$/);
  });

  test('explains an empty search and keeps it accessible', async ({ page }) => {
    await page.goto('/');
    await openPalette(page);
    await expectNoAxeViolations(page);

    await paletteSearch(page).fill('zzz');
    await expect(paletteDialog(page).getByRole('option')).toHaveCount(0);
    await expect(paletteDialog(page)).toContainText('cd: no such page: zzz');
    await expect(paletteSearch(page)).not.toHaveAttribute('aria-activedescendant');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/$/);
    await expectNoAxeViolations(page);
  });

  test('stays horizontally centred and keeps its prompt in place while filtering', async ({
    page
  }) => {
    await page.goto('/');
    await openPalette(page);

    const geometry = () =>
      paletteSearch(page).evaluate((search) => {
        const dialog = search.closest('dialog')!.getBoundingClientRect();
        return {
          promptTop: search.getBoundingClientRect().top,
          centerOffset: Math.abs(dialog.left + dialog.width / 2 - window.innerWidth / 2)
        };
      });

    const before = await geometry();
    expect(before.centerOffset).toBeLessThanOrEqual(2);
    await paletteSearch(page).fill('cv');
    const after = await geometry();
    expect(Math.abs(after.promptTop - before.promptTop)).toBeLessThanOrEqual(1);
  });

  test('hands off cleanly from the mobile navigation dialog', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The mobile-menu handoff is specific to the mobile project.');
    await page.goto('/');

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
    await page.keyboard.press('Control+k');

    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeHidden();
    await expect(paletteDialog(page)).toBeVisible();
    await expect(page.locator('body')).not.toHaveAttribute('data-menu-open');
    await expect(page.locator('body')).toHaveAttribute('data-modal-open', 'true');

    await page.keyboard.press('Escape');
    await expect(paletteDialog(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
  });
});

test.describe('failed-route experience', () => {
  test('shows the requested path, opens search, and reruns its local check', async ({ page }) => {
    const response = await page.goto('/missing-interaction-test-route');
    expect(response?.status()).toBe(404);

    await expect(page.getByRole('heading', { name: 'Test failed: route not found' })).toBeVisible();
    await expect(page.locator('[data-missing-path]')).toHaveText('/missing-interaction-test-route');

    await page.getByRole('button', { name: 'Search the site' }).click();
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Rerun navigation check' }).click();
    await expect(page.getByRole('status')).toContainText(
      '/missing-interaction-test-route is not a published route'
    );
  });
});
