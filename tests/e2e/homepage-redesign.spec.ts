import { expect, test } from '@playwright/test';

test.describe('homepage redesign', () => {
  test('keeps the full professional and research story available without JavaScript', async ({
    browser,
    baseURL,
    isMobile
  }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const staticPage = await context.newPage();

    try {
      await staticPage.goto('/');

      await expect(
        staticPage.getByRole('heading', {
          level: 1,
          name: 'Engineering confidence. Measuring performance.'
        })
      ).toBeVisible();
      const namedDiagram = staticPage.locator(
        'svg[aria-labelledby="signal-to-insight-title signal-to-insight-description"]'
      );
      await expect(namedDiagram).toHaveCount(1);
      await expect(staticPage.locator('.system-trace__canvas')).toBeVisible();
      await expect(
        staticPage.locator(isMobile ? '.system-trace__mobile' : '.system-trace__desktop')
      ).toBeVisible();
      await expect(staticPage.locator('#signal-to-insight-title')).toHaveText(
        'From Signal to Insight'
      );
      await expect(staticPage.locator('[data-system-trace-summary]')).toContainText(
        'radar signal and embedded DUT'
      );
      await expect(staticPage.locator('[data-system-trace-summary]')).toContainText(
        'C++ simulator, Python test infrastructure, Robot Framework'
      );
      await expect(staticPage.locator('[data-system-trace-summary]')).toContainText(
        'LLM inference request to a scheduler, CPU compute, High-Bandwidth Memory'
      );
      await expect(staticPage.locator('[data-system-trace-summary]')).toContainText(
        'correctness, latency, throughput, and efficiency'
      );
      await expect(staticPage.locator('[data-system-trace]')).toHaveAttribute(
        'data-trace-state',
        'ready'
      );
    } finally {
      await context.close();
    }
  });

  test('renders the requested section sequence and responsive focus-area structure', async ({
    page,
    isMobile
  }) => {
    await page.goto('/');

    const mainSections = await page.locator('main > section').evaluateAll((sections) =>
      sections.map((section) => ({
        className: section.className,
        id: section.id
      }))
    );
    expect(mainSections).toEqual([
      { className: 'hero', id: '' },
      { className: 'focus-areas section--compact', id: '' },
      { className: 'section', id: 'engineering-work' },
      { className: 'research-section section', id: 'current-research' },
      { className: 'section', id: '' },
      { className: 'about-preview section--compact', id: '' }
    ]);

    const focusAreas = page.locator('[data-focus-area]');
    await expect(focusAreas).toHaveCount(3);
    await expect(page.locator('[data-focus-area="verify"]')).toContainText(
      'Requirements-driven verification for embedded software and radar systems.'
    );
    await expect(page.locator('[data-focus-area="simulate"]')).toContainText(
      'Python and C++ tools that reproduce system interactions and operational states.'
    );
    await expect(page.locator('[data-focus-area="measure"]')).toContainText(
      'Performance research for LLM inference across CPU and memory architectures.'
    );

    const columnCount = await page
      .locator('.focus-area-grid')
      .evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    expect(columnCount).toBe(isMobile ? 1 : 3);

    const desktopTrace = page.locator('.system-trace__desktop');
    const mobileTrace = page.locator('.system-trace__mobile');
    if (isMobile) {
      await expect(desktopTrace).toBeHidden();
      await expect(mobileTrace).toBeVisible();
      const copyBox = await page.locator('.hero-copy').boundingBox();
      const visualBox = await page.locator('.hero-visual').boundingBox();
      expect(copyBox).not.toBeNull();
      expect(visualBox).not.toBeNull();
      expect(visualBox!.y).toBeGreaterThan(copyBox!.y + copyBox!.height);
    } else {
      await expect(desktopTrace).toBeVisible();
      await expect(mobileTrace).toBeHidden();
    }
  });

  test('replaces the numbered rail with a progress line contained by native navigation', async ({
    page
  }) => {
    await page.goto('/');

    const progress = page.locator('[data-page-progress]');
    await expect(page.locator('[data-section-trace]')).toHaveCount(0);
    await expect(progress).toHaveAttribute('data-visible', 'false');

    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, document.documentElement.scrollHeight / 2);
    });
    await expect(progress).toHaveAttribute('data-visible', 'true');

    const geometry = await page.evaluate(() => {
      const headerElement = document.querySelector<HTMLElement>('[data-site-header]');
      const progressElement = document.querySelector<HTMLElement>('[data-page-progress]');
      if (!headerElement || !progressElement) return null;
      const headerRect = headerElement.getBoundingClientRect();
      const progressRect = progressElement.getBoundingClientRect();
      return {
        headerTop: headerRect.top,
        headerBottom: headerRect.bottom,
        progressTop: progressRect.top,
        progressBottom: progressRect.bottom,
        progressHeight: progressRect.height,
        progressValue: progressElement.style.getPropertyValue('--page-progress'),
        scrollY: window.scrollY,
        bodyOverflowY: getComputedStyle(document.body).overflowY
      };
    });

    expect(geometry).not.toBeNull();
    expect(geometry!.scrollY).toBeGreaterThan(0);
    expect(Number(geometry!.progressValue)).toBeGreaterThan(0);
    expect(geometry!.progressHeight).toBeLessThanOrEqual(2);
    expect(geometry!.progressTop).toBeGreaterThanOrEqual(geometry!.headerTop);
    expect(geometry!.progressBottom).toBeLessThanOrEqual(geometry!.headerBottom + 1);
    expect(geometry!.bodyOverflowY).not.toBe('hidden');

    await page.goto('/about');
    await expect(page.locator('[data-page-progress]')).toHaveCount(0);
  });
});
