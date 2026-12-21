import { expect, test, type Page } from '@playwright/test';

const scene = (page: Page) => page.locator('cluster-scene');
const stage = (page: Page) => page.locator('[data-cluster-stage]');
const terminal = (page: Page) => page.getByRole('textbox', { name: /Cluster terminal/ });

async function waitForRenderer(page: Page) {
  // WebGL 2 may be unavailable in some headless engines; the poster fallback must still work.
  await expect(scene(page)).toHaveAttribute('data-renderer', /^(webgl|unsupported)$/, {
    timeout: 20_000
  });
}

async function posterUrl(page: Page): Promise<string> {
  return stage(page).evaluate((element) => getComputedStyle(element, '::before').backgroundImage);
}

test.describe('research cluster scene', () => {
  test('describes the machine room and shows its poster without JavaScript', async ({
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
      await staticPage.goto('/research');
      await expect(scene(staticPage)).toHaveAttribute('data-renderer', 'static');
      await expect(scene(staticPage)).toHaveAttribute('data-level', 'cluster');
      await expect(staticPage.getByRole('img', { name: /machine room/ })).toBeVisible();
      for (const name of ['Cluster', 'Node', 'Package']) {
        await expect(staticPage.getByRole('button', { name, exact: true })).toBeDisabled();
      }
      await expect(terminal(staticPage)).toBeDisabled();
      expect(await posterUrl(staticPage)).toContain('cluster-cluster-dark.webp');

      const poster = await staticPage.request.get('/images/artwork/cluster-cluster-dark.webp');
      expect(poster.ok()).toBe(true);
    } finally {
      await context.close();
    }
  });

  test('zooms through the levels with the tmux windows', async ({ page }) => {
    await page.goto('/research');
    await waitForRenderer(page);

    const windows = page.getByRole('group', { name: 'Cluster level' });
    await expect(windows).toHaveText(/\[1\]\s*cluster\s*\[2\]\s*node\s*\[3\]\s*package/);
    const node = windows.getByRole('button', { name: 'Node' });
    await node.click();
    await expect(scene(page)).toHaveAttribute('data-level', 'node');
    await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('img', { name: /inside one compute node/ })).toBeVisible();
    await expect(page.locator('[data-cluster-host]')).toHaveText('node07');
    await expect(page.locator('[data-cluster-announcement]')).toHaveText('Showing the node level.');
    await expect(scene(page)).toHaveAttribute('data-transition', 'idle', { timeout: 5_000 });

    const pkg = windows.getByRole('button', { name: 'Package' });
    await pkg.focus();
    await page.keyboard.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-level', 'package');
    await expect(page.getByRole('img', { name: /close-up of one CPU package/ })).toBeVisible();
  });

  test('navigates the cluster filesystem from the terminal', async ({ page }) => {
    await page.goto('/research');
    await waitForRenderer(page);

    const input = terminal(page);
    await expect(input).toBeEnabled();
    await expect(input).toHaveAttribute('placeholder', 'cd node07');
    await expect(page.locator('cluster-scene .starship')).toHaveText(
      /lucian@login01\s*in\s*~\/cluster\s*on\s*research\s*via\s*🐍 v[\d.]+ \(llm-bench\)/
    );

    await input.fill('cd node07/socket0');
    await input.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-level', 'package');
    await expect(page.locator('[data-cluster-path]')).toHaveText('~/cluster/node07/socket0');
    await expect(input).toHaveAttribute('placeholder', 'cd ../..');

    await input.fill('cd ..');
    await input.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-level', 'node');

    await input.fill('squeue');
    await input.press('Enter');
    await expect(page.locator('[data-cluster-output]')).toContainText('llm-bench');

    await input.fill('cd rack9');
    await input.press('Enter');
    await expect(page.locator('[data-cluster-output]')).toHaveText('cd: no such directory: rack9');
    await expect(page.locator('[data-cluster-terminal]')).toHaveAttribute('data-status', 'error');

    await input.fill('ssh login01');
    await input.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-level', 'cluster');
    await expect(page.locator('[data-cluster-terminal]')).toHaveAttribute('data-status', 'ok');

    await input.focus();
    await page.keyboard.press('Control+b');
    await expect(page.locator('[data-cluster-tmux]')).toHaveAttribute('data-prefix', 'true');
    await page.keyboard.press('3');
    await expect(scene(page)).toHaveAttribute('data-level', 'package');
    await page.keyboard.press('Control+b');
    await page.keyboard.press('l');
    await expect(scene(page)).toHaveAttribute('data-level', 'cluster');
  });

  test('deep-links to a level and swaps instantly with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/research?cluster=node');
    await expect(scene(page)).toHaveAttribute('data-level', 'node');
    await waitForRenderer(page);
    await expect(scene(page)).toHaveAttribute('data-motion', 'reduced');

    await page.getByRole('button', { name: 'Package', exact: true }).click();
    await expect(scene(page)).toHaveAttribute('data-level', 'package');
    await expect(scene(page)).toHaveAttribute('data-transition', 'idle');
  });

  test('follows the site theme and level for the poster fallback', async ({ page }) => {
    await page.goto('/research');
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
    expect(await posterUrl(page)).toContain('cluster-cluster-light.webp');

    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.querySelector<HTMLElement>('cluster-scene')!.dataset.level = 'package';
    });
    expect(await posterUrl(page)).toContain('cluster-package-dark.webp');
  });

  test('keeps the scene contained on narrow screens', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/research');
    await waitForRenderer(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = (await stage(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  });
});
