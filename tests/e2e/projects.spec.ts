import { expect, test, type Page } from '@playwright/test';

import { expectNoAxeViolations } from './helpers';

const explorer = (page: Page) => page.locator('[data-yazi][data-yazi-ready="true"]');
const list = (page: Page) => explorer(page).getByRole('listbox');
const options = (page: Page) => list(page).getByRole('option');
const activeOption = (page: Page) => list(page).locator('[role="option"][aria-selected="true"]');
const preview = (page: Page) => explorer(page).locator('[data-yazi-preview]');
const position = (page: Page) => explorer(page).locator('[data-yazi-position]');

const directories = [
  { name: 'work', path: '/projects', root: '~/work', hasArchived: false },
  { name: 'research', path: '/research/projects', root: '~/research', hasArchived: true }
] as const;

for (const directory of directories) {
  test.describe(`${directory.name} repository explorer`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(directory.path);
      await expect(explorer(page)).toBeVisible();
    });

    test('opens on the featured symlinks with a repository preview', async ({ page }) => {
      await expect(list(page)).toHaveAttribute('aria-label', `${directory.root}/featured/`);
      await expect(activeOption(page)).toHaveAttribute('aria-label', /link to repository/);
      await expect(preview(page).getByRole('link', { name: /Open on GitHub/ })).toHaveAttribute(
        'href',
        /^https:\/\/github\.com\//
      );
      await expect(explorer(page).locator('[data-yazi-permissions]')).toHaveText('lrwxrwxrwx');
      await expect(explorer(page).locator('[data-yazi-link-target]')).toContainText('-> ');
      await expect(position(page)).toHaveText(/^1\/\d+$/);
      // The no-JavaScript listing stays in the page as the preview source, out of view.
      await expect(page.locator('.yazi__library')).toBeHidden();
    });

    test('moves with Yazi keys, previews files, and mirrors the location', async ({ page }) => {
      await list(page).focus();
      await page.keyboard.press('l');
      await expect(list(page)).toHaveAttribute('aria-label', /\/$/);
      await expect(activeOption(page)).toHaveAttribute('aria-label', 'README.md, file');
      await expect(preview(page).locator('.yazi-source__line').first()).toContainText('# ');

      await page.keyboard.press('j');
      await expect(activeOption(page)).toHaveAttribute('aria-label', 'repo.toml, file');
      await expect(preview(page)).toContainText('[repository]');
      await expect(page).toHaveURL(
        (url) => url.searchParams.get('path')?.endsWith('/repo.toml') === true
      );

      await page.keyboard.press('j');
      await expect(activeOption(page)).toHaveAttribute('aria-label', 'github.url, web link');
      await expect(preview(page)).toContainText('[InternetShortcut]');

      await page.keyboard.press('h');
      await expect(activeOption(page)).toHaveAttribute('aria-label', /, repository, /);
      await page.keyboard.press('h');
      await expect(list(page)).toHaveAttribute('aria-label', `${directory.root}/`);
      await page.keyboard.press('g');
      await page.keyboard.press('g');
      await expect(activeOption(page)).toHaveAttribute('aria-label', /^featured, folder/);
      await page.keyboard.press('G');
      await expect(position(page)).toHaveText(/^(\d+)\/\1$/);
    });

    test('restores a shared location and follows it back after reload', async ({ page }) => {
      await list(page).focus();
      await page.keyboard.press('h');
      await page.keyboard.press('G');
      const hovered = await activeOption(page).getAttribute('aria-label');
      const url = page.url();
      expect(new URL(url).searchParams.get('path')).toBeTruthy();

      await page.goto(url);
      await expect(explorer(page)).toBeVisible();
      await expect(activeOption(page)).toHaveAttribute('aria-label', hovered!);
    });

    test('search lists matching repositories and writes a shareable URL', async ({ page }) => {
      const target = page.locator('[data-project-card][data-archived="false"]').first();
      const fullName = await target.getAttribute('data-id');
      expect(fullName).toBeTruthy();

      const search = page.getByRole('searchbox', { name: 'Search repositories' });
      await search.fill(fullName!);
      await search.press('Enter');
      await expect(page).toHaveURL((url) => url.searchParams.get('q') === fullName);
      await expect(options(page)).toHaveCount(1);
      await expect(explorer(page).locator('[data-yazi-mode]')).toHaveText('SEA');
      await expect(list(page)).toBeFocused();
      await expect(preview(page).locator('.repo-preview')).toHaveAttribute(
        'data-component-id',
        `repo:${fullName}`
      );

      await page.keyboard.press('Escape');
      await expect(search).toHaveValue('');
      await expect(explorer(page).locator('[data-yazi-mode]')).toHaveText('NOR');
      await expect(page).toHaveURL((url) => !url.searchParams.has('q'));
    });

    test('shows an empty result for a search without matches', async ({ page }) => {
      await page.getByRole('searchbox', { name: 'Search repositories' }).fill('no-match-e2e');
      await expect(list(page)).toContainText('No repositories match');
      await expect(position(page)).toHaveText('0/0');
    });

    test('comma cycles the sort order', async ({ page }) => {
      const sort = explorer(page).locator('[data-yazi-sort]');
      await list(page).focus();
      await page.keyboard.press(',');
      await expect(sort).toHaveText('↓ modified');
      await expect(page).toHaveURL((url) => url.searchParams.get('sort') === 'modified');
      await page.keyboard.press(',');
      await page.keyboard.press(',');
      await page.keyboard.press(',');
      await expect(sort).toHaveText('↓ natural');
      await expect(page).toHaveURL((url) => !url.searchParams.has('sort'));
    });

    test('the period key shows archived repositories', async ({ page }) => {
      test.skip(!directory.hasArchived, 'Only the research directory holds archived coursework.');
      await list(page).focus();
      await page.keyboard.press('h');
      await expect(options(page).filter({ hasText: 'archived-coursework' })).toHaveCount(0);

      await page.keyboard.press('.');
      await expect(explorer(page).locator('[data-yazi-hidden]')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await expect(page).toHaveURL((url) => url.searchParams.get('hidden') === '1');
      await expect(options(page).filter({ hasText: 'archived-coursework' })).toHaveCount(1);
    });

    test('pointer input hovers on the first click and opens on the second', async ({ page }) => {
      const second = options(page).nth(1);
      await second.click();
      await expect(second).toHaveAttribute('aria-selected', 'true');
      await expect(position(page)).toHaveText(/^2\//);
      await second.click();
      await expect(activeOption(page)).toHaveAttribute('aria-label', 'README.md, file');

      await explorer(page).getByRole('button', { name: directory.root, exact: true }).click();
      await expect(list(page)).toHaveAttribute('aria-label', `${directory.root}/`);
    });
  });
}

