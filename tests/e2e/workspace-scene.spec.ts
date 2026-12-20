import { expect, test, type Page } from '@playwright/test';

const scene = (page: Page) => page.locator('workspace-scene');
const stage = (page: Page) => page.locator('[data-workspace-stage]');

async function waitForRenderer(page: Page) {
  // WebGL 2 may be unavailable in some headless engines; the poster fallback must still work.
  await expect(scene(page)).toHaveAttribute('data-renderer', /^(webgl|unsupported)$/, {
    timeout: 20_000
  });
}

async function posterUrl(page: Page): Promise<string> {
  return stage(page).evaluate((element) => getComputedStyle(element, '::before').backgroundImage);
}

test.describe('homepage workspace scene', () => {
  test('describes the home scene and shows its poster without JavaScript', async ({
    browser,
    baseURL
  }) => {
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      colorScheme: 'dark'
    });
    const staticPage = await context.newPage();

    try {
      await staticPage.goto('/');
      await expect(scene(staticPage)).toHaveAttribute('data-renderer', 'static');
      await expect(scene(staticPage)).toHaveAttribute('data-location', 'home');
      await expect(
        staticPage.getByRole('img', { name: /standing desk in his room/ })
      ).toBeVisible();
      await expect(staticPage.getByRole('button', { name: 'Home', exact: true })).toBeDisabled();
      await expect(staticPage.getByRole('button', { name: 'Office', exact: true })).toBeDisabled();
      expect(await posterUrl(staticPage)).toContain('workspace-home-dark.webp');
    } finally {
      await context.close();
    }
  });

  test('switches between home and office with pointer and keyboard', async ({ page }) => {
    await page.goto('/');
    await waitForRenderer(page);

    const home = page.getByRole('button', { name: 'Home', exact: true });
    const office = page.getByRole('button', { name: 'Office', exact: true });
    await expect(home).toHaveAttribute('aria-pressed', 'true');
    await expect(office).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-workspace-path]')).toHaveText('~/home');

    await office.click();
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
    await expect(office).toHaveAttribute('aria-pressed', 'true');
    await expect(home).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('img', { name: /open-plan office/ })).toBeVisible();
    await expect(page.locator('[data-workspace-path]')).toHaveText('~/office');
    await expect(page.locator('[data-workspace-announcement]')).toHaveText(
      'Showing the office workspace.'
    );
    await expect(scene(page)).toHaveAttribute('data-transition', 'idle', { timeout: 5_000 });

    await home.focus();
    await page.keyboard.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-location', 'home');
    await expect(home).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('img', { name: /two cats/ })).toBeVisible();
  });

  test('deep-links to the office scene', async ({ page }) => {
    await page.goto('/?workspace=office');
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
    await expect(page.getByRole('button', { name: 'Office', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('swaps locations instantly when reduced motion is requested', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await waitForRenderer(page);
    await expect(scene(page)).toHaveAttribute('data-motion', 'reduced');

    await page.getByRole('button', { name: 'Office', exact: true }).click();
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
    await expect(scene(page)).toHaveAttribute('data-transition', 'idle');
  });

  test('follows the site theme for the poster fallback', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
    expect(await posterUrl(page)).toContain('workspace-home-light.webp');

    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.querySelector<HTMLElement>('workspace-scene')!.dataset.location = 'office';
    });
    expect(await posterUrl(page)).toContain('workspace-office-dark.webp');
  });

  test('keeps the scene contained on narrow screens', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');
    await waitForRenderer(page);

    const geometry = await page.evaluate(() => {
      const frame = document.querySelector('.workspace-frame')!.getBoundingClientRect();
      const toolbar = document.querySelector('.workspace-toolbar')!;
      return {
        frameRight: frame.right,
        viewport: document.documentElement.clientWidth,
        toolbarOverflow: toolbar.scrollWidth - toolbar.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    expect(geometry.frameRight).toBeLessThanOrEqual(geometry.viewport);
    expect(geometry.toolbarOverflow).toBeLessThanOrEqual(0);
    expect(geometry.pageOverflow).toBeLessThanOrEqual(0);
  });
});
