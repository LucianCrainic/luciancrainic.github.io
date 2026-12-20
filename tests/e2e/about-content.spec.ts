import { expect, test } from '@playwright/test';

test.describe('About identity and CV-derived content', () => {
  test.beforeEach(async ({ page }) => {
    const response = await page.goto('/about');
    expect(response?.status()).toBe(200);
  });

  test('uses the formal identity, the current role, and approved public contact links', async ({
    page
  }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lucian Dorin Crainic' })
    ).toBeVisible();
    await expect(page.locator('.about-role')).toHaveText('Test Lead · ELT Group');
    await expect(page.getByText('Computer Science MSc Student').first()).toBeVisible();
    // The hero keeps to the role, the bio, and one call to action.
    await expect(page.locator('.about-stats')).toHaveCount(0);
    await expect(page.locator('.about-actions').getByRole('link')).toHaveText(['View my CV']);
    await expect(page.getByRole('link', { name: 'View my CV' })).toHaveAttribute('href', '/cv');
    // The page ends with the research bridge, not a separate CV band.
    await expect(page.locator('.about-cta')).toHaveCount(0);
    await expect(page.getByText('Everything above, on one page.')).toHaveCount(0);
    await expect(page.locator('.about-photo img')).toHaveAttribute(
      'src',
      '/images/profile/lucian-crainic.webp'
    );
    await expect(page.locator('.about-photo img')).toHaveAttribute(
      'alt',
      'Portrait of Lucian Dorin Crainic smiling, wearing a navy blazer over a light blue shirt'
    );

    await expect(page.getByRole('link', { name: /GitHub/ }).first()).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic'
    );
    await expect(page.getByRole('link', { name: /LinkedIn/ }).first()).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/lucian-dorin-crainic-705510183/'
    );
    await expect(page.getByRole('link', { name: 'Email' }).first()).toHaveAttribute(
      'href',
      'mailto:crainic.lucian@gmail.com'
    );
  });

  test('links every section from the on-page navigation', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'On this page' });
    const targets = await nav
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')));

    expect(targets).toEqual([
      '#experience',
      '#toolbox',
      '#beyond-work',
      '#life',
      '#research-bridge'
    ]);
    for (const target of targets) {
      await expect(page.locator(target!)).toHaveCount(1);
    }
  });

  test('fills each on-page link as its section is read', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'On this page' });
    const progress = (id: string) =>
      nav
        .locator(`[data-section-link="${id}"]`)
        .evaluate((link) => Number(link.style.getPropertyValue('--progress') || 0));

    await page.locator('#beyond-work').evaluate((section) => {
      window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY });
    });
    await expect(nav.locator('[aria-current="location"]')).toHaveAttribute('href', '#beyond-work');
    // Sections above are read through; sections below have not started.
    await expect.poll(() => progress('experience')).toBe(1);
    await expect.poll(() => progress('research-bridge')).toBe(0);

    // At the end of the page the last section is current and fully read.
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight }));
    await expect(nav.locator('[aria-current="location"]')).toHaveAttribute(
      'href',
      '#research-bridge'
    );
    await expect.poll(() => progress('research-bridge')).toBe(1);
  });

  test('walks the career path as keyboard-operable tabs, current role first', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 2, name: 'From running tests to leading them.' })
    ).toBeVisible();

    const career = page.locator('[data-career]');
    const tabs = career.getByRole('tab');
    await expect(tabs.locator('.career__role')).toHaveText(['Junior SDET', 'SDET', 'Test Lead']);
    await expect(tabs.locator('.career__team')).toHaveText([
      'Hands-on testing, embedded sensor systems',
      'ESM System',
      'Radar ESM & RWR Systems'
    ]);
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');

    const lead = career.getByRole('tabpanel');
    await expect(lead).toHaveCount(1);
    await expect(lead.getByRole('heading', { level: 3, name: 'Test Lead' })).toBeVisible();
    await expect(lead.getByText('Radar ESM & RWR Systems')).toBeVisible();
    await expect(lead.locator('time[datetime="2025-10"]')).toHaveText('October 2025');
    await expect(lead.getByText('Present', { exact: true })).toBeVisible();
    await expect(lead.locator('abbr[title="Electronic Support Measures"]').first()).toHaveText(
      'ESM'
    );
    await expect(lead.locator('abbr[title="Radar Warning Receiver"]').first()).toHaveText('RWR');

    // Responsibilities stay folded until asked for.
    const details = lead.locator('details');
    await expect(details.locator('li').first()).toBeHidden();
    await details.locator('summary').click();
    await expect(details.locator('li')).toHaveCount(4);

    // Arrow keys move between roles and wrap.
    await tabs.nth(2).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    const sdet = career.getByRole('tabpanel');
    await expect(
      sdet.getByRole('heading', { level: 3, name: 'Software Development Engineer in Test' })
    ).toBeVisible();
    await expect(sdet.locator('.career__improvements li').first()).toContainText(
      /24 hours.*under 2 hours/
    );
    await page.keyboard.press('End');
    await expect(tabs.nth(2)).toBeFocused();

    // The regression trajectory spans all three steps and lights the selected role.
    const rows = career.locator('.trajectory__row');
    await expect(rows.locator('.trajectory__value')).toHaveText([
      '1 week',
      'under 24 hours',
      'under 2 hours'
    ]);
    await tabs.nth(0).click();
    await expect(rows.nth(1)).toHaveAttribute('data-active', '');
  });

  test('filters the toolbox by role without hiding any tool', async ({ page }) => {
    const toolbox = page.locator('[data-toolbox]');
    for (const group of [
      'Languages',
      'Testing',
      'CI/CD and infrastructure',
      'Requirements and standards'
    ]) {
      await expect(toolbox.getByRole('heading', { level: 3, name: group })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Current HPC and thesis tools' })).toHaveCount(
      0
    );

    const tools = toolbox.locator('.toolbox__tool');
    const total = await tools.count();
    await toolbox.getByRole('button', { name: 'SDET', exact: true }).click();
    await expect(toolbox.getByRole('button', { name: 'SDET', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(tools).toHaveCount(total);
    await expect(toolbox.locator('.toolbox__tool[data-match]')).toContainText([
      'Python',
      'C++',
      'Boost',
      'ZeroMQ'
    ]);
    await expect(toolbox.locator('[data-toolbox-status]')).toHaveText(/tools highlighted for SDET/);
  });

  test('shows the tools built beyond the daily brief as a showcase', async ({ page }) => {
    const showcase = page.locator('[data-side-tools]');
    // Only the tools built and published: no upstream card, no unannounced or restarting tool.
    await expect(showcase.getByRole('heading', { level: 3 })).toHaveText(['RobotRun', 'JSONBro']);
    const robotrun = showcase.locator('[data-tool="robotrun"]');
    await expect(robotrun).toContainText('Robot Framework test explorer');
    await expect(robotrun).toContainText('In development');
    await expect(robotrun.getByRole('link', { name: /Repository/ })).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic/robotrun'
    );
    await expect(showcase).not.toContainText('Robot Visual');
    await expect(showcase).not.toContainText('Robot Framework core');

    const jsonbro = showcase.locator('[data-tool="jsonbro"]');
    await expect(jsonbro.getByRole('link', { name: /VS Code Marketplace/ })).toHaveAttribute(
      'href',
      'https://marketplace.visualstudio.com/items?itemName=LucianDCrainic.jsonbro'
    );
    await expect(jsonbro.locator('.showcase__roadmap li')).toContainText([
      'VS Code extension',
      'Website'
    ]);

    await expect(jsonbro).toContainText('Shipped');
    // Previews are illustrations, hidden from assistive technology.
    await expect(showcase.locator('.preview:not([aria-hidden="true"])')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Jarvis: Personal Moodle Exam Assistant' })
    ).toHaveCount(0);
  });

  test('shows languages and interests, and bridges to the research view', async ({ page }) => {
    for (const language of ['Italian', 'Romanian', 'English']) {
      await expect(page.locator('.life__language', { hasText: language })).toBeVisible();
    }
    await expect(page.getByText('Nature photography')).toBeVisible();

    const bridge = page.locator('[data-view-crosslink="research"]');
    await expect(bridge.getByRole('link', { name: /Open the research view/ })).toHaveAttribute(
      'href',
      '/research#education'
    );
    await expect(bridge.getByRole('link', { name: /Switch to Research/ })).toHaveAttribute(
      'href',
      '/research'
    );
    await expect(bridge.getByRole('link', { name: /Research projects/ })).toHaveAttribute(
      'href',
      '/research/projects'
    );
    await expect(bridge).not.toContainText('Different systems');
  });

  test('does not expose a telephone contact in public HTML', async ({ page }) => {
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    expect(await page.content()).not.toMatch(/\+39[\s().-]*\d/);
  });
});