test('the repository listing is complete without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/research/projects');
  await expect(page.locator('.yazi__window')).toBeHidden();
  const cards = page.locator('.yazi__library [data-project-card]');
  await expect(cards.first()).toBeVisible();
  const treeCount = await page
    .locator('[data-yazi-tree]')
    .evaluate(
      (element) =>
        (JSON.parse(element.textContent ?? '{}') as { repositories: unknown[] }).repositories.length
    );
  await expect(cards).toHaveCount(treeCount);
  await expect(cards.first().getByRole('link', { name: /Open on GitHub/ })).toBeVisible();
  await context.close();
});

test('tabs switch between the work and research explorers', async ({ page }) => {
  await page.goto('/projects');
  await expect(explorer(page)).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Project views' });
  await expect(tabs.getByRole('link', { name: /work/ })).toHaveAttribute('aria-current', 'page');
  await list(page).focus();
  await page.keyboard.press('2');
  await expect(page).toHaveURL(/\/research\/projects\/?$/);
  await expect(explorer(page)).toBeVisible();
  await expect(tabs.getByRole('link', { name: /research/ })).toHaveAttribute(
    'aria-current',
    'page'
  );
});

for (const theme of ['light', 'dark'] as const) {
  test(`explorer states stay accessible in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('lucian-theme', value), theme);
    await page.goto('/research/projects?hidden=1&path=archived-coursework');
    await expect(explorer(page)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expectNoAxeViolations(page);

    await list(page).focus();
    await page.keyboard.press('l');
    await page.keyboard.press('l');
    await page.keyboard.press('j');
    await expect(preview(page)).toContainText('[repository]');
    await expectNoAxeViolations(page);

    await page.getByRole('searchbox', { name: 'Search repositories' }).fill('thesis');
    await expect(explorer(page).locator('[data-yazi-mode]')).toHaveText('SEA');
    await expectNoAxeViolations(page);
  });
}

test('the hero summarizes the view and credits Yazi', async ({ page }) => {
  await page.goto('/research/projects');
  const summary = page.getByRole('region', { name: /repository summary/ });
  const legend = summary.locator('.project-stats__languages li');
  const languageCount = await legend.count();
  expect(languageCount).toBeGreaterThan(0);
  await expect(summary.getByText(`${languageCount} languages`)).toBeVisible();
  await expect(summary.locator('.project-stats__bar span')).toHaveCount(languageCount);

  const credit = page.getByRole('complementary', { name: 'Inspired by Yazi' });
  await expect(credit.getByRole('link', { name: /Documentation/ })).toHaveAttribute(
    'href',
    'https://yazi-rs.github.io/'
  );
  await expect(credit.getByRole('link', { name: /GitHub/ })).toHaveAttribute(
    'href',
    'https://github.com/sxyazi/yazi'
  );
});
