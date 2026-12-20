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
      await expect(staticPage.getByRole('textbox', { name: /Workspace terminal/ })).toBeDisabled();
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

  test('switches locations from the terminal prompt', async ({ page }) => {
    await page.goto('/');
    await waitForRenderer(page);

    const terminal = page.getByRole('textbox', { name: /Workspace terminal/ });
    await expect(terminal).toBeEnabled();
    await expect(terminal).toHaveAttribute('placeholder', 'cd office');
    await expect(page.locator('.starship')).toHaveText(
      /lucian\s*in\s*~\/home\s*on\s*work\s*via\s*🐍 v[\d.]+ \(robotframework\)/
    );
    const form = page.locator('[data-workspace-terminal]');
    await expect(form).toHaveAttribute('data-status', 'ok');

    await terminal.fill('cd office');
    await terminal.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
    await expect(page.locator('[data-workspace-path]')).toHaveText('~/office');
    await expect(terminal).toHaveValue('');
    await expect(terminal).toHaveAttribute('placeholder', 'cd home');
    await expect(page.getByRole('button', { name: 'Office', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await terminal.fill('cd garage');
    await terminal.press('Enter');
    await expect(page.locator('[data-workspace-output]')).toHaveText(
      'cd: no such directory: garage'
    );
    await expect(form).toHaveAttribute('data-status', 'error');
    await expect(scene(page)).toHaveAttribute('data-location', 'office');

    await terminal.press('ArrowUp');
    await expect(terminal).toHaveValue('cd garage');
    await terminal.fill('cd home');
    await terminal.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-location', 'home');
    await expect(form).toHaveAttribute('data-status', 'ok');
    await expect(page.locator('[data-workspace-output]')).toBeHidden();
  });

  test('lists tmux windows and switches with Ctrl+B bindings', async ({ page }) => {
    await page.goto('/');
    await waitForRenderer(page);

    const windows = page.getByRole('group', { name: 'Workspace location' });
    await expect(windows).toHaveText(/\[1\]\s*home\s*\[2\]\s*office/);

    const terminal = page.getByRole('textbox', { name: /Workspace terminal/ });
    await terminal.focus();
    await page.keyboard.press('Control+b');
    await expect(page.locator('[data-workspace-tmux]')).toHaveAttribute('data-prefix', 'true');
    await page.keyboard.press('2');
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
    await expect(windows.getByRole('button', { name: 'Office' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(terminal).toHaveValue('');

    await page.keyboard.press('Control+b');
    await page.keyboard.press('l');
    await expect(scene(page)).toHaveAttribute('data-location', 'home');
  });

  test('switches locations with a horizontal drag across the scene', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'Playwright mouse drags are not delivered as touch pointers.');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await waitForRenderer(page);

    const box = (await stage(page).boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.7, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, y + 6, { steps: 6 });
    await page.mouse.up();
    await expect(scene(page)).toHaveAttribute('data-location', 'office');

    // A short vertical movement is not a swipe.
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, y + 30, { steps: 4 });
    await page.mouse.up();
    await expect(scene(page)).toHaveAttribute('data-location', 'office');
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
