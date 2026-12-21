import { expect, test, type Page } from '@playwright/test';

import { expectSuccessfulDocument } from './helpers';

const viewSwitch = (page: Page) => page.getByRole('navigation', { name: 'Site view' });
const branchChip = (page: Page) => viewSwitch(page).locator('summary');

/** Opens the header's `git branch` view menu and returns the site-view navigation. */
async function openViewSwitch(page: Page) {
  await branchChip(page).click();
  await expect(viewSwitch(page).locator('details')).toHaveAttribute('open', '');
  return viewSwitch(page);
}

test.describe('work and research views', () => {
  test('opens in the work view and switches to research from the header', async ({
    page,
    isMobile
  }) => {
    test.skip(Boolean(isMobile), 'Small screens switch views from the mobile menu.');
    await expectSuccessfulDocument(page, '/');
    await expect(page.locator('html')).toHaveAttribute('data-view', 'work');

    await expect(branchChip(page)).toHaveAccessibleName('Current view: Work. Switch view');
    const switcher = await openViewSwitch(page);
    await expect(switcher.getByRole('link', { name: 'Work' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(switcher.getByRole('link', { name: 'Research' })).not.toHaveAttribute(
      'aria-current',
      /.+/
    );

    await switcher.getByRole('link', { name: 'Research' }).click();
    await expect(page).toHaveURL(/\/research\/?$/);
    await expect(page.locator('html')).toHaveAttribute('data-view', 'research');
    await expect(branchChip(page)).toHaveAccessibleName('Current view: Research. Switch view');
    await expect(viewSwitch(page).locator('[data-view-link="research"]')).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Studying systems. Measuring inference.' })
    ).toBeVisible();

    await (await openViewSwitch(page)).getByRole('link', { name: 'Work' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('data-view', 'work');
  });

  test('shows each view its own primary navigation', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'The desktop primary navigation is hidden on mobile.');

    const expectations = [
      { path: '/', active: 'Home', links: ['Home', 'About', 'Projects', 'CV'] },
      { path: '/cv', active: 'CV', links: ['Home', 'About', 'Projects', 'CV'] },
      { path: '/research', active: 'Overview', links: ['Overview', 'Projects', 'Blog'] },
      { path: '/research/projects', active: 'Projects', links: ['Overview', 'Projects', 'Blog'] },
      { path: '/blog', active: 'Blog', links: ['Overview', 'Projects', 'Blog'] }
    ];

    for (const { path, active, links } of expectations) {
      await page.goto(path);
      const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
      await expect(navigation.getByRole('link')).toHaveText(links);
      await expect(navigation.locator('[aria-current="page"]')).toHaveText(active);
    }
  });

  test('keeps blog articles and research projects inside the research view', async ({ page }) => {
    for (const path of ['/blog/understanding-llm-inference-bottlenecks', '/research/projects']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-view', 'research');
      await expect(page.locator('[data-site-header]')).toHaveAttribute(
        'data-current-view',
        'research'
      );
    }

    await page.goto('/blog/understanding-llm-inference-bottlenecks');
    // The header chip is hidden on small screens, so address it by attribute, not by role.
    await expect(page.locator('[data-view-switch] [data-view-link="research"]')).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  test('operates the branch menu with the keyboard', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'Keyboard navigation is covered in the desktop project.');
    await page.goto('/');
    const menu = viewSwitch(page).locator('details');
    const command = viewSwitch(page).locator('[data-branch-command]');

    await branchChip(page).focus();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('open', '');
    await expect(command).toHaveText('git branch');

    await page.keyboard.press('ArrowDown');
    await expect(viewSwitch(page).getByRole('link', { name: 'Work' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const research = viewSwitch(page).getByRole('link', { name: 'Research' });
    await expect(research).toBeFocused();
    await expect(command).toHaveText('git checkout research');

    await page.keyboard.press('Escape');
    await expect(menu).not.toHaveAttribute('open');
    await expect(branchChip(page)).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(menu).toHaveAttribute('open', '');
    await page.mouse.click(5, 400);
    await expect(menu).not.toHaveAttribute('open');
  });

  test('splits repositories between the two project directories', async ({ page }) => {
    await page.goto('/projects');
    const workIds = await page
      .locator('[data-project-card]')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-id')));
    expect(workIds).toEqual(
      expect.arrayContaining([
        'LucianCrainic/robotrun',
        'struggling-student/FSM2Suites',
        'jsonbro-labs/JSONBro'
      ])
    );
    expect(workIds).not.toContain('LucianCrainic/MSc-Thesis');
    expect(workIds).not.toContain('struggling-student/Tiny-ViT');

    await page.goto('/research/projects');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Research and side projects.');
    const researchIds = await page
      .locator('[data-project-card]')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-id')));
    expect(researchIds).toEqual(
      expect.arrayContaining([
        'LucianCrainic/MSc-Thesis',
        'LucianCrainic/BSc-Thesis',
        'struggling-student/kathara-hw'
      ])
    );
    expect(researchIds.some((id) => workIds.includes(id))).toBe(false);
  });

  test('lists both views in the footer', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('navigation', { name: 'Work footer navigation' }).getByRole('link')
    ).toHaveText(['Home', 'About', 'Projects', 'CV']);
    await expect(
      page.getByRole('navigation', { name: 'Research footer navigation' }).getByRole('link')
    ).toHaveText(['Overview', 'Projects', 'Blog']);
  });

  test('switches views from the mobile menu', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The mobile menu is covered in the mobile project.');
    await page.goto('/');

    // The header's branch chip is desktop-only; the menu holds the same `git branch` listing.
    await expect(viewSwitch(page)).toBeHidden();
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const dialog = page.getByRole('dialog', { name: 'Navigation' });
    const views = dialog.getByRole('navigation', { name: 'Mobile site view' });
    const command = views.locator('[data-branch-command]');
    await expect(command).toHaveText('git branch');
    await expect(views.getByRole('link', { name: /^Work/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(views.locator('[data-view-link="work"] .branch-switch__marker')).toHaveText('*');
    await views.getByRole('link', { name: /^Research/ }).focus();
    await expect(command).toHaveText('git checkout research');
    await views.getByRole('link', { name: /^Research/ }).click();

    await expect(page).toHaveURL(/\/research\/?$/);
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(
      page
        .getByRole('dialog', { name: 'Navigation' })
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link')
    ).toHaveText([/Overview$/, /Projects$/, /Blog$/]);
  });
});

test.describe('research overview', () => {
  test('collects current research, education, theses, and writing', async ({ page }) => {
    await expectSuccessfulDocument(page, '/research');

    const currentResearch = page.locator('#current-research');
    await expect(currentResearch).toContainText('Slurm workloads · CPU inference · HBM');
    await expect(currentResearch).toContainText(
      'Correctness · Latency · Throughput · Memory bandwidth'
    );
    // Minimal tooling: a single `module load` line instead of a chip cloud.
    const thesisTools = currentResearch.getByRole('list', { name: 'Thesis tools' });
    await expect(thesisTools.getByRole('listitem')).toHaveText([
      'Slurm',
      'vLLM',
      'llama.cpp',
      'PyTorch'
    ]);

    const education = page.locator('#education');
    await expect(
      education.getByRole('heading', { name: 'M.Sc. in Computer Science' })
    ).toBeVisible();
    await expect(education.getByText('Curriculum: Systems and Networking')).toBeVisible();
    await expect(education.locator('time[datetime="2024-10"]')).toHaveText('October 2024');
    await expect(
      education.getByRole('heading', { name: 'B.Sc. in Computer Science' })
    ).toBeVisible();
    await expect(education.locator('time[datetime="2020-10"]')).toHaveText('October 2020');
    await expect(education.locator('time[datetime="2024-03"]')).toHaveText('March 2024');

    // Each degree lists a curated course selection, grouped by track, as `module avail`.
    const mscDegree = education.locator('[data-degree="computer-science-msc"]');
    await expect(mscDegree.getByRole('heading', { name: 'Selected M.Sc. courses' })).toBeAttached();
    await expect(
      mscDegree.getByRole('region', { name: 'Systems and HPC courses' }).getByRole('listitem')
    ).toContainText(['High Performance Computing', 'Advanced Architectures']);
    await expect(mscDegree.locator('li[data-in-progress]')).toHaveText(/Advanced Architectures/);
    await expect(mscDegree.locator('li[data-in-progress] .sr-only')).toHaveText(', in progress');
    const bscDegree = education.locator('[data-degree="computer-science-bsc"]');
    await expect(
      bscDegree.getByRole('listitem').filter({ hasText: 'Operating Systems' })
    ).toHaveCount(1);
    await expect(bscDegree.locator('li[data-in-progress]')).toHaveCount(0);
    // The full transcript is not published: grades and routine courses stay out.
    await expect(education).not.toContainText('/30');
    await expect(education).not.toContainText('Differential Calculus');

    // Thesis lines jump to the matching dossier further down the page.
    await expect(mscDegree.getByRole('link', { name: /LLM Inference on CPUs/ })).toHaveAttribute(
      'href',
      '#thesis-computer-science-msc'
    );
    await expect(page.locator('#thesis-computer-science-msc')).toHaveCount(1);

    // Selected research work: only the two theses, master first, then the projects link.
    const selected = page.locator('#research-projects');
    await expect(selected.locator('[data-project-card]')).toHaveCount(0);
    await expect(selected.locator('[data-thesis]')).toHaveCount(2);
    expect(
      await selected
        .locator('[data-thesis]')
        .evaluateAll((items) => items.map((item) => item.getAttribute('data-thesis')))
    ).toEqual(['computer-science-msc', 'computer-science-bsc']);

    const msc = selected.getByRole('article', {
      name: 'LLM Inference on CPUs with High-Bandwidth Memory'
    });
    await expect(msc).toContainText('In progress');
    await expect(msc.getByRole('list', { name: 'MSc thesis keywords' })).toContainText(
      'High-Bandwidth Memory'
    );
    await expect(msc.getByRole('link', { name: 'Open MSc thesis repository' })).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic/MSc-Thesis'
    );

    const bsc = selected.getByRole('article', {
      name: 'Machine Learning for Human Movement Classification Based on Kinect Skeleton Data'
    });
    await expect(bsc).toContainText('Completed');
    await expect(bsc.getByRole('link', { name: 'Open BSc thesis repository' })).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic/BSc-Thesis'
    );
    await expect(
      selected.getByRole('link', { name: /View all research projects/ })
    ).toHaveAttribute('href', '/research/projects');

    // Side projects and personal interests now live elsewhere on the site.
    await expect(
      page.getByRole('heading', { name: 'Built to learn, kept because they work.' })
    ).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Away from the terminal.' })).toHaveCount(0);
    await expect(page.getByText('Urban photography')).toHaveCount(0);

    // Latest notes: the newest note sits in L1; empty tiers stay as invalid cache lines, and
    // main memory links the full archive.
    const notes = page.locator('#latest-notes');
    const cached = notes.getByRole('list', { name: 'Latest notes, newest first' });
    const cachedCount = await cached.getByRole('listitem').count();
    expect(cachedCount).toBeGreaterThan(0);
    expect(cachedCount).toBeLessThanOrEqual(3);
    await expect(cached.locator('[data-tier="l1"] h3 a')).toHaveAttribute('href', /^\/blog\//);
    await expect(notes.locator('.cache-line--empty')).toHaveCount(3 - cachedCount);
    await expect(notes.locator('.cache-line--empty').first()).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    await expect(notes.getByRole('link', { name: /Browse all notes/ })).toHaveAttribute(
      'href',
      '/blog'
    );
    await expect(page.locator('[data-view-crosslink="work"] a.button')).toHaveAttribute(
      'href',
      '/'
    );
  });

  test('renders without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
    const staticPage = await context.newPage();

    try {
      await staticPage.goto('/research');
      await expect(
        staticPage.getByRole('heading', {
          level: 1,
          name: 'Studying systems. Measuring inference.'
        })
      ).toBeVisible();
      await expect(staticPage.locator('#education [data-degree]')).toHaveCount(2);
      await expect(staticPage.locator('#education .module-avail')).toHaveCount(2);
      await expect(staticPage.locator('#research-projects [data-thesis]')).toHaveCount(2);
      await expect(staticPage.getByRole('img', { name: /machine room/ })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
