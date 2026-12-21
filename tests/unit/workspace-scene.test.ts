import { createSeededRandom } from '@/lib/pixel-scene/random';
import {
  DESK_TRAVEL,
  HERO_DESK_SPOT,
  HOME_CURIOUS_CAT_TRACK,
  HOME_HERO_TRACK,
  HOME_SLEEPY_CAT_TRACK,
  HOME_SPOTS,
  LAB_SUPPLY_VOLTS,
  LAB_TIMING,
  OFFICE_HERO_TRACK,
  OFFICE_SPOTS,
  createTrack,
  getHomeRoutine,
  getLabFrame,
  getOfficeRoutine,
  getPlayCrouch,
  getTrackPose
} from '@/lib/workspace-scene/routines';
import {
  PIXEL_TARGET_WIDTH,
  TRANSITION_TIMING,
  getPixelResolution,
  getTransitionFrame,
  transitionDuration
} from '@/lib/pixel-scene/motion';
import {
  WORKSPACE_LOCATIONS,
  WORKSPACE_LOCATION_COPY,
  WORKSPACE_STILL_TIME,
  otherWorkspaceLocation,
  parseWorkspaceLocation,
  runWorkspaceCommand
} from '@/lib/workspace-scene/timeline';
import {
  SCREEN_CODE_LINE_COUNT,
  SCREEN_TEST_COUNT,
  SCREEN_TIMING,
  getScreenFrame,
  screenLoopDuration
} from '@/lib/workspace-scene/screen';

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

const angleBetween = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Samples a track and checks that it never teleports or snaps round. */
function expectContinuous(track: Parameters<typeof getTrackPose>[0]): void {
  let previous = getTrackPose(track, 0);
  for (let time = 0.02; time <= track.duration; time += 0.02) {
    const pose = getTrackPose(track, time);
    expect(Math.hypot(pose.x - previous.x, pose.z - previous.z)).toBeLessThan(0.06);
    expect(Math.abs(pose.y - previous.y)).toBeLessThan(0.1);
    expect(angleBetween(pose.heading, previous.heading)).toBeLessThan(0.4);
    previous = pose;
  }
}

describe('tracks', () => {
  const track = createTrack({ x: 0, y: 0, z: 0, heading: 0 }, [
    { action: 'walk', duration: 2, to: { x: 2 } },
    { action: 'jump', duration: 1, to: { x: 0, y: 1 }, arc: 0.5 },
    { action: 'jump', duration: 1, to: { y: 0 } }
  ]);

  it('chains steps from where the previous one ended and loops', () => {
    expect(track.duration).toBe(4);
    expect(getTrackPose(track, 1)).toMatchObject({ x: 1, z: 0, action: 'walk', progress: 0.5 });
    expect(getTrackPose(track, 3.5)).toMatchObject({ x: 0, y: 0.5, action: 'jump', step: 2 });
    expect(getTrackPose(track, 5)).toEqual(getTrackPose(track, 1));
  });

  it('faces the direction of travel and adds the jump arc', () => {
    expect(getTrackPose(track, 1).heading).toBeCloseTo(Math.PI / 2, 6);
    expect(getTrackPose(track, 2.5).y).toBeCloseTo(0.5 + 0.5, 6);
  });
});

