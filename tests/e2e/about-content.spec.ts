import { expect, test } from '@playwright/test';

test.describe('About identity and CV-derived content', () => {
  test.beforeEach(async ({ page }) => {
    const response = await page.goto('/about');
    expect(response?.status()).toBe(200);
  });

  test('uses the formal identity and approved public contact links', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lucian Dorin Crainic' })
    ).toBeVisible();
    await expect(page.getByText('Software Development Engineer in Test').first()).toBeVisible();
    await expect(page.getByText('Computer Science MSc Student')).toBeVisible();
    await expect(page.locator('#research-focus')).toHaveCount(0);
    await expect(page.locator('.about-photo img')).toHaveAttribute(
      'src',
      '/images/profile/lucian-crainic.webp'
    );
    await expect(page.locator('.about-photo img')).toHaveAttribute(
      'alt',
      'Portrait of Lucian Dorin Crainic wearing a dark suit and tie'
    );

    await expect(page.getByRole('link', { name: /GitHub/ }).first()).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic'
    );
    await expect(page.getByRole('link', { name: /LinkedIn/ }).first()).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/lucian-dorin-crainic'
    );
    await expect(page.getByRole('link', { name: 'Email' }).first()).toHaveAttribute(
      'href',
      'mailto:crainic.lucian@gmail.com'
    );
  });

  test('renders factual experience with accessible technical abbreviations', async ({ page }) => {
    const experience = page
      .getByRole('heading', { level: 2, name: 'Verification as an engineering system.' })
      .locator('xpath=following::article[1]');

    await expect(
      experience.getByRole('heading', { name: 'Software Development Engineer in Test' })
    ).toBeVisible();
    await expect(experience.getByText('ELT Group', { exact: true })).toBeVisible();
    await expect(experience.locator('time[datetime="2024-01"]').first()).toHaveText('January 2024');
    await expect(experience.getByText('Present')).toBeVisible();
    await expect(experience.locator('ul.responsibility-list > li')).toHaveCount(7);
    await expect(
      experience.locator('abbr[title="Radar Electronic Support Measures"]').first()
    ).toHaveText('RESM');
    await expect(
      experience.locator('abbr[title="Electronic Support Measures"]').first()
    ).toHaveText('ESM');
    await expect(experience.locator('abbr[title="Electronic Intelligence"]').first()).toHaveText(
      'ELINT'
    );
    await expect(experience.locator('abbr[title="Continuous Built-In Test"]').first()).toHaveText(
      'CBIT'
    );
  });

  test('keeps professional skills, open source, and languages on the work-side page', async ({
    page
  }) => {
    await expect(page.locator('#experience')).toBeVisible();

    for (const group of [
      'Programming languages',
      'Frameworks and libraries',
      'DevOps and automation',
      'Requirements and project tools',
      'Testing'
    ]) {
      await expect(page.getByRole('heading', { level: 3, name: group })).toBeVisible();
    }
    await expect(
      page.getByRole('heading', { level: 3, name: 'Current HPC and thesis tools' })
    ).toHaveCount(0);

    await expect(page.getByRole('heading', { name: 'Robot Framework', level: 3 })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Jarvis: Personal Moodle Exam Assistant' })
    ).toHaveCount(0);

    await expect(page.getByText('Italian', { exact: true })).toBeVisible();
    await expect(page.getByText('Romanian', { exact: true })).toBeVisible();
    await expect(page.getByText('English', { exact: true })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'M.Sc. in Computer Science' })).toHaveCount(0);
    await expect(page.getByText('Nature photography')).toHaveCount(0);
    await expect(
      page.locator('[data-view-crosslink="research"]').getByRole('link', {
        name: 'Open the research view'
      })
    ).toHaveAttribute('href', '/research#education');
  });

  test('does not expose a telephone contact in public HTML', async ({ page }) => {
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    expect(await page.content()).not.toMatch(/\+39[\s().-]*\d/);
  });
});
