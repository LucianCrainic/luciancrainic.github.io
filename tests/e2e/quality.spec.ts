import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, expectNoHorizontalOverflow } from './helpers';

const routes = [
  { name: 'home', path: '/', status: 200 },
  { name: 'projects', path: '/projects', status: 200 },
  { name: 'research overview', path: '/research', status: 200 },
  { name: 'research projects', path: '/research/projects', status: 200 },
  { name: 'blog index', path: '/blog', status: 200 },
  {
    name: 'published blog article',
    path: '/blog/understanding-llm-inference-bottlenecks',
    status: 200
  },
  { name: 'about', path: '/about', status: 200 },
  { name: 'CV', path: '/cv', status: 200 },
  { name: 'custom 404', path: '/missing-page-for-quality-e2e', status: 404 }
] as const;

test.describe('automated accessibility', () => {
  for (const route of routes) {
    test(`${route.name} has no detectable Axe violations`, async ({ page }) => {
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(route.status);
      await expect(page.locator('main')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('responsive layout containment', () => {
  for (const route of routes) {
    test(`${route.name} does not create horizontal page overflow`, async ({ page, isMobile }) => {
      const widths = isMobile ? [320, 375, 768] : [1024, 1440];

      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route.path);
        await expect(page.locator('main')).toBeVisible();
        if (route.path.endsWith('/projects')) {
          const details = page.locator('[data-filter-details]');
          if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
            await details.locator('summary').click();
          }
        }
        await expectNoHorizontalOverflow(page);
      }
    });
  }
});
