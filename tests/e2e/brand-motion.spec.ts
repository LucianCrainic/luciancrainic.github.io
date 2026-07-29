import { expect, test } from '@playwright/test';

test.describe('LDC identity and theme-aware mark', () => {
  test('links the branded lockup home and follows active theme colors', async ({
    page,
    isMobile
  }) => {
    await page.goto('/about');

    const home = page.getByRole('link', { name: 'Lucian D. Crainic', exact: true }).first();
    await expect(home).toHaveAttribute('href', '/');

    const logo = home.locator('[data-ldc-logo]');
    const colors = async () =>
      logo.evaluate((element) => {
        const primary = element.querySelector<SVGPathElement>('[data-logo-primary]');
        const accent = element.querySelector<SVGPathElement>('[data-logo-accent]');
        const probe = document.createElement('span');
        probe.style.color = 'var(--accent)';
        document.body.append(probe);
        const result = {
          primary: primary ? getComputedStyle(primary).fill : '',
          foreground: getComputedStyle(document.body).color,
          accent: accent ? getComputedStyle(accent).fill : '',
          configuredAccent: getComputedStyle(probe).color
        };
        probe.remove();
        return result;
      });

    const lightColors = await colors();
    expect(lightColors.primary).toBe(lightColors.foreground);
    expect(lightColors.accent).toBe(lightColors.configuredAccent);

    if (isMobile) {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
    }
    await page.locator('[data-theme-value="dark"]:visible').click();
    const darkColors = await colors();
    expect(darkColors.primary).toBe(darkColors.foreground);
    expect(darkColors.accent).toBe(darkColors.configuredAccent);
    expect(darkColors.primary).not.toBe(lightColors.primary);
  });

  test('keeps the public identity in the navigation without duplicating it in the hero', async ({
    page
  }) => {
    await page.goto('/');

    const header = page.locator('[data-site-header]');
    const hero = page.locator('.hero');
    await expect(header.locator('.brand-lockup')).toHaveCount(1);
    await expect(
      header.getByRole('link', { name: 'Lucian D. Crainic', exact: true })
    ).toHaveAttribute('href', '/');
    await expect(header.locator('[data-ldc-logo]')).toHaveCount(1);
    await expect(hero.locator('[data-ldc-logo]')).toHaveCount(0);
    await expect(hero.getByText('Lucian D. Crainic', { exact: true })).toHaveCount(0);
    await expect(page.locator('[data-lab-trigger]')).toHaveCount(0);
  });
});

test.describe('From Signal to Insight system trace', () => {
  test('runs by keyboard without overlap or network activity and leaves navigation available', async ({
    page
  }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const trace = page.locator('[data-system-trace]');
    const run = page.getByRole('button', { name: 'Run system trace' });
    const runtimeRequests: string[] = [];
    const sockets: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      const isLocalAsset = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(path);
      if (['fetch', 'xhr'].includes(request.resourceType()) && !isLocalAsset) {
        runtimeRequests.push(request.url());
      }
    });
    page.on('websocket', (socket) => sockets.push(socket.url()));

    await page.evaluate(() => {
      const root = document.querySelector('[data-system-trace]');
      if (!root) return;
      (window as typeof window & { traceCompletions?: number }).traceCompletions = 0;
      root.addEventListener('ldc:system-trace-complete', () => {
        const state = window as typeof window & { traceCompletions?: number };
        state.traceCompletions = (state.traceCompletions ?? 0) + 1;
      });
    });

    await run.focus();
    await page.keyboard.press('Enter');
    await expect(run).toBeDisabled();
    await run.evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(trace).toHaveAttribute('data-trace-state', 'complete', {
      timeout: 7_000
    });
    await expect(run).toBeEnabled();
    await expect(trace.locator('[data-trace-element][data-state="complete"]')).toHaveCount(
      await trace.locator('[data-trace-element]').count()
    );
    await expect(trace.locator('[data-system-trace-status]')).toContainText(
      'Verified. Measured. Documented'
    );
    expect(
      await page.evaluate(
        () => (window as typeof window & { traceCompletions?: number }).traceCompletions
      )
    ).toBe(1);
    expect(runtimeRequests).toEqual([]);
    expect(sockets).toEqual([]);
    await expect(
      page.getByRole('link', { name: 'Lucian D. Crainic', exact: true }).first()
    ).toBeEnabled();
    await expect(page.getByRole('link', { name: 'Explore engineering work' })).toBeEnabled();
  });

  test('uses an immediate complete state for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const trace = page.locator('[data-system-trace]');
    await page.getByRole('button', { name: 'Run system trace' }).click();

    await expect(trace).toHaveAttribute('data-trace-state', 'complete');
    await expect(trace.locator('[data-trace-element][data-state="complete"]')).toHaveCount(
      await trace.locator('[data-trace-element]').count()
    );
    await expect(trace.locator('[data-system-trace-status]')).toContainText(
      'Verified. Measured. Documented'
    );
    await expect(page.locator('[data-section-trace]')).toHaveCount(0);
  });
});
