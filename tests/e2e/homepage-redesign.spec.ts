import { expect, test } from '@playwright/test';

test.describe('homepage redesign', () => {
  test('keeps the Robot test workflow and research story available without JavaScript', async ({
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
      const execution = staticPage.locator('[data-robot-test-execution]');
      await expect(execution).toHaveAttribute('data-execution-state', 'idle');
      await expect(
        staticPage.locator('[data-source-line="test-case"][data-source-language="robot"]')
      ).toContainText('T01-TC01 Verify SUT Responds Before Coffee Timeout');
      await expect(staticPage.locator('[data-test-terminal]')).toContainText(
        '$ robot -t "T01-TC01" test.robot'
      );
      await expect(staticPage.locator('[data-test-summary]')).toContainText(
        'This editor example demonstrates a Robot Framework BDD test calling a Python keyword library'
      );
      await expect(staticPage.locator('[data-test-summary]')).toContainText(
        'C++ simulator, an embedded Software Under Test, and a firmware response'
      );
      await expect(staticPage.locator('[data-source-panel="robot"]')).toBeVisible();
      await expect(staticPage.locator('[data-source-panel="python"]')).toBeVisible();
      await expect(staticPage.locator('[data-source-panel="robot"]')).toContainText(
        'Library           keywords.EmbeddedSystemKeywords'
      );
      await expect(staticPage.locator('[data-source-panel="robot"]')).toContainText(
        'Given Simulator Connection Is Open'
      );
      await expect(staticPage.locator('[data-source-panel="robot"]')).toContainText(
        'Then SUT Response Status Should Be    ${EXPECTED_STATUS}'
      );
      await expect(staticPage.locator('[data-source-panel="robot"]')).not.toContainText('[Tags]');
      await expect(staticPage.locator('[data-source-panel="python"]')).toContainText(
        'def system_health_is_requested(self) -> None:'
      );
      await expect(staticPage.locator('[data-source-panel="python"]')).toContainText(
        'self.response_status = client.receive()["status"]'
      );
      await expect(staticPage.locator('[data-file-icon="robot"]')).not.toHaveCount(0);
      await expect(staticPage.locator('[data-file-icon="python"]')).not.toHaveCount(0);
      await expect(staticPage.locator('[data-file-icon="cplusplus"]')).toHaveCount(1);
      await expect(staticPage.locator('[data-test-result]')).toHaveCount(0);
      await expect(staticPage.locator('[data-completed]')).toHaveCount(0);
      await expect(
        staticPage.getByRole('button', {
          name: 'Run T01-TC01 Verify SUT Responds Before Coffee Timeout'
        })
      ).toBeDisabled();
      await expect(staticPage.locator('#current-research')).toContainText(
        'Slurm workloads · CPU inference · HBM'
      );
      await expect(staticPage.locator('#current-research')).toContainText(
        'Correctness · Latency · Throughput · Memory bandwidth'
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
    expect(mainSections.findIndex((section) => section.id === 'current-research')).toBe(1);
    expect(mainSections.findIndex((section) => section.className.includes('focus-areas'))).toBe(2);
    expect(mainSections.findIndex((section) => section.id === 'engineering-work')).toBe(3);
    expect(mainSections.at(-1)?.className).toContain('about-preview');
    await expect(page.locator('.research-bridge')).toHaveText(
      'Different systems. The same discipline: control the input, observe the execution, measure the result.'
    );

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
      ['HPC', 'CPU inference', 'HBM']
    ]);

    const columnCount = await page
      .locator('.focus-area-grid')
      .evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    expect(columnCount).toBe(isMobile ? 1 : 3);

    const executionBody = page.locator('.workbench-main');
    const executionColumnCount = await executionBody.evaluate(
      (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
    );
    expect(executionColumnCount).toBe(1);
    const terminalBox = await page.locator('.test-terminal').boundingBox();
    const sourceBox = await page.locator('[data-source-viewer]').boundingBox();
    expect(terminalBox).not.toBeNull();
    expect(sourceBox).not.toBeNull();
    expect(terminalBox!.y).toBeGreaterThanOrEqual(sourceBox!.y + sourceBox!.height - 1);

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
