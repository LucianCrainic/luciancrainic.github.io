import { expect, test } from '@playwright/test';

const draftArticlePath = '/blog/understanding-llm-inference-bottlenecks';

test.describe('blog index and draft visibility', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/blog');
    await expect(page.locator('[data-blog-filter][data-initialized="true"]')).toBeVisible();
  });

  test('shows the zero-post state without treating it as a failed filter', async ({ page }) => {
    await expect(page.locator('[data-blog-result-count]')).toHaveText('0 articles');
    await expect(page.locator('[data-blog-card]')).toHaveCount(0);
    await expect(page.locator('.no-posts')).toBeVisible();
    await expect(page.locator('[data-blog-empty]')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Writing is being prepared.' })).toBeVisible();
  });

  test('keeps draft articles out of production routes and RSS', async ({ page, request }) => {
    const articleResponse = await request.get(draftArticlePath);
    expect(articleResponse.status()).toBe(404);

    const rssResponse = await request.get('/rss.xml');
    expect(rssResponse.ok()).toBe(true);
    expect(await rssResponse.text()).not.toContain('Understanding LLM Inference Bottlenecks');

    await expect(page.locator('script[type="application/ld+json"]')).not.toContainText(
      'Understanding LLM Inference Bottlenecks'
    );
  });
});
