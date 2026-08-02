import { expect, test } from '@playwright/test';

import { expectNoAxeViolations, expectNoHorizontalOverflow } from './helpers';

const fastHomepage = '/?robot-test-speed=fast';
const testTitle = 'T01-TC01 Verify SUT Responds Before Coffee Timeout';
const standardStates = [
  'starting',
  'connecting',
  'session-start',
  'requesting',
  'firmware-read',
  'receiving',
  'asserting',
  'logging',
  'closing',
  'passed'
] as const;

test.describe('Robot Framework visual workbench', () => {
  test('renders a recognizable idle workbench with an inline runner', async ({
    page,
    isMobile
  }) => {
    await page.goto(fastHomepage);

    const execution = page.locator('[data-robot-test-execution]');
    const runner = page.locator('[data-test-run]');
    await expect(execution).toHaveAttribute('data-execution-state', 'idle');
    await expect(page.getByText('embedded-test-demo — Visual Test Workbench')).toBeVisible();
    await expect(runner).toBeEnabled();
    await expect(runner).toHaveAccessibleName(`Run ${testTitle}`);
    await expect(runner).toHaveAttribute('title', 'Run test');
    await expect(page.locator('.test-execution__controls')).toHaveCount(0);
    await expect(
      page.locator('[data-source-line="test-case"][data-source-language="robot"] [data-test-run]')
    ).toHaveCount(1);
    await expect(page.locator('[data-test-terminal]')).toContainText(
      '$ robot -t "T01-TC01" test.robot'
    );
    await expect(page.locator('[data-test-status]')).toHaveText('Ready');
    await expect(page.locator('[data-test-summary]')).toContainText(
      'This editor example demonstrates a Robot Framework BDD test calling a Python keyword library'
    );
    await expect(page.locator('[data-test-summary]')).toContainText(
      'No external process or network connection is used'
    );
    await expect(page.getByRole('tablist', { name: 'Test source files' })).toBeVisible();
    await expect(page.locator('[data-source-tab="robot"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('[data-source-panel="robot"]')).toBeVisible();
    await expect(page.locator('[data-source-panel="python"]')).toBeHidden();
    await expect(page.locator('[data-source-tab="robot"] [data-file-icon="robot"]')).toBeVisible();
    await expect(
      page.locator('[data-source-tab="python"] [data-file-icon="python"]')
    ).toBeVisible();
    await expect(page.locator('.terminal-tabs h3')).toHaveText('Terminal');
    await expect(page.locator('[data-status-item="robot"]')).toContainText('Robot');
    await expect(page.locator('.workbench-statusbar')).not.toContainText('Simulated test bench');
    await expect(page.locator('[data-status-item]')).toHaveCount(8);
    await expect(page.locator('[data-status-item="branch"] svg')).toBeAttached();
    await expect(page.locator('[data-status-item="state"] svg')).toBeAttached();
    await expect(page.locator('[data-status-item="result"] .status-result__idle')).toBeVisible();
    await expect(page.locator('[data-test-result]')).toHaveCount(0);
    await expect(page.getByText('READ ONLY', { exact: true })).toHaveCount(0);
    await expect(page.getByText('fictional demo', { exact: true })).toHaveCount(0);

    const runnerBox = await runner.boundingBox();
    const titleBox = await page
      .locator('[data-source-line="test-case"] .source-line__content')
      .boundingBox();
    expect(runnerBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(runnerBox!.width).toBeCloseTo(28, 0);
    expect(runnerBox!.height).toBeCloseTo(28, 0);
    expect(runnerBox!.x + runnerBox!.width).toBeLessThanOrEqual(titleBox!.x);
    expect(Math.abs(runnerBox!.y - titleBox!.y)).toBeLessThanOrEqual(8);
    await expect(runner).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(runner).toHaveCSS('border-radius', '0px');
    await expect(runner).toHaveCSS('color', 'rgb(24, 118, 83)');
    await expect(page.locator('[data-test-run-icon="play"]')).toBeVisible();
    await expect(page.locator('[data-test-run-icon="spinner"]')).toBeHidden();

    const trafficLights = page.locator('.window-controls i');
    await expect(trafficLights).toHaveCount(3);
    await expect(trafficLights.nth(0)).toHaveCSS('background-color', 'rgb(255, 95, 87)');
    await expect(trafficLights.nth(1)).toHaveCSS('background-color', 'rgb(254, 188, 46)');
    await expect(trafficLights.nth(2)).toHaveCSS('background-color', 'rgb(40, 200, 64)');

    const titleToolbar = page.locator('.workbench-titlebar__actions');
    await expect(titleToolbar).toBeVisible();
    await expect(page.getByRole('button', { name: 'Focus Robot terminal' })).toBeEnabled();
    await expect(titleToolbar.getByRole('button', { name: 'Finish now' })).toBeHidden();
    await expect(titleToolbar.getByRole('button', { name: 'Reset' })).toBeHidden();
    await expect(page.locator('.terminal-actions')).toHaveCount(0);
    await expect(page.locator('.terminal-session')).toHaveCount(0);
    const titlebarBox = await page.locator('.workbench-titlebar').boundingBox();
    const toolbarBox = await titleToolbar.boundingBox();
    expect(titlebarBox).not.toBeNull();
    expect(toolbarBox).not.toBeNull();
    expect(toolbarBox!.x).toBeGreaterThan(titlebarBox!.x + titlebarBox!.width / 2);
    expect(toolbarBox!.x + toolbarBox!.width).toBeLessThanOrEqual(
      titlebarBox!.x + titlebarBox!.width
    );
    await expect(
      page.locator('[data-source-language="robot"] [data-syntax-token="gherkin"]')
    ).toHaveCount(5);

    if (isMobile) {
      await expect(page.locator('.workbench-navigation')).toBeHidden();
      await expect(page.getByText('Problems', { exact: true })).toBeHidden();
      await expect(page.locator('[data-status-item="branch"]')).toBeHidden();
      await expect(page.locator('[data-status-item="communication"]')).toBeHidden();
      await expect(page.locator('[data-status-item="robot"]')).toBeHidden();
      await expect(page.locator('[data-status-item="state"]')).toBeVisible();
      await expect(page.locator('[data-status-item="result"]')).toBeVisible();
    } else {
      await expect(page.locator('.workbench-navigation')).toBeVisible();
      await expect(page.getByText('Problems', { exact: true })).toBeVisible();
      await expect(page.getByText('Debug Console', { exact: true })).toBeVisible();
      await expect(page.locator('[data-explorer-file="robot"]')).toBeVisible();
      await expect(page.locator('[data-explorer-file="python"]')).toBeVisible();
      await expect(
        page.locator('[data-explorer-file="robot"] [data-file-icon="robot"]')
      ).toBeVisible();
      await expect(
        page.locator('[data-explorer-file="python"] [data-file-icon="python"]')
      ).toBeVisible();
      await expect(page.locator('[data-file-icon="cplusplus"]')).toBeVisible();
      await expect(page.locator('.explorer-files')).toContainText('client.py');
      await expect(page.locator('.explorer-files')).toContainText('simulator.cpp');
    }
    await expectNoAxeViolations(page);
  });

  test('switches files from the tabs, keyboard, and desktop explorer', async ({
    page,
    isMobile
  }) => {
    await page.goto(fastHomepage);

    const robotTab = page.locator('[data-source-tab="robot"]');
    const pythonTab = page.locator('[data-source-tab="python"]');
    await pythonTab.click();
    await expect(pythonTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-source-panel="python"]')).toContainText(
      'from client import SimulatorClient'
    );
    await expect(page.locator('[data-source-panel="python"]')).toContainText(
      'client.send("READ_HEALTH_STATUS", {})'
    );
    await expect(
      page.locator('[data-source-panel="python"] [data-syntax-token="python-keyword"]')
    ).not.toHaveCount(0);
    await expect(
      page.locator('[data-source-panel="python"] [data-syntax-token="function"]')
    ).not.toHaveCount(0);
    await expect(
      page.locator('[data-source-panel="python"] [data-syntax-token="string"]')
    ).not.toHaveCount(0);

    await pythonTab.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(robotTab).toBeFocused();
    await expect(robotTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-source-panel="robot"]')).toContainText(
      'Then SUT Response Status Should Be    ${EXPECTED_STATUS}'
    );

    if (!isMobile) {
      await page.locator('[data-explorer-file="python"]').click();
      await expect(pythonTab).toHaveAttribute('aria-selected', 'true');
      await page.locator('[data-explorer-file="robot"]').click();
      await expect(robotTab).toHaveAttribute('aria-selected', 'true');
    }

    await pythonTab.click();
    await page.getByRole('button', { name: 'Focus Robot terminal' }).click();
    await expect(robotTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-test-terminal]')).toBeFocused();
    await expectNoAxeViolations(page);
  });

  test('synchronizes editor stages, terminal output, PASS, and replay without network activity', async ({
    page
  }) => {
    await page.goto(fastHomepage);
    await page.waitForLoadState('networkidle');

    const runtimeRequests: string[] = [];
    const sockets: string[] = [];
    page.on('request', (request) => {
      const requestUrl = new URL(request.url());
      const isDeferredAstroAsset = requestUrl.pathname.startsWith('/@fs/');
      if (['fetch', 'xhr'].includes(request.resourceType()) && !isDeferredAstroAsset) {
        runtimeRequests.push(request.url());
      }
    });
    page.on('websocket', (socket) => sockets.push(socket.url()));
    await page.evaluate(() => {
      const root = document.querySelector('[data-robot-test-execution]');
      const state = window as typeof window & {
        robotStates?: Array<{
          state: string;
          activeFile: string;
          activeSourceLines: { robot?: string; python?: string };
        }>;
        robotCompletions?: number;
      };
      state.robotStates = [];
      state.robotCompletions = 0;
      root?.addEventListener('ldc:robot-test-state', (event) => {
        state.robotStates?.push(
          (
            event as CustomEvent<{
              state: string;
              activeFile: string;
              activeSourceLines: { robot?: string; python?: string };
            }>
          ).detail
        );
      });
      root?.addEventListener('ldc:robot-test-complete', () => {
        state.robotCompletions = (state.robotCompletions ?? 0) + 1;
      });
    });

    const execution = page.locator('[data-robot-test-execution]');
    const runner = page.locator('[data-test-run]');
    await runner.focus();
    await page.keyboard.press('Enter');
    await expect(runner).toBeDisabled();
    await expect(page.locator('.terminal-tabs h3')).toHaveText('Terminal');
    await expect(execution).toHaveAttribute('data-execution-state', 'passed', { timeout: 3_000 });
    await expect(runner).toBeEnabled();
    await expect(runner).toHaveAccessibleName(`Replay ${testTitle}`);
    await expect(page.locator('[data-test-run-icon="play"]')).toBeVisible();
    await expect(page.locator('[data-test-run-icon="spinner"]')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Finish now' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
    await expect(page.locator('[data-source-tab="robot"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('[data-test-result]')).toHaveCount(0);
    await expect(page.locator('[data-test-status]')).toHaveText('1 passed · 0 failed');
    await expect(page.locator('[data-test-state-label]')).toHaveText('PASS');
    await expect(page.locator('.status-result__passed')).toBeVisible();
    await expect(page.locator('[data-completed]')).toHaveCount(0);

    const firstRun = await page.evaluate(() => {
      const state = window as typeof window & {
        robotStates?: Array<{
          state: string;
          activeFile: string;
          activeSourceLines: { robot?: string; python?: string };
        }>;
        robotCompletions?: number;
      };
      return {
        states: state.robotStates ?? [],
        completions: state.robotCompletions ?? 0
      };
    });
    expect(firstRun.states.map((entry) => entry.state)).toEqual(standardStates);
    expect(
      firstRun.states.filter((entry) => entry.activeFile === 'python').map((entry) => entry.state)
    ).toEqual(['connecting', 'requesting']);
    expect(firstRun.states.find((entry) => entry.state === 'connecting')).toMatchObject({
      activeSourceLines: { robot: 'connect', python: 'connect' }
    });
    expect(firstRun.states.every((entry) => !('completedSourceLines' in entry))).toBe(true);
    expect(firstRun.completions).toBe(1);

    const terminalLines = await page
      .locator('[data-terminal-line]')
      .evaluateAll((lines) => lines.map((line) => line.textContent ?? ''));
    const orderedFragments = [
      'GIVEN Simulator Connection Is Open',
      'client.py connecting to simulator:9001',
      'AND Test Session Is Started',
      'START_TEST',
      'WHEN System Health Is Requested',
      'READ_HEALTH_STATUS',
      'Firmware response: READY',
      '{"status":"READY"}',
      'THEN SUT Response Status Should Be',
      'Assertion passed: READY == READY',
      'AND Test Note Is Logged',
      '| PASS |',
      '/portfolio/report.html'
    ];
    const orderedIndices = orderedFragments.map((fragment) =>
      terminalLines.findIndex((line) => line.includes(fragment))
    );
    expect(orderedIndices.every((index) => index >= 0)).toBe(true);
    expect(orderedIndices).toEqual([...orderedIndices].sort((left, right) => left - right));
    expect(runtimeRequests).toEqual([]);
    expect(sockets).toEqual([]);
    await expectNoAxeViolations(page);

    await runner.click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as typeof window & { robotCompletions?: number }).robotCompletions ?? 0
        )
      )
      .toBe(2);
    await expect(execution).toHaveAttribute('data-execution-state', 'passed');
    await expect(page.locator('[data-terminal-line="summary"]')).toHaveCount(1);
  });

  test('allows manual source selection to take precedence during a run', async ({ page }) => {
    await page.goto(fastHomepage);

    await page.locator('[data-test-run]').click();
    await page.locator('[data-source-tab="python"]').click();
    await expect(page.locator('[data-source-tab="python"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('[data-robot-test-execution]')).toHaveAttribute(
      'data-execution-state',
      'passed',
      { timeout: 3_000 }
    );
    await expect(page.locator('[data-source-tab="python"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test('completes immediately and avoids automatic tab motion for reduced-motion users', async ({
    page
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(fastHomepage);

    await page.locator('[data-test-run]').click();
    await expect(page.locator('[data-robot-test-execution]')).toHaveAttribute(
      'data-execution-state',
      'passed'
    );
    await expect(page.locator('[data-source-tab="robot"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('[data-test-terminal]')).toContainText('1 test, 1 passed, 0 failed');
    await expect(page.locator('[data-test-run]')).toHaveAccessibleName(`Replay ${testTitle}`);
  });

  test('cancels safely, survives a persisted page lifecycle event, and supports fault recovery', async ({
    page,
    isMobile
  }) => {
    await page.goto('/');

    await page.locator('[data-test-run]').click();
    await expect(page.locator('[data-test-run-icon="play"]')).toBeHidden();
    await expect(page.locator('[data-test-run-icon="spinner"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Finish now' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('[data-test-live-status]')).toHaveText(
      'Test reset and ready to run.'
    );
    await expect(page.locator('[data-robot-test-execution]')).toHaveAttribute(
      'data-execution-state',
      'idle'
    );
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    });

    if (!isMobile) {
      const runner = page.locator('[data-test-run]');
      await runner.focus();
      await page.keyboard.down('Shift');
      await page.keyboard.press('Enter');
      await page.keyboard.up('Shift');
      await expect(page.locator('[data-robot-test-execution]')).toHaveAttribute(
        'data-execution-mode',
        'fault-recovery'
      );
      await page.getByRole('button', { name: 'Finish now' }).click();
      await expect(page.locator('[data-test-terminal]')).toContainText(
        'No response received within the coffee timeout'
      );
      await expect(page.locator('[data-test-terminal]')).toContainText('| PASS |');
    }
  });

  test('contains the mobile editor and keeps the terminal below the source', async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, 'Narrow layout is covered in the mobile project.');

    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(fastHomepage);
      await page.locator('[data-test-run]').click();
      await expect(page.locator('[data-robot-test-execution]')).toHaveAttribute(
        'data-execution-state',
        'passed',
        { timeout: 3_000 }
      );

      await expectNoHorizontalOverflow(page);
      const terminalBox = await page.locator('.test-terminal').boundingBox();
      const sourceBox = await page.locator('[data-source-viewer]').boundingBox();
      expect(terminalBox).not.toBeNull();
      expect(sourceBox).not.toBeNull();
      expect(terminalBox!.y).toBeGreaterThanOrEqual(sourceBox!.y + sourceBox!.height - 1);
      await expect(page.locator('[data-test-terminal]')).toHaveCSS('overflow-x', 'auto');
      await expect(page.locator('[data-source-panel="robot"] pre')).toHaveCSS('overflow-x', 'auto');
    }
  });

  test('keeps both hero actions functional', async ({ page }) => {
    await page.goto(fastHomepage);
    await page.getByRole('link', { name: 'Explore engineering work' }).click();
    await expect(page).toHaveURL(/#engineering-work$/);
    await page.getByRole('link', { name: 'View HPC research' }).click();
    await expect(page).toHaveURL(/#current-research$/);
  });
});
