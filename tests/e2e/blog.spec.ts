import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { firstConfiguredOption, visibleDataValues } from './helpers';

const articlePath = '/blog/understanding-llm-inference-bottlenecks';

async function openFirstArticle(page: Page): Promise<void> {
  const articleLink = page.locator('[data-blog-card] .blog-card__title a').first();
  const href = await articleLink.getAttribute('href');
  expect(href).toMatch(/^\/blog\/[a-z0-9-]+$/);
  await articleLink.click();
  await expect(page).toHaveURL(new RegExp(`${href}/?$`));
}

async function prepareClipboard(
  page: Page,
  context: BrowserContext,
  browserName: string
): Promise<void> {
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: 'http://127.0.0.1:4321'
    });
    return;
  }

  // Playwright WebKit does not expose clipboard permissions. Keep the mobile
  // interaction covered with an observable Clipboard API implementation.
  await page.addInitScript(() => {
    let copiedText = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: async () => copiedText,
        writeText: async (text: string) => {
          copiedText = text;
        }
      }
    });
  });
}

test.describe('blog index and article', () => {
  test('article reading progress updates without changing the document layout', async ({
    page
  }) => {
    await page.goto(articlePath);
    const progress = page.locator('[data-reading-progress]');
    await expect(page.locator('.reading-progress')).toBeVisible();
    await expect(progress).toHaveAttribute('data-initialized', 'true');

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect
      .poll(() =>
        progress.evaluate((element) =>
          Number.parseFloat(
            getComputedStyle(element).getPropertyValue('--reading-progress').trim() || '0'
          )
        )
      )
      .toBeGreaterThan(0.9);
  });

  test('article metadata uses a crawler-safe raster social image', async ({ page }) => {
    await page.goto(articlePath);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      /\/images\/artwork\/social-preview\.png$/
    );
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
      'content',
      /Lucian D\. Crainic portfolio preview/
    );
    await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute(
      'content',
      /Lucian D\. Crainic portfolio preview/
    );
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('/blog');
    await expect(page.locator('[data-blog-filter][data-initialized="true"]')).toBeVisible();
  });

  test('search updates results, empty state, and URL state', async ({ page }) => {
    const search = page.getByRole('searchbox', { name: 'Search articles' });
    await search.fill('definitely-not-an-article-e2e');
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('q') === 'definitely-not-an-article-e2e'
    );
    await expect(page.locator('[data-blog-result-count]')).toHaveText('0 articles');
    await expect(page.locator('[data-blog-empty]')).toBeVisible();
    await expect(page.locator('[data-blog-card]:visible')).toHaveCount(0);

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(search).toHaveValue('');
    await expect(search).toBeFocused();
    await expect(page).toHaveURL((url) => url.search === '');
    await expect(page.locator('[data-blog-card]:visible').first()).toBeVisible();
  });

  test('category filter shows only articles in the selected category', async ({ page }) => {
    const category = page.getByRole('combobox', { name: 'Category', exact: true });
    const option = await firstConfiguredOption(category);
    await category.selectOption(option.value);
    await expect(page).toHaveURL((url) => url.searchParams.get('category') === option.value);

    const values = await visibleDataValues(page.locator('[data-blog-card]'), 'data-category');
    expect(values.length, `Expected an article in category ${option.value}.`).toBeGreaterThan(0);
    expect(values.every((value) => value === option.value)).toBe(true);
  });

  test('article card opens the complete article route', async ({ page }) => {
    const cover = page.locator('[data-blog-card] img');
    await expect(cover).toHaveAttribute(
      'src',
      /understanding-llm-inference-bottlenecks\/cover\.svg(?:\?.*)?$/
    );
    await expect(cover).toHaveAttribute(
      'alt',
      'Abstract diagram of processor tiles connected by flowing memory channels'
    );
    await openFirstArticle(page);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Understanding LLM Inference Bottlenecks'
    );
    await expect(page.locator('#markdown-features')).toContainText('Markdown features');
    await expect(page.locator('article')).toBeVisible();
    await expect(page.locator('.author img')).toHaveAttribute(
      'src',
      '/images/profile/lucian-crainic.webp'
    );
  });

  test('code-copy control writes the selected code block to the clipboard', async ({
    page,
    context,
    browserName
  }) => {
    await prepareClipboard(page, context, browserName);
    await openFirstArticle(page);

    const codeBlock = page.locator('.expressive-code').filter({ hasText: 'double bandwidth_gb_s' });
    await expect(codeBlock).toBeVisible();
    await codeBlock.getByRole('button', { name: 'Copy to clipboard' }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toContain('double bandwidth_gb_s');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('double bandwidth_gb_s');
    expect(copied).toContain('bytes / seconds');
  });

  test('copy-link control copies the canonical current article URL', async ({
    page,
    context,
    browserName
  }) => {
    await prepareClipboard(page, context, browserName);
    await openFirstArticle(page);

    const copyLink = page.locator('[data-copy-link]');
    await expect(copyLink).toHaveAccessibleName('Copy link');
    await copyLink.click();
    await expect(copyLink).toContainText('Link copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  });
});
