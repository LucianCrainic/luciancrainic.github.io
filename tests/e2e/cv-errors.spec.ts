import { expect, test } from '@playwright/test';

const cvDocuments = {
  light: 'Lucian-Crainic-CV-light.pdf',
  dark: 'Lucian-Crainic-CV-dark.pdf'
} as const;

const viewerUrl = (filename: string) =>
  `/cv/${filename}#view=FitH&toolbar=1&navpanes=0&pagemode=none`;

test.describe('CV page', () => {
  test('serves both themed PDFs and follows the active site theme', async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    const response = await page.goto('/cv');
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Experience, education, and technical work.'
      })
    ).toBeVisible();

    const lightUrl = viewerUrl(cvDocuments.light);
    const darkUrl = viewerUrl(cvDocuments.dark);
    const files = page.getByRole('region', { name: /CV files/ });
    await expect(files.getByRole('link', { name: 'Open Light PDF', exact: true })).toHaveAttribute(
      'href',
      lightUrl
    );
    await expect(files.getByRole('link', { name: 'Open Dark PDF', exact: true })).toHaveAttribute(
      'href',
      darkUrl
    );
    const lightFile = files.locator('[data-cv-file-theme="light"]');
    const darkFile = files.locator('[data-cv-file-theme="dark"]');
    await expect(lightFile.getByText('in preview')).toBeVisible();
    await expect(darkFile.getByText('in preview')).toBeHidden();
    await expect(
      files.getByRole('link', { name: 'LucianCrainic/curriculumvitae' })
    ).toHaveAttribute('href', 'https://github.com/LucianCrainic/curriculumvitae');

    for (const [theme, filename] of Object.entries(cvDocuments)) {
      const label = `Download ${theme[0]?.toUpperCase()}${theme.slice(1)} PDF`;
      const download = files.getByRole('link', { name: label, exact: true });
      await expect(download).toHaveAttribute('href', `/cv/${filename}`);
      await expect(download).toHaveAttribute('download', filename);

      const pdfResponse = await page.request.get(`/cv/${filename}`);
      expect(pdfResponse.status()).toBe(200);
      expect(pdfResponse.headers()['content-type']).toContain('application/pdf');
      expect((await pdfResponse.body()).subarray(0, 5).toString()).toBe('%PDF-');
    }

    const lightFrame = page.locator('[data-cv-document-theme="light"]');
    const darkFrame = page.locator('[data-cv-document-theme="dark"]');
    await expect(lightFrame.locator('object')).toHaveAttribute('data', lightUrl);
    await expect(darkFrame.locator('object')).toHaveAttribute('data', darkUrl);
    await expect(lightFrame.locator('object')).toContainText(
      'Your browser cannot display the embedded PDF.'
    );

    if (isMobile) {
      await expect(lightFrame).toBeHidden();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Open the light PDF' })
      ).toBeVisible();
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
      await page.getByRole('button', { name: 'Use dark theme' }).click();
      await page.getByRole('button', { name: 'Close navigation menu' }).click();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Open the dark PDF' })
      ).toBeVisible();
      await expect(darkFile.getByText('in preview')).toBeVisible();
      await expect(lightFile.getByText('in preview')).toBeHidden();
    } else {
      await expect(lightFrame).toBeVisible();
      await expect(darkFrame).toBeHidden();
      await page.getByRole('button', { name: 'Use dark theme' }).click();
      await expect(lightFrame).toBeHidden();
      await expect(darkFrame).toBeVisible();
      await expect(darkFile.getByText('in preview')).toBeVisible();
      await expect(lightFile.getByText('in preview')).toBeHidden();
    }
  });
});

test.describe('not-found page', () => {
  test('unknown paths return the custom 404 with recovery links', async ({ page }) => {
    const response = await page.goto('/this-route-does-not-exist-e2e');
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Test failed: route not found' })
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow'
    );
    await expect(page.getByRole('link', { name: 'Return home' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Browse projects' })).toHaveAttribute(
      'href',
      '/projects'
    );
  });
});