describe('daily routines', () => {
  it('loops every track of a room in step', () => {
    expect(HOME_HERO_TRACK.duration).toBeCloseTo(64, 6);
    expect(HOME_SLEEPY_CAT_TRACK.duration).toBeCloseTo(HOME_HERO_TRACK.duration, 6);
    expect(HOME_CURIOUS_CAT_TRACK.duration).toBeCloseTo(HOME_HERO_TRACK.duration, 6);
    expect(OFFICE_HERO_TRACK.duration).toBeCloseTo(60, 6);
  });

  it('moves everyone smoothly, without teleports or sudden turns', () => {
    for (const track of [
      HOME_HERO_TRACK,
      HOME_SLEEPY_CAT_TRACK,
      HOME_CURIOUS_CAT_TRACK,
      OFFICE_HERO_TRACK
    ]) {
      expectContinuous(track);
    }
  });

  it('keeps everyone inside the room', () => {
    for (const track of [HOME_HERO_TRACK, HOME_CURIOUS_CAT_TRACK, OFFICE_HERO_TRACK]) {
      for (let time = 0; time < track.duration; time += 0.1) {
        const pose = getTrackPose(track, time);
        expect(Math.abs(pose.x)).toBeLessThan(2.8);
        expect(Math.abs(pose.z)).toBeLessThan(2.8);
      }
    }
  });

  it('types at the standing desk in the still frame used for posters', () => {
    for (const routine of [getHomeRoutine, getOfficeRoutine]) {
      const { hero, deskLift } = routine(WORKSPACE_STILL_TIME);
      expect(hero.action).toBe('type');
      expect(hero).toMatchObject({ x: HERO_DESK_SPOT.x, z: HERO_DESK_SPOT.z });
      expect(deskLift).toBe(0);
    }
  });

  it('lowers the desk and rolls the chair in before Lucian sits at home', () => {
    const actions = new Set<string>();
    for (let time = 0; time < HOME_HERO_TRACK.duration; time += 0.05) {
      const frame = getHomeRoutine(time);
      actions.add(frame.hero.action);
      if (frame.hero.action === 'type-seated') {
        expect(frame.deskLift).toBe(1);
        expect(frame.chair.z).toBeCloseTo(HOME_SPOTS.chairSeated.z, 6);
      }
      if (frame.hero.action === 'type') {
        expect(frame.deskLift).toBe(0);
        expect(frame.chair.z).toBeCloseTo(HOME_SPOTS.chairParked.z, 6);
      }
      expect(frame.deskLift).toBeGreaterThanOrEqual(0);
      expect(frame.deskLift).toBeLessThanOrEqual(1);
    }
    expect(actions).toEqual(
      new Set([
        'type',
        'desk-down',
        'sit-down',
        'type-seated',
        'stand-up',
        'desk-up',
        'walk',
        'idle',
        'play'
      ])
    );
    expect(DESK_TRAVEL).toBeGreaterThan(0.2);
  });

  it('brings both cats to Lucian while he plays at the cat tree', () => {
    const playStart = HOME_HERO_TRACK.segments.find((step) => step.action === 'play');
    expect(playStart).toBeDefined();
    const middle = (playStart?.start ?? 0) + (playStart?.duration ?? 0) * 0.75;
    const frame = getHomeRoutine(middle);
    expect(frame.hero).toMatchObject({ action: 'play', ...HOME_SPOTS.play });
    expect(frame.curiousCat).toMatchObject({ action: 'perch', ...HOME_SPOTS.perch });
    expect(frame.sleepyCat).toMatchObject({ action: 'paw', ...HOME_SPOTS.pet });
    expect(getPlayCrouch(0)).toBe(0);
    expect(getPlayCrouch((playStart?.duration ?? 0) * 0.75)).toBe(1);
    expect(getHomeRoutine(5).sleepyCat.action).toBe('sleep');
  });

  it('visits the lab and sits down for lunch in the office', () => {
    const visited = new Map<string, { x: number; z: number }>();
    for (let time = 0; time < OFFICE_HERO_TRACK.duration; time += 0.1) {
      const { hero } = getOfficeRoutine(time);
      if (!visited.has(hero.action)) visited.set(hero.action, { x: hero.x, z: hero.z });
    }
    expect(visited.get('lab')).toEqual(OFFICE_SPOTS.lab);
    expect(visited.has('eat')).toBe(true);
    const eating = [...Array(600).keys()]
      .map((step) => getOfficeRoutine(step / 10))
      .find((frame) => frame.hero.action === 'eat');
    expect(eating?.hero).toMatchObject(OFFICE_SPOTS.lunchSeat);
  });
});

describe('office hardware lab', () => {
  it('leaves the radar and instruments off while Lucian is elsewhere', () => {
    expect(getLabFrame(null)).toEqual({
      task: null,
      volts: 0,
      amps: 0,
      rf: false,
      target: false,
      status: 'off'
    });
  });

  it('powers the radar, injects an RF echo, and passes once the target is detected', () => {
    expect(getLabFrame(0.5)).toMatchObject({ task: 'power', volts: 0, status: 'off' });
    const powered = getLabFrame(LAB_TIMING.tuneAt + 0.1);
    expect(powered).toMatchObject({ task: 'tune', rf: false, status: 'testing' });
    expect(powered.volts).toBe(LAB_SUPPLY_VOLTS);
    const injected = getLabFrame(LAB_TIMING.targetAt + 0.1);
    expect(injected).toMatchObject({ rf: true, target: true, status: 'testing' });
    expect(injected.amps).toBeGreaterThan(powered.amps);
    expect(getLabFrame(LAB_TIMING.passAt + 0.1)).toMatchObject({
      task: 'verify',
      target: true,
      status: 'pass'
    });
  });

  it('never reports a target without the RF generator', () => {
    for (let time = 0; time < 10; time += 0.05) {
      const frame = getLabFrame(time);
      if (frame.target) expect(frame.rf).toBe(true);
      if (frame.rf) expect(frame.volts).toBeGreaterThan(0);
    }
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
