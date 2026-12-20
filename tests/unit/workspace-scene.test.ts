import {
  HOME_CAT_ROUTE,
  PIXEL_TARGET_WIDTH,
  SCREEN_CODE_LINE_COUNT,
  SCREEN_TEST_COUNT,
  SCREEN_TIMING,
  TRANSITION_TIMING,
  WORKSPACE_LOCATIONS,
  WORKSPACE_LOCATION_COPY,
  WORKSPACE_STILL_TIME,
  createSeededRandom,
  getPatrolPose,
  getPixelResolution,
  getScreenFrame,
  getTransitionFrame,
  otherWorkspaceLocation,
  parseWorkspaceLocation,
  patrolLoopDuration,
  runWorkspaceCommand,
  screenLoopDuration,
  transitionDuration
} from '@/lib/workspace-scene/timeline';

describe('workspace scene locations', () => {
  it('parses only known locations', () => {
    expect(parseWorkspaceLocation('home')).toBe('home');
    expect(parseWorkspaceLocation('office')).toBe('office');
    expect(parseWorkspaceLocation('garage')).toBeNull();
    expect(parseWorkspaceLocation(null)).toBeNull();
    expect(otherWorkspaceLocation('home')).toBe('office');
    expect(otherWorkspaceLocation('office')).toBe('home');
  });

  it('describes every location for assistive technology', () => {
    for (const location of WORKSPACE_LOCATIONS) {
      const copy = WORKSPACE_LOCATION_COPY[location];
      expect(copy.description).toMatch(/standing desk/);
      expect(copy.description).toMatch(/software tests/);
      expect(copy.path).toBe(`~/${location}`);
    }
    expect(WORKSPACE_LOCATION_COPY.home.description).toMatch(/two cats/);
  });
});

describe('workspace terminal commands', () => {
  it('changes location with cd and its shell-style shortcuts', () => {
    expect(runWorkspaceCommand('cd office', 'home')).toEqual({ kind: 'cd', location: 'office' });
    expect(runWorkspaceCommand('  CD   ~/office/ ', 'home')).toEqual({
      kind: 'cd',
      location: 'office'
    });
    expect(runWorkspaceCommand('cd home', 'office')).toEqual({ kind: 'cd', location: 'home' });
    expect(runWorkspaceCommand('cd', 'office')).toEqual({ kind: 'cd', location: 'home' });
    expect(runWorkspaceCommand('cd ~', 'office')).toEqual({ kind: 'cd', location: 'home' });
    expect(runWorkspaceCommand('cd ..', 'office')).toEqual({ kind: 'cd', location: 'home' });
    expect(runWorkspaceCommand('cd -', 'home')).toEqual({ kind: 'cd', location: 'office' });
    expect(runWorkspaceCommand('cd .', 'office')).toEqual({ kind: 'cd', location: 'office' });
    expect(runWorkspaceCommand('office', 'home')).toEqual({ kind: 'cd', location: 'office' });
  });

  it('answers ls, pwd, help, and clear', () => {
    expect(runWorkspaceCommand('ls', 'home')).toEqual({ kind: 'output', text: 'home/  office/' });
    expect(runWorkspaceCommand('pwd', 'office')).toEqual({ kind: 'output', text: '~/office' });
    expect(runWorkspaceCommand('help', 'home')).toMatchObject({ kind: 'output' });
    expect(runWorkspaceCommand('clear', 'home')).toEqual({ kind: 'clear' });
  });

  it('ignores blank input and reports unknown commands and directories', () => {
    expect(runWorkspaceCommand('   ', 'home')).toBeNull();
    expect(runWorkspaceCommand('cd garage', 'home')).toEqual({
      kind: 'error',
      text: 'cd: no such directory: garage'
    });
    expect(runWorkspaceCommand('cd home office', 'home')).toMatchObject({ kind: 'error' });
    expect(runWorkspaceCommand('rm -rf /', 'home')).toMatchObject({
      kind: 'error',
      text: expect.stringMatching(/^rm: command not found/)
    });
  });
});

