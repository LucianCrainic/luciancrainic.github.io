import { expect, test } from '@playwright/test';

import { expectSuccessfulDocument } from './helpers';

const primaryDestinations = [
  { label: 'Home', path: '/' },
  { label: 'Projects', path: '/projects' },
  { label: 'Blog', path: '/blog' },
  { label: 'About', path: '/about' },
  { label: 'CV', path: '/cv' }
] as const;

test.describe('home page and navigation', () => {
  test('home page loads its primary content and complete navigation', async ({
    page,
    isMobile
  }) => {
    await expectSuccessfulDocument(page, '/');

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Engineering confidence. Measuring performance.'
      })
    ).toBeVisible();
    await expect(page.locator('.hero-role')).toHaveText('SDET · Computer Science MSc Student');
    const roleGeometry = await page.locator('.hero-role').evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        height: element.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(style.lineHeight)
      };
    });
    expect(roleGeometry.scrollWidth).toBeLessThanOrEqual(roleGeometry.clientWidth);
    expect(roleGeometry.height).toBeLessThanOrEqual(roleGeometry.lineHeight + 1);
    await expect(page.locator('.hero-lede')).toContainText(
      'automated verification systems for embedded radar software'
    );
    await expect(page.locator('.hero-lede')).toContainText(
      'Robot Framework, Python, and C++ simulators'
    );
    await expect(page.locator('.hero-lede')).toContainText(
      'LLM inference performance on CPU architectures with High-Bandwidth Memory'
    );
    await expect(page.getByRole('link', { name: 'Explore engineering work' })).toHaveAttribute(
      'href',
      '#engineering-work'
    );
    await expect(page.getByRole('link', { name: 'View HPC research' })).toHaveAttribute(
      'href',
      '#current-research'
    );

    const engineeringWork = page.locator('#engineering-work');
    const projectCards = engineeringWork.locator('[data-project-card]');
    await expect(projectCards).toHaveCount(6);
    expect(await projectCards.evaluateAll((cards) => cards.map((card) => card.dataset.id))).toEqual(
      [
        'LucianCrainic/robot-visual',
        'struggling-student/FSM2Suites',
        'LucianCrainic/MSc-Thesis',
        'LucianCrainic/JSONBro',
        'LucianCrainic/BSc-Thesis',
        'struggling-student/kathara-hw'
      ]
    );
    expect(
      await projectCards
        .locator('[data-project-icon]')
        .evaluateAll((icons) => icons.map((icon) => icon.getAttribute('data-project-icon')))
    ).toEqual(['test-dashboard', 'workflow', 'cpu', 'json', 'machine-learning', 'network']);
    await expect(engineeringWork.locator('.project-card__art')).toHaveCount(0);
    await expect(projectCards.getByText('Featured', { exact: true })).toHaveCount(0);
    await expect(projectCards.locator('dt').filter({ hasText: 'Updated' })).toHaveCount(0);
    const gridColumnCount = await engineeringWork
      .locator('.home-project-grid')
      .evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length
      );
    expect(gridColumnCount).toBe(isMobile ? 1 : 3);
    await expect(page.getByRole('link', { name: 'Open MSc thesis repository' })).toHaveAttribute(
      'href',
      'https://github.com/LucianCrainic/MSc-Thesis'
    );

    if (isMobile) {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
    }
    const navigation = page.getByRole('navigation', {
      name: isMobile ? 'Mobile navigation' : 'Primary navigation'
    });
    for (const destination of primaryDestinations) {
      await expect(
        navigation.getByRole('link', {
          name: isMobile ? new RegExp(`${destination.label}$`) : destination.label,
          exact: !isMobile
        })
      ).toHaveAttribute('href', destination.path);
    }
    await expect(
      navigation.getByRole('link', {
        name: isMobile ? /Home$/ : 'Home',
        exact: !isMobile
      })
    ).toHaveAttribute('aria-current', 'page');

    const expectedReleaseTag = process.env.PUBLIC_RELEASE_TAG?.trim() || 'development';
    const releaseLabel =
      expectedReleaseTag === 'development' ? 'Development build' : `Release ${expectedReleaseTag}`;
    await expect(page.locator('[data-release-tag]')).toHaveAttribute(
      'data-release-tag',
      expectedReleaseTag
    );
    await expect(page.locator('[data-release-tag]')).toHaveText(releaseLabel);
  });

  test('each primary destination renders and identifies the current page', async ({
    page,
    isMobile
  }) => {
    test.skip(
      Boolean(isMobile),
      'The desktop primary navigation is intentionally hidden on mobile.'
    );

    for (const destination of primaryDestinations.slice(1)) {
      await page.goto('/');
      const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
      await navigation.getByRole('link', { name: destination.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${destination.path}/?$`));
      await expect(
        page
          .getByRole('navigation', { name: 'Primary navigation' })
          .getByRole('link', { name: destination.label, exact: true })
      ).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('main')).toBeVisible();
    }
  });

  test('skip link and desktop navigation are keyboard operable', async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), 'Desktop keyboard navigation is covered in the desktop project.');
    await page.goto('/');

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main-content$/);

    const projectsLink = page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Projects', exact: true });
    await projectsLink.focus();
    await expect(projectsLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/projects\/?$/);
  });

  test('mobile menu contains focus, closes with Escape, and navigates', async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, 'Mobile-menu behavior is covered in the mobile project.');
    await page.goto('/');

    const openButton = page.getByRole('button', { name: 'Open navigation menu' });
    const dialog = page.getByRole('dialog', { name: 'Navigation' });
    await openButton.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-menu-open', 'true');
    const menuSurface = await dialog.locator('.mobile-menu__panel').evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        animationName: style.animationName,
        backgroundColor: style.backgroundColor,
        opacity: style.opacity,
        transform: style.transform
      };
    });
    expect(menuSurface).toMatchObject({
      animationName: 'none',
      opacity: '1',
      transform: 'none'
    });
    expect(menuSurface.backgroundColor).not.toBe('transparent');
    expect(menuSurface.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);

    // Programmatic focus is a portable containment check. iOS WebKit's simulated
    // Tab key does not model Safari's optional Full Keyboard Access setting.
    await openButton.evaluate((button) => button.focus());
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(openButton).toBeFocused();
    await expect(page.locator('body')).not.toHaveAttribute('data-menu-open', 'true');

    await openButton.click();
    await dialog
      .getByRole('navigation', { name: 'Mobile navigation' })
      .getByRole('link', { name: /Blog/ })
      .click();
    await expect(page).toHaveURL(/\/blog\/?$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

test.describe('theme preference', () => {
  test('theme switching updates semantics and persists between pages and reloads', async ({
    page,
    isMobile
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');

    const exposeMobileThemeControls = async () => {
      if (isMobile) {
        const dialog = page.getByRole('dialog', { name: 'Navigation' });
        if (!(await dialog.isVisible())) {
          await page.getByRole('button', { name: 'Open navigation menu' }).click();
        }
      }
    };

    await exposeMobileThemeControls();
    await page.locator('[data-theme-value="dark"]:visible').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('lucian-theme'))).toBe('dark');

    await page.goto('/projects');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('lucian-theme'))).toBe('dark');

    await exposeMobileThemeControls();
    await page.locator('[data-theme-value="light"]:visible').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('lucian-theme'))).toBe('light');

    await exposeMobileThemeControls();
    await page.locator('[data-theme-value="system"]:visible').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode', 'system');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('lucian-theme'))).toBeNull();
  });
});
