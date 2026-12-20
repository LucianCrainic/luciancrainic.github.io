import { expect, test } from '@playwright/test';

test.describe('homepage redesign', () => {
  test('keeps the workspace scene and professional story available without JavaScript', async ({
    browser,
    baseURL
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
      await expect(staticPage.locator('.hero-visual workspace-scene')).toHaveCount(1);
      await expect(staticPage.locator('[data-workspace-stage]')).toHaveAttribute(
        'aria-label',
        /writing and running software tests/
      );
      await expect(staticPage.locator('[data-robot-test-execution]')).toHaveCount(0);
      await expect(staticPage.locator('#current-research')).toHaveCount(0);
      await expect(staticPage.locator('#current-role')).toContainText('MIL-STD-498 · DO-178C');
      await expect(staticPage.locator('#current-role')).toContainText(
        'Python · C++ · Robot Framework · GitLab · Docker · Kubernetes'
      );
      // The view menu is a native <details> disclosure, so it opens without JavaScript.
      const viewSwitch = staticPage.getByRole('navigation', { name: 'Site view' });
      await viewSwitch.locator('summary').click();
      await expect(viewSwitch.getByRole('link', { name: 'Research' })).toHaveAttribute(
        'href',
        '/research'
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
    expect(mainSections[0]).toEqual({ className: 'hero', id: '' });
    expect(mainSections.findIndex((section) => section.className.includes('focus-areas'))).toBe(1);
    expect(mainSections.findIndex((section) => section.id === 'current-role')).toBe(2);
    expect(mainSections.findIndex((section) => section.id === 'engineering-work')).toBe(3);
    expect(mainSections.findIndex((section) => section.className.includes('about-preview'))).toBe(
      4
    );
    expect(mainSections.at(-1)?.className).toContain('view-crosslink');
    expect(mainSections.some((section) => section.id === 'current-research')).toBe(false);
    await expect(page.locator('.view-crosslink__bridge')).toHaveText(
      'Different systems. The same discipline: control the input, observe the execution, measure the result.'
    );
    await expect(page.locator('[data-view-crosslink="research"] a.button')).toHaveAttribute(
      'href',
      '/research'
    );

    const focusAreas = page.locator('[data-focus-area]');
    await expect(focusAreas).toHaveCount(3);
    await expect(page.locator('[data-focus-area="verify"]')).toContainText(
      'Requirements-driven verification for embedded software and radar systems.'
    );
    await expect(page.locator('[data-focus-area="simulate"]')).toContainText(
      'Python and C++ tools that reproduce system interactions and operational states.'
    );
    await expect(page.locator('[data-focus-area="automate"]')).toContainText(
      'CI/CD pipelines that run test suites in parallel and keep delivery repeatable.'
    );
    const focusTechnologies = await focusAreas.evaluateAll((areas) =>
      areas.map((area) =>
        [...area.querySelectorAll('.focus-area__technologies > span')].map(
          (technology) => technology.textContent?.trim() ?? ''
        )
      )
    );
    expect(focusTechnologies).toEqual([
      ['Robot Framework', 'Test plans', 'Test cases'],
      ['Python', 'C++', 'System simulators'],
      ['GitLab CI/CD', 'Docker', 'Kubernetes']
    ]);

    const columnCount = await page
      .locator('.focus-area-grid')
      .evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    expect(columnCount).toBe(isMobile ? 1 : 3);

    if (isMobile) {
      const copyBox = await page.locator('.hero-copy').boundingBox();
      const visualBox = await page.locator('.hero-visual').boundingBox();
      expect(copyBox).not.toBeNull();
      expect(visualBox).not.toBeNull();
      expect(visualBox!.y).toBeGreaterThan(copyBox!.y + copyBox!.height);
    }
  });

  test('uses a two-column engineering-work grid at tablet width', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'One tablet breakpoint check is sufficient.');
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');

    const columnCount = await page
      .locator('.home-project-grid')
      .evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    expect(columnCount).toBe(2);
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
