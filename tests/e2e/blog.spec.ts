import { expect, test, type Page } from '@playwright/test';

/** Switches theme with the header's buttons, which live in the navigation menu on mobile. */
async function useTheme(page: Page, isMobile: boolean, theme: 'light' | 'dark'): Promise<void> {
  if (isMobile) await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('button', { name: `Use ${theme} theme` }).click();
  if (isMobile) await page.getByRole('button', { name: 'Close navigation menu' }).click();
}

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

  test('renders the complete article format accessibly', async ({ page, request, isMobile }) => {
    await page.goto(articlePath);

    await expect(page.locator('.expressive-code')).toHaveCount(3);
    await expect(page.getByText('bandwidth.cpp', { exact: true })).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
    await expect(page.locator('.article-alert')).toHaveCount(2);
    await expect(page.locator('.article-alert--note')).toContainText('Note');
    await expect(page.locator('.article-alert--tip')).toContainText('Tip');
    await expect(page.getByText('[!NOTE]', { exact: true })).toHaveCount(0);
    await expect(page.getByText('[!TIP]', { exact: true })).toHaveCount(0);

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
      0
    );
    const mermaidPicture = page.locator('[data-mermaid-picture]');
    await expect(mermaidPicture).toHaveAttribute('tabindex', '0');
    await expect(mermaidPicture).toHaveAttribute('data-mermaid-theme', 'light');
    await expect(mermaidPicture.locator('source')).toHaveAttribute('media', 'not all');
    const mermaidBox = await mermaid.boundingBox();
    expect(mermaidBox?.height).toBeGreaterThan(300);
    expect(mermaidBox?.height).toBeLessThan(900);

    await useTheme(page, isMobile, 'dark');
    await expect(mermaidPicture).toHaveAttribute('data-mermaid-theme', 'dark');
    await expect(mermaidPicture.locator('source')).toHaveAttribute('media', 'all');
    await useTheme(page, isMobile, 'light');
    await expect(mermaidPicture).toHaveAttribute('data-mermaid-theme', 'light');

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

    const replay = page.getByRole('button', {
      name: 'Replay animation: Three token-state signals move once from the KV cache toward the decode step'
    });
    await expect(replay).toBeVisible();
    await replay.click();
    await expect(
      page.getByAltText(
        'Three token-state signals move once from the KV cache toward the decode step'
      )
    ).toHaveAttribute('src', /[?&]replay=1/);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(replay).toBeHidden();
  });
});
