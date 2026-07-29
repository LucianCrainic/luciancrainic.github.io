import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export interface SelectOption {
  label: string;
  value: string;
}

export async function firstConfiguredOption(select: Locator): Promise<SelectOption> {
  const option = await select.evaluate((element) => {
    const configured = [...(element as HTMLSelectElement).options].find(
      (candidate) => candidate.value !== ''
    );
    return {
      label: configured?.textContent?.trim() ?? '',
      value: configured?.value ?? ''
    };
  });

  expect(option.value, 'The filter should expose at least one configured option.').not.toBe('');
  return option;
}

export async function visibleDataValues(locator: Locator, attribute: string): Promise<string[]> {
  return locator.evaluateAll(
    (elements, name) =>
      elements
        .filter(
          (element) =>
            !element.hasAttribute('hidden') &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== 'hidden'
        )
        .map((element) => element.getAttribute(name) ?? ''),
    attribute
  );
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  const dimensions = await page.evaluate(() => ({
    bodyClientWidth: document.body.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
    documentClientWidth: document.documentElement.clientWidth,
    documentScrollWidth: document.documentElement.scrollWidth
  }));

  expect(
    dimensions.documentScrollWidth,
    `The document overflows horizontally: ${JSON.stringify(dimensions)}`
  ).toBeLessThanOrEqual(dimensions.documentClientWidth);
  expect(
    dimensions.bodyScrollWidth,
    `The body overflows horizontally: ${JSON.stringify(dimensions)}`
  ).toBeLessThanOrEqual(dimensions.bodyClientWidth);
}

export async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).exclude('astro-dev-toolbar').analyze();
  const summary = violations
    .map(
      (violation) =>
        `${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help}\n` +
        violation.nodes
          .map((node) => `  ${node.target.join(' ')} — ${node.failureSummary}`)
          .join('\n')
    )
    .join('\n\n');

  expect(violations.length, summary || 'Expected no automated accessibility violations.').toBe(0);
}

export async function expectSuccessfulDocument(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  expect(response, `Expected a document response for ${path}.`).not.toBeNull();
  expect(response?.status(), `Expected ${path} to load successfully.`).toBeLessThan(400);
  await expect(page.locator('main')).toBeVisible();
}