describe('location transition', () => {
  it('starts with the outgoing room intact and ends with only the incoming room', () => {
    const start = getTransitionFrame(0, 6, 8);
    expect(start.swapped).toBe(false);
    expect(start.pixelScale).toBe(1);
    expect(start.outgoing.every((prop) => prop.visible && prop.scale === 1)).toBe(true);
    expect(start.incoming.every((prop) => !prop.visible)).toBe(true);

    const end = getTransitionFrame(transitionDuration(8), 6, 8);
    expect(end.done).toBe(true);
    expect(end.pixelScale).toBe(1);
    expect(end.outgoing.every((prop) => !prop.visible)).toBe(true);
    expect(
      end.incoming.every((prop) => prop.visible && prop.scale === 1 && prop.offsetY === 0)
    ).toBe(true);
  });

  it('peaks in pixel size at the swap point with quantized steps', () => {
    const swap = getTransitionFrame(TRANSITION_TIMING.swapAt, 4, 4);
    expect(swap.swapped).toBe(true);
    expect(swap.pixelScale).toBe(TRANSITION_TIMING.pixelBoost);

    for (let time = 0; time < transitionDuration(4); time += 0.01) {
      const { pixelScale } = getTransitionFrame(time, 4, 4);
      expect(pixelScale).toBeGreaterThanOrEqual(1);
      expect(pixelScale).toBeLessThanOrEqual(TRANSITION_TIMING.pixelBoost);
      expect(Number.isInteger(pixelScale * 2)).toBe(true);
    }
  });

  it('removes small outgoing details before the furniture that holds them', () => {
    const frame = getTransitionFrame(TRANSITION_TIMING.exitDuration * 0.6, 5, 5);
    const scales = frame.outgoing.map((prop) => prop.scale);
    for (let index = 1; index < scales.length; index += 1) {
      expect(scales[index]).toBeLessThanOrEqual(scales[index - 1] ?? 1);
    }
  });

  it('drops incoming props in build order', () => {
    const frame = getTransitionFrame(TRANSITION_TIMING.swapAt + 0.1, 3, 5);
    const offsets = frame.incoming.map((prop) => prop.offsetY);
    expect(offsets[0]).toBeLessThan(offsets[4] ?? 0);
    expect(frame.incoming[4]?.visible).toBe(false);
  });
});

describe('cat patrol', () => {
  it('is periodic and continuous', () => {
    const loop = patrolLoopDuration(HOME_CAT_ROUTE);
    const first = getPatrolPose(2, HOME_CAT_ROUTE);
    const repeated = getPatrolPose(2 + loop, HOME_CAT_ROUTE);
    expect(repeated.x).toBeCloseTo(first.x, 6);
    expect(repeated.z).toBeCloseTo(first.z, 6);

    let previous = getPatrolPose(0, HOME_CAT_ROUTE);
    for (let time = 0.05; time < loop; time += 0.05) {
      const pose = getPatrolPose(time, HOME_CAT_ROUTE);
      expect(Math.hypot(pose.x - previous.x, pose.z - previous.z)).toBeLessThan(0.05);
      previous = pose;
    }
  });

  it('stays on the floor and sits at every stop', () => {
    const loop = patrolLoopDuration(HOME_CAT_ROUTE);
    const states = new Set<string>();
    for (let time = 0; time < loop; time += 0.1) {
      const pose = getPatrolPose(time, HOME_CAT_ROUTE);
      states.add(pose.state);
      expect(Math.abs(pose.x)).toBeLessThan(2.6);
      expect(Math.abs(pose.z)).toBeLessThan(2.6);
    }
    expect(states).toEqual(new Set(['sit', 'walk']));
  });
});

describe('monitor screen', () => {
  it('writes code, runs the suite, and reports every test as passed', () => {
    const writing = getScreenFrame(SCREEN_TIMING.writing / 2);
    expect(writing.phase).toBe('writing');
    expect(writing.codeLines).toBeLessThan(SCREEN_CODE_LINE_COUNT);
    expect(writing.testsReported).toBe(0);

    const running = getScreenFrame(SCREEN_TIMING.writing + SCREEN_TIMING.running / 2);
    expect(running.phase).toBe('running');
    expect(running.codeLines).toBe(SCREEN_CODE_LINE_COUNT);
    expect(running.testsReported).toBeGreaterThan(0);
    expect(running.testsReported).toBeLessThan(SCREEN_TEST_COUNT);

    const passed = getScreenFrame(SCREEN_TIMING.writing + SCREEN_TIMING.running + 0.5);
    expect(passed.phase).toBe('passed');
    expect(passed.testsReported).toBe(SCREEN_TEST_COUNT);
  });

  it('loops and never reports more tests than exist', () => {
    const loop = screenLoopDuration();
    expect(getScreenFrame(1 + loop)).toEqual(getScreenFrame(1));
    for (let time = 0; time < loop; time += 0.1) {
      expect(getScreenFrame(time).testsReported).toBeLessThanOrEqual(SCREEN_TEST_COUNT);
    }
  });

  it('uses a passing still frame for posters and reduced motion', () => {
    expect(getScreenFrame(WORKSPACE_STILL_TIME).phase).toBe('passed');
  });
});

describe('pixel resolution', () => {
  it('keeps the internal width near the pixel-art target', () => {
    const desktop = getPixelResolution(645, 537.5);
    expect(desktop.width).toBe(PIXEL_TARGET_WIDTH);
    expect(desktop.height).toBe(250);

    const boosted = getPixelResolution(645, 537.5, 3);
    expect(boosted.width).toBe(PIXEL_TARGET_WIDTH / 3);
  });

  it('never makes pixels smaller than 1.5 CSS pixels on narrow screens', () => {
    const mobile = getPixelResolution(330, 275);
    expect(mobile.pixelSize).toBe(1.5);
    expect(mobile.width).toBe(220);
  });
});

describe('seeded random', () => {
  it('is deterministic and bounded', () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const values = Array.from({ length: 20 }, () => first());
    expect(values).toEqual(Array.from({ length: 20 }, () => second()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
  });
});
