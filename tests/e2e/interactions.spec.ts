import { expect, test, type Page } from '@playwright/test';

import { expectNoAxeViolations } from './helpers';

const konamiSequence = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a'
] as const;

async function openPalette(page: Page): Promise<void> {
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Search and run a command' })).toBeVisible();
}

async function runPaletteCommand(page: Page, query: string, name: string): Promise<void> {
  await openPalette(page);
  const dialog = page.getByRole('dialog', { name: 'Search and run a command' });
  await dialog.getByRole('searchbox', { name: 'Filter commands' }).fill(query);
  await dialog.getByRole('button', { name: new RegExp(name, 'i') }).click();
}

test.describe('command palette', () => {
  test('opens with both platform shortcuts, navigates by arrows, and restores focus', async ({
    page
  }) => {
    await page.goto('/about');
    const opener = page.getByRole('button', { name: 'Open command palette' });
    await opener.focus();

    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search and run a command' });
    const search = dialog.getByRole('searchbox', { name: 'Filter commands' });
    await expect(dialog).toBeVisible();
    await expect(search).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-modal-open', 'true');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(page.locator('body')).not.toHaveAttribute('data-modal-open');

    await page.keyboard.press('Meta+k');
    await expect(dialog).toBeVisible();
    await search.fill('projects');
    await page.keyboard.press('ArrowDown');
    const projects = dialog.getByRole('link', { name: /Open Projects/ });
    await expect(projects).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/projects\/?$/);
  });

  test('keeps the open palette accessible', async ({ page }) => {
    await page.goto('/');
    await openPalette(page);
    await expectNoAxeViolations(page);
  });

  test('centers the command palette in the viewport', async ({ page }) => {
    await page.goto('/');
    await openPalette(page);

    const geometry = await page
      .getByRole('dialog', { name: 'Search and run a command' })
      .evaluate((dialog) => {
        const rect = dialog.getBoundingClientRect();
        const layoutViewport = document.documentElement;
        return {
          dialogCenterX: rect.left + rect.width / 2,
          dialogCenterY: rect.top + rect.height / 2,
          viewportCenterX: layoutViewport.clientWidth / 2,
          viewportCenterY: layoutViewport.clientHeight / 2
        };
      });

    expect(Math.abs(geometry.dialogCenterX - geometry.viewportCenterX)).toBeLessThanOrEqual(2);
    expect(Math.abs(geometry.dialogCenterY - geometry.viewportCenterY)).toBeLessThanOrEqual(2);
  });

  test('hands off cleanly from the mobile navigation dialog', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The mobile-menu handoff is specific to the mobile project.');
    await page.goto('/');

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
    await page.keyboard.press('Control+k');

    await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Search and run a command' })).toBeVisible();
    await expect(page.locator('body')).not.toHaveAttribute('data-menu-open');
    await expect(page.locator('body')).toHaveAttribute('data-modal-open', 'true');

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Search and run a command' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
  });
});

test.describe('Portfolio Diagnostics', () => {
  test('runs from the palette without a network request and restores focus', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => performance.clearResourceTimings());
    const sockets: string[] = [];
    page.on('websocket', (socket) => sockets.push(socket.url()));

    const opener = page.getByRole('button', { name: 'Open command palette' });
    await opener.focus();
    await runPaletteCommand(page, 'diagnostics', 'Run diagnostics');

    const diagnostics = page.getByRole('dialog', { name: 'Portfolio Diagnostics' });
    await expect(diagnostics).toBeVisible();
    await expect(diagnostics.getByText('Simulated portfolio diagnostic')).toBeVisible();
    await expect(diagnostics.locator('[data-diagnostic-step]').last()).toHaveAttribute(
      'data-state',
      'ready',
      { timeout: 6_000 }
    );
    await expect(
      diagnostics.getByText(/Portfolio verification passed\. Simulation complete\./)
    ).toBeVisible();
    const runtimeRequests = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entry) =>
          ['fetch', 'xmlhttprequest'].includes((entry as PerformanceResourceTiming).initiatorType)
        )
        .map((entry) => entry.name)
    );
    // Lazy local artwork can be revalidated while a modal is promoted to the
    // top layer. Diagnostics itself must not call an application endpoint.
    expect(
      runtimeRequests.filter((url) => {
        const path = new URL(url).pathname;
        return !/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(path);
      })
    ).toEqual([]);
    expect(sockets).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(diagnostics).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('opens through Konami but ignores the sequence in an editable field', async ({ page }) => {
    await page.goto('/projects');
    const search = page.getByRole('searchbox', { name: 'Search repositories' });
    await search.focus();
    await search.evaluate((element, keys) => {
      keys.forEach((key) => {
        element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
    }, konamiSequence);
    await expect(page.getByRole('dialog', { name: 'Portfolio Diagnostics' })).toBeHidden();

    await page.evaluate((keys) => {
      keys.forEach((key) => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
    }, konamiSequence);
    await expect(page.getByRole('dialog', { name: 'Portfolio Diagnostics' })).toBeVisible();
  });

  test('shows its final static state immediately for reduced-motion users', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await runPaletteCommand(page, 'diagnostics', 'Run diagnostics');

    const diagnostics = page.getByRole('dialog', { name: 'Portfolio Diagnostics' });
    await expect(diagnostics.locator('[data-diagnostic-step][data-state="ready"]')).toHaveCount(5);
    await expectNoAxeViolations(page);
  });
});

test.describe('Lab Mode', () => {
  test('is session-scoped, persists across reloads, and has a visible disable control', async ({
    page
  }) => {
    await page.goto('/');
    await runPaletteCommand(page, 'lab mode', 'Toggle Lab Mode');

    await expect(page.locator('html')).toHaveAttribute('data-lab-mode', 'true');
    expect(await page.evaluate(() => sessionStorage.getItem('ldc-lab-mode'))).toBe('1');
    expect(await page.evaluate(() => localStorage.getItem('ldc-lab-mode'))).toBeNull();

    const disable = page.getByRole('button', { name: /Lab Mode on Disable/ });
    await expect(disable).toBeVisible();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-lab-mode', 'true');

    await page.getByRole('button', { name: /Lab Mode on Disable/ }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-lab-mode');
    expect(await page.evaluate(() => sessionStorage.getItem('ldc-lab-mode'))).toBeNull();
  });
});

test.describe('failed-route experience', () => {
  test('shows the requested path, opens search, and reruns its local check', async ({ page }) => {
    const response = await page.goto('/missing-interaction-test-route');
    expect(response?.status()).toBe(404);

    await expect(page.getByRole('heading', { name: 'Test failed: route not found' })).toBeVisible();
    await expect(page.locator('[data-missing-path]')).toHaveText('/missing-interaction-test-route');

    await page.getByRole('button', { name: 'Search the site' }).click();
    await expect(page.getByRole('dialog', { name: 'Search and run a command' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Rerun navigation check' }).click();
    await expect(page.getByRole('status')).toContainText(
      '/missing-interaction-test-route is not a published route'
    );
  });
});

test('developer console greeting prints once per browser session', async ({ page }) => {
  const greetings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Test suite discovered one curious engineer.')) {
      greetings.push(message.text());
    }
  });

  await page.goto('/');
  await page.reload();
  await page.goto('/about');
  expect(greetings).toHaveLength(1);
});
