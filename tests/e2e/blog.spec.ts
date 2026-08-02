import { expect, test } from '@playwright/test';

const articlePath = '/blog/understanding-llm-inference-bottlenecks';
const articleTitle = 'Example: Understanding LLM Inference Bottlenecks';

test.describe('published blog article', () => {
  test('appears on the index, production route, structured data, and RSS', async ({
    page,
    request
  }) => {
    await page.goto('/blog');
    await expect(page.locator('[data-blog-filter][data-initialized="true"]')).toBeVisible();
    await expect(page.locator('[data-blog-result-count]')).toHaveText('1 article');
    await expect(page.locator('[data-blog-card]')).toHaveCount(1);
    await expect(page.getByRole('link', { name: articleTitle })).toBeVisible();

    const articleResponse = await request.get(articlePath);
    expect(articleResponse.status()).toBe(200);

    const rssResponse = await request.get('/rss.xml');
    expect(rssResponse.ok()).toBe(true);
    expect(await rssResponse.text()).toContain(articleTitle);

    await page.goto(articlePath);
    await expect(page.getByRole('heading', { level: 1, name: articleTitle })).toBeVisible();
    const structuredData = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) => scripts.map((script) => script.textContent ?? '').join('\n'));
    expect(structuredData).toContain(articleTitle);
  });

  test('renders the complete article format accessibly', async ({ page, request }) => {
    await page.goto(articlePath);

    await expect(page.locator('.expressive-code')).toHaveCount(3);
    await expect(page.getByText('bandwidth.cpp', { exact: true })).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();

    await expect(
      page.getByAltText(
        'An inference step moves token state through attention and an MLP before sampling the next token'
      )
    ).toBeVisible();
    await expect(
      page.getByAltText(
        'Three token-state signals move once from the KV cache toward the decode step'
      )
    ).toBeVisible();

    const mermaid = page.locator('picture img[id^="mermaid-"]');
    await expect(mermaid).toHaveCount(1);
    await expect(mermaid).toHaveAttribute(
      'alt',
      'A prompt enters prefill, writes reusable state to the KV cache, and decode repeatedly reads the cache until the response is complete.'
    );
    await expect(page.locator('picture source[media="(prefers-color-scheme: dark)"]')).toHaveCount(
      1
    );

    const disclosure = page.getByText('Why the KV cache matters', { exact: true });
    await expect(disclosure).toBeVisible();
    await disclosure.click();
    await expect(page.getByText('Caching exchanges that repeated work')).toBeVisible();

    const tasks = page.locator('[data-article-body] input[type="checkbox"]');
    await expect(tasks).toHaveCount(3);
    for (let index = 0; index < 3; index += 1) {
      await expect(tasks.nth(index)).toHaveAttribute('aria-label', /task:/);
    }

    const animatedSvgPath = await page
      .getByAltText('Three token-state signals move once from the KV cache toward the decode step')
      .getAttribute('src');
    expect(animatedSvgPath).not.toBeNull();
    const animatedSvg = await request.get(animatedSvgPath!);
    expect(animatedSvg.ok()).toBe(true);
    expect(await animatedSvg.text()).toMatch(/prefers-reduced-motion:\s*reduce/);
  });
});
