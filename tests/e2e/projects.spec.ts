import { expect, test, type Locator, type Page } from '@playwright/test';

import { firstConfiguredOption, visibleDataValues } from './helpers';

const projectCards = (page: Page) => page.locator('[data-project-card]');

async function openFilterPanel(page: Page): Promise<void> {
  const details = page.locator('[data-filter-details]');
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator('summary').click();
  }
  await expect(details).toHaveAttribute('open', '');
}

async function selectAndAssertData(
  page: Page,
  select: Locator,
  dataAttribute: string,
  queryParameter: string,
  normalize = (value: string) => value
): Promise<void> {
  const option = await firstConfiguredOption(select);
  await select.selectOption(option.value);
  await expect(page).toHaveURL((url) => url.searchParams.get(queryParameter) === option.value);

  const values = await visibleDataValues(projectCards(page), dataAttribute);
  expect(
    values.length,
    `Expected repositories for ${queryParameter}=${option.value}.`
  ).toBeGreaterThan(0);
  expect(values.every((value) => normalize(value) === normalize(option.value))).toBe(true);
}

const directories = [
  { name: 'work', path: '/projects', hasArchived: false },
  { name: 'research', path: '/research/projects', hasArchived: true }
] as const;

for (const directory of directories) {
  test.describe(`${directory.name} project explorer`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(directory.path);
      await expect(page.locator('[data-project-filter][data-initialized="true"]')).toBeVisible();
    });

    test('uses compact metadata and stable GitHub-style language colors', async ({ page }) => {
      const cards = projectCards(page);
      await expect(cards.getByText('Featured', { exact: true })).toHaveCount(0);
      await expect(cards.locator('dt').filter({ hasText: 'Updated' })).toHaveCount(0);

      const metadataColumns = await page
        .locator('[data-project-card]:visible .project-card__meta')
        .evaluateAll((entries) =>
          entries.map((entry) =>
            getComputedStyle(entry).gridTemplateColumns.split(' ').filter(Boolean)
          )
        );
      expect(metadataColumns.every((columns) => columns.length === 2)).toBe(true);

      const languageColors = await cards.evaluateAll((entries) =>
        entries.flatMap((entry) => {
          const language = entry.getAttribute('data-language');
          const dot = entry.querySelector<HTMLElement>('.language-dot');
          return language && dot
            ? [{ language, color: getComputedStyle(dot).backgroundColor }]
            : [];
        })
      );
      const colorByLanguage = new Map<string, string>();
      for (const { language, color } of languageColors) {
        expect(color).not.toBe('rgba(0, 0, 0, 0)');
        expect(colorByLanguage.get(language) ?? color).toBe(color);
        colorByLanguage.set(language, color);
      }
      expect(new Set(colorByLanguage.values()).size).toBe(colorByLanguage.size);
    });

    test('search filters repositories and writes a shareable URL', async ({ page }) => {
      const target = page.locator('[data-project-card][data-archived="false"]').first();
      const fullName = await target.getAttribute('data-id');
      expect(fullName).toBeTruthy();

      await page.getByRole('searchbox', { name: 'Search repositories' }).fill(fullName!);
      await expect(page).toHaveURL((url) => url.searchParams.get('q') === fullName);
      await expect(target).toBeVisible();
      await expect(page.locator('[data-project-card]:visible')).toHaveCount(1);
      await expect(page.locator('[data-project-result-count]')).toContainText('1 repository');
    });

    test('account filter shows only the selected GitHub account', async ({ page }) => {
      await openFilterPanel(page);
      await selectAndAssertData(
        page,
        page.getByRole('combobox', { name: 'GitHub account', exact: true }),
        'data-account',
        'account',
        (value) => value.toLocaleLowerCase()
      );
    });

    test('language filter shows only repositories using that language', async ({ page }) => {
      await openFilterPanel(page);
      await selectAndAssertData(
        page,
        page.getByRole('combobox', { name: 'Language', exact: true }),
        'data-language',
        'language',
        (value) => value.toLocaleLowerCase()
      );
    });

    test('category filter shows only repositories in that category', async ({ page }) => {
      await openFilterPanel(page);
      await selectAndAssertData(
        page,
        page.getByRole('combobox', { name: 'Category', exact: true }),
        'data-category',
        'category'
      );
    });

    test('topic filter shows only repositories tagged with that topic', async ({ page }) => {
      await openFilterPanel(page);
      const topicSelect = page.getByRole('combobox', { name: 'Topic', exact: true });
      const option = await firstConfiguredOption(topicSelect);
      await topicSelect.selectOption(option.value);
      await expect(page).toHaveURL((url) => url.searchParams.get('topic') === option.value);

      const values = await visibleDataValues(projectCards(page), 'data-topics');
      expect(values.length, `Expected repositories for topic=${option.value}.`).toBeGreaterThan(0);
      expect(
        values.every((value) =>
          value
            .split('|')
            .map((topic) => topic.toLocaleLowerCase())
            .includes(option.value.toLocaleLowerCase())
        )
      ).toBe(true);
    });

    test('archived toggle reveals archived repositories', async ({ page }) => {
      test.skip(!directory.hasArchived, 'Only the research directory holds archived coursework.');
      await openFilterPanel(page);
      const archivedCards = page.locator('[data-project-card][data-archived="true"]');
      expect(
        await archivedCards.count(),
        'Fixture/generated data should include archived work.'
      ).toBeGreaterThan(0);
      await expect(archivedCards.first()).toBeHidden();

      await page
        .locator('label')
        .filter({ has: page.getByLabel('Include archived') })
        .click();
      await expect(page.getByLabel('Include archived')).toBeChecked();
      await expect(page).toHaveURL((url) => url.searchParams.get('archived') === '1');
      await expect(archivedCards.first()).toBeVisible();
      const archivedVisibility = await archivedCards.evaluateAll((cards) =>
        cards.map((card) => !card.hasAttribute('hidden'))
      );
      expect(archivedVisibility.every(Boolean)).toBe(true);
    });

    test('featured-only filter excludes non-featured repositories', async ({ page }) => {
      await openFilterPanel(page);
      const featuredLabel = page.locator('label').filter({ has: page.getByLabel('Featured only') });
      await featuredLabel.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      // Astro's development toolbar can overlap this bottom-edge mobile control.
      await featuredLabel.click({ force: true });
      await expect(page.getByLabel('Featured only')).toBeChecked();
      await expect(page).toHaveURL((url) => url.searchParams.get('featured') === '1');

      const values = await visibleDataValues(projectCards(page), 'data-featured');
      expect(
        values.length,
        'Expected at least one configured featured repository.'
      ).toBeGreaterThan(0);
      expect(values.every((value) => value === 'true')).toBe(true);
      await expect(page.locator('[data-project-result-count]')).toContainText(
        `${values.length} ${values.length === 1 ? 'repository' : 'repositories'}`
      );
    });

    test('alphabetical sort reorders visible cards and clear restores defaults', async ({
      page
    }) => {
      await page.getByRole('combobox', { name: 'Sort', exact: true }).selectOption('alphabetical');
      await expect(page).toHaveURL((url) => url.searchParams.get('sort') === 'alphabetical');
      const titles = await visibleDataValues(projectCards(page), 'data-title');
      expect(titles).toEqual([...titles].sort((left, right) => left.localeCompare(right)));

      await page.getByRole('searchbox', { name: 'Search repositories' }).fill('no-match-e2e');
      await expect(page.locator('[data-project-empty]')).toBeVisible();
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(page.getByRole('searchbox', { name: 'Search repositories' })).toHaveValue('');
      await expect(page.getByRole('combobox', { name: 'Sort', exact: true })).toHaveValue(
        'featured'
      );
      await expect(page).toHaveURL((url) => url.search === '');
      await expect(page.locator('[data-project-empty]')).toBeHidden();
    });
  });
}
