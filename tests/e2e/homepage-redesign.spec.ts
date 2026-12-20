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
      // Without JavaScript the focus-area demos show their finished runs and no replay controls.
      await expect(staticPage.locator('[data-demo="robot"]')).toContainText('| PASS |');
      await expect(staticPage.locator('[data-demo="log"]')).toContainText('CBIT reported fault');
      await expect(
        staticPage.locator('[data-demo="pipeline"] .job-icon--passed:visible')
      ).toHaveCount(5);
      await expect(staticPage.locator('[data-demo-replay]:visible')).toHaveCount(0);
      await expect(staticPage.locator('[data-focus-area] a')).toHaveCount(0);
      await expect(staticPage.locator('#current-role')).toContainText('MIL-STD-498 · DO-178C');
      await expect(
        staticPage.getByRole('list', { name: 'Technology stack' }).getByRole('listitem')
      ).toHaveText(['Python', 'C++', 'Robot Framework', 'GitLab', 'Docker', 'Kubernetes']);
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
        [...area.querySelectorAll('.focus-area__technologies > li')].map(
          (technology) => technology.textContent?.trim() ?? ''
        )
      )
    );
    expect(focusTechnologies).toEqual([
      ['Robot Framework', 'Test plans', 'Test cases'],
      ['Python', 'C++', 'System simulators'],
      ['GitLab CI/CD', 'Docker', 'Kubernetes']
    ]);

    await expect(page.locator('[data-focus-area] focus-demo')).toHaveCount(3);
    // Power On Sensor, Run Power-On BIT, and Should Be Equal are highlighted as keyword calls.
    await expect(page.locator('[data-demo="robot"] .rf-keyword')).toHaveCount(3);
    await expect(page.locator('[data-demo="pipeline"] .pipeline-demo__job')).toHaveCount(5);
    // Every role technology with a brand or practice glyph carries an icon.
    await expect(page.locator('.focus-area__technologies [data-tech-icon]')).toHaveCount(9);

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

  test('plays the log and pipeline in view and runs the Robot test on Play', async ({ page }) => {
    await page.goto('/');

    // Panes stack on narrow screens, so bring each demo into view in turn.
    for (const kind of ['log', 'pipeline']) {
      const demo = page.locator(`focus-demo[data-demo="${kind}"]`);
      await demo.scrollIntoViewIfNeeded();
      await expect(demo).toHaveAttribute('data-state', 'playing');
    }
    await expect(page.locator('[data-demo-replay]:visible')).toHaveCount(3);

    const lastJob = page.locator('[data-demo="pipeline"] .job-icon--passed').last();
    await expect(lastJob).toHaveCSS('opacity', '1', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Retry the pipeline' }).click();
    await expect(lastJob).toHaveCSS('opacity', '0');
    await expect(lastJob).toHaveCSS('opacity', '1', { timeout: 10_000 });

    // The Robot file is always shown in full; only Play runs the test in the terminal panel.
    const robot = page.locator('focus-demo[data-demo="robot"]');
    const pass = robot.locator('.robot-demo__status--pass');
    await robot.scrollIntoViewIfNeeded();
    await expect(robot).toHaveAttribute('data-state', 'ready');
    await expect(robot.locator('.rf-keyword').first()).toHaveCSS('opacity', '1');
    await expect(pass).toHaveCSS('opacity', '0');
    await robot.getByRole('button', { name: 'Run T01.robot' }).click();
    await expect(robot).toHaveAttribute('data-state', 'playing');
    await expect(pass).toHaveCSS('opacity', '1', { timeout: 5_000 });
  });

  test('shows finished demos without replay controls under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('.focus-areas').scrollIntoViewIfNeeded();

    await expect(page.locator('focus-demo[data-animate]')).toHaveCount(0);
    await expect(page.locator('[data-demo-replay]:visible')).toHaveCount(0);
    await expect(page.locator('[data-demo="pipeline"] .job-icon--passed').last()).toHaveCSS(
      'opacity',
      '1'
    );
    await expect(page.locator('[data-demo="robot"] .robot-demo__status--pass')).toHaveCSS(
      'opacity',
      '1'
    );
  });

  test('shows the current role as a fetch panel and the Robot Framework ecosystem as a graph', async ({
    page
  }) => {
    await page.goto('/');

    const fetch = page.locator('[data-role-fetch]');
    await expect(fetch).toContainText('lucian@elt-group');
    await expect(fetch.locator('dt')).toContainText(['Role', 'Host', 'Uptime', 'Standards']);
    await expect(fetch.locator('time')).toHaveAttribute('datetime', '2024-01');
    await expect(fetch.getByRole('link', { name: /Sapienza/ })).toHaveAttribute(
      'href',
      '/research'
    );

    const ecosystem = page.locator('[data-highlight="robot-framework"]');
    await expect(ecosystem.getByRole('heading', { level: 3 })).toHaveText(
      'Robot Framework ecosystem'
    );
    await expect(ecosystem.locator('.ecosystem__commit')).toHaveCount(4);
    await expect(
      ecosystem.getByRole('link', { name: 'robotframework/robotframework' })
    ).toHaveAttribute('href', 'https://github.com/robotframework/robotframework');
    await expect(ecosystem.getByRole('link', { name: 'robot-visual' })).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic/robot-visual'
    );
    await expect(ecosystem.getByRole('link', { name: 'FSM2Suites' })).toHaveAttribute(
      'href',
      'https://github.com/struggling-student/FSM2Suites'
    );
    await expect(
      ecosystem.getByRole('link', { name: /Fork with my contributions/ })
    ).toHaveAttribute('href', 'https://github.com/LucianCrainic/robotframework');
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
