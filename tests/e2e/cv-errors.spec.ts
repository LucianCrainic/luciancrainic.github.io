import { expect, test } from '@playwright/test';

test.describe('CV page', () => {
  test('exposes a valid PDF through open, download, and embedded fallback paths', async ({
    page,
    isMobile
  }) => {
    const response = await page.goto('/cv');
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Experience, education, and technical work.'
      })
    ).toBeVisible();

    const openPdf = page.getByRole('link', { name: 'Open PDF', exact: true }).first();
    const download = page.getByRole('link', { name: 'Download CV' });
    const viewerUrl = '/cv/Lucian-Crainic-CV.pdf#view=FitH&toolbar=1&navpanes=0&pagemode=none';
    await expect(openPdf).toHaveAttribute('href', viewerUrl);
    await expect(openPdf).toHaveAttribute('target', '_blank');
    await expect(download).toHaveAttribute('href', '/cv/Lucian-Crainic-CV.pdf');
    await expect(download).toHaveAttribute('download', 'Lucian-Crainic-CV.pdf');

    const pdfResponse = await page.request.get('/cv/Lucian-Crainic-CV.pdf');
    expect(pdfResponse.status()).toBe(200);
    expect(pdfResponse.headers()['content-type']).toContain('application/pdf');
    expect((await pdfResponse.body()).subarray(0, 5).toString()).toBe('%PDF-');

    const frame = page.locator('object[type="application/pdf"]');
    await expect(frame).toHaveAttribute('data', viewerUrl);
    await expect(frame).toContainText('Your browser cannot display the embedded PDF.');
    const viewerLinks = page.locator(`a[href="${viewerUrl}"]`);
    await expect(viewerLinks).toHaveCount(4);

    if (isMobile) {
      await expect(frame).toBeHidden();
      await expect(
        page.getByRole('heading', { level: 2, name: 'Open the full PDF' })
      ).toBeVisible();
    } else {
      await expect(frame).toBeVisible();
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
