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
