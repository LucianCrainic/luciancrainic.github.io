/**
 * DOM-free and three.js-free model for the homepage workspace scene.
 *
 * Everything here is deterministic so the scene can be unit tested, captured as static posters,
 * and frozen at a stable pose when reduced motion is requested.
 */

export const WORKSPACE_LOCATIONS = ['home', 'office'] as const;
export type WorkspaceLocation = (typeof WORKSPACE_LOCATIONS)[number];
export type WorkspaceTheme = 'light' | 'dark';

export interface WorkspaceLocationCopy {
  label: string;
  path: string;
  description: string;
}

export const WORKSPACE_LOCATION_COPY: Record<WorkspaceLocation, WorkspaceLocationCopy> = {
  home: {
    label: 'Home',
    path: '~/home',
    description:
      'Low-poly pixel-art scene of Lucian at a standing desk in his room, writing and running software tests while his two cats keep him company. Every so often he lowers the desk to sit on his chair, then goes to the cat tree to play with both cats using a wand toy.'
  },
  office: {
    label: 'Office',
    path: '~/office',
    description:
      'Low-poly pixel-art scene of Lucian at a standing desk in an open-plan office, writing and running software tests beside a colleague at the next desk and the city outside. Between test runs he works in a small hardware lab against the side wall, powering a radar unit from a bench power supply and feeding it a simulated echo from an RF signal generator until the radar display shows the target and passes, then sits down at the round table to eat lunch.'
  }
};

/** Animation time used for posters, reduced motion, and the first paint. */
export const WORKSPACE_STILL_TIME = 12;

export function parseWorkspaceLocation(value: string | null | undefined): WorkspaceLocation | null {
  return WORKSPACE_LOCATIONS.find((location) => location === value) ?? null;
}

export function otherWorkspaceLocation(location: WorkspaceLocation): WorkspaceLocation {
  return location === 'home' ? 'office' : 'home';
}

/* -------------------------------------------------------------------------------------------- */
/* Terminal commands                                                                             */
/* -------------------------------------------------------------------------------------------- */

/** Context shown in the scene's Starship-style prompt. */
export const WORKSPACE_PROMPT = {
  user: 'lucian',
  python: 'v3.12.7',
  virtualenv: 'robotframework'
} as const;

export type WorkspaceCommandResult =
  | { kind: 'cd'; location: WorkspaceLocation }
  | { kind: 'output'; text: string }
  | { kind: 'clear' }
  | { kind: 'error'; text: string };

export const WORKSPACE_COMMAND_HELP = 'try: cd home · cd office · ls · pwd';

/** Resolves a `cd` target such as `office`, `~/office/`, `..`, `-`, or `~`. */
function resolveCdTarget(
  target: string | undefined,
  current: WorkspaceLocation
): WorkspaceLocation | null {
  // `~` and `..` both lead back to the default room; `cd -` toggles like a real shell.
  if (target === undefined || ['~', '~/', '..', '../'].includes(target)) return 'home';
  if (target === '-') return otherWorkspaceLocation(current);
  if (target === '.' || target === './') return current;
  const name = target
    .replace(/^~\//, '')
    .replace(/^\.\.\//, '')
    .replace(/^\.\//, '')
    .replace(/\/+$/, '');
  return parseWorkspaceLocation(name);
}

/**
 * Interprets one line typed into the scene's terminal. Only a tiny, shell-flavoured vocabulary is
 * understood; everything else returns a friendly error so the prompt never throws.
 */
export function runWorkspaceCommand(
  input: string,
  current: WorkspaceLocation
): WorkspaceCommandResult | null {
  const [command, ...args] = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!command) return null;

  switch (command) {
    case 'cd': {
      if (args.length > 1) return { kind: 'error', text: 'cd: too many arguments' };
      const location = resolveCdTarget(args[0], current);
      return location
        ? { kind: 'cd', location }
        : { kind: 'error', text: `cd: no such directory: ${args[0]}` };
    }
    case 'ls':
      return { kind: 'output', text: WORKSPACE_LOCATIONS.map((name) => `${name}/`).join('  ') };
    case 'pwd':
      return { kind: 'output', text: WORKSPACE_LOCATION_COPY[current].path };
    case 'clear':
      return { kind: 'clear' };
    case 'help':
    case '?':
      return { kind: 'output', text: WORKSPACE_COMMAND_HELP };
    default: {
      // Typing a bare location name is a forgivable shortcut for `cd <name>`.
      const location = parseWorkspaceLocation(command);
      if (location && args.length === 0) return { kind: 'cd', location };
      return { kind: 'error', text: `${command}: command not found — ${WORKSPACE_COMMAND_HELP}` };
    }
  }
}

/* -------------------------------------------------------------------------------------------- */
/* Easing                                                                                        */
/* -------------------------------------------------------------------------------------------- */

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const easeInCubic = (t: number): number => t * t * t;

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

export function easeOutBack(t: number, overshoot = 1.55): number {
  const shifted = t - 1;
  return 1 + (overshoot + 1) * shifted ** 3 + overshoot * shifted ** 2;
}

export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;

/* -------------------------------------------------------------------------------------------- */
/* Location transition                                                                           */
/* -------------------------------------------------------------------------------------------- */

export const TRANSITION_TIMING = {
  /** Outgoing props shrink away, smallest first. */
  exitDuration: 0.34,
  exitStagger: 0.022,
  /** Floors, lights, and the outfit swap while the image is at its most pixelated. */
  swapAt: 0.62,
  /** Incoming props fall into place with a small overshoot. */
  enterDuration: 0.5,
  enterStagger: 0.045,
  enterDrop: 2.4,
  /** Extra pixel scale reached at the swap point. */
  pixelBoost: 3
} as const;

export interface PropTransform {
  scale: number;
  offsetY: number;
  visible: boolean;
}

export interface TransitionFrame {
  /** Multiplier for the rendering pixel size; 1 when no transition is visible. */
  pixelScale: number;
  /** True once floors, lights, and outfit belong to the incoming location. */
  swapped: boolean;
  outgoing: PropTransform[];
  incoming: PropTransform[];
  done: boolean;
}

export function transitionDuration(incomingCount: number): number {
  const { swapAt, enterDuration, enterStagger } = TRANSITION_TIMING;
  return swapAt + Math.max(0, incomingCount - 1) * enterStagger + enterDuration;
}

/**
 * Computes every prop transform for a location change `elapsed` seconds after it started.
 * Outgoing props are listed in build order and leave in reverse, so small details vanish before
 * the furniture that holds them. Incoming props arrive in build order.
 */
export function getTransitionFrame(
  elapsed: number,
  outgoingCount: number,
  incomingCount: number
): TransitionFrame {
  const timing = TRANSITION_TIMING;
  const total = transitionDuration(incomingCount);
  const time = Math.max(0, elapsed);
  const done = time >= total;
  const swapped = time >= timing.swapAt;

  const outgoing = Array.from({ length: outgoingCount }, (_, index): PropTransform => {
    const order = outgoingCount - 1 - index;
    const progress = clamp01((time - order * timing.exitStagger) / timing.exitDuration);
    const scale = 1 - easeInCubic(progress);
    return { scale, offsetY: 0, visible: !swapped && scale > 0.001 };
  });

  const incoming = Array.from({ length: incomingCount }, (_, index): PropTransform => {
    const start = timing.swapAt + index * timing.enterStagger;
    const progress = clamp01((time - start) / timing.enterDuration);
    return {
      scale: done ? 1 : 0.55 + 0.45 * easeOutCubic(progress),
      offsetY: done ? 0 : timing.enterDrop * (1 - easeOutBack(progress)),
      visible: done || progress > 0
    };
  });

  let pixelScale = 1;
  if (!done) {
    const rise = clamp01(time / timing.swapAt);
    const fall = clamp01((time - timing.swapAt) / (timing.enterDuration * 0.9));
    const envelope = time < timing.swapAt ? easeInOutSine(rise) : 1 - easeInOutSine(fall);
    // Quantized steps keep the effect looking like a change of resolution, not a blur.
    pixelScale = 1 + Math.round(envelope * (timing.pixelBoost - 1) * 2) / 2;
  }

  return { pixelScale, swapped, outgoing, incoming, done };
}

/* -------------------------------------------------------------------------------------------- */
/* Monitor content                                                                               */
/* -------------------------------------------------------------------------------------------- */

export type ScreenPhase = 'writing' | 'running' | 'passed';

export interface ScreenFrame {
  phase: ScreenPhase;
  /** Number of code lines typed so far. */
  codeLines: number;
  /** Number of test results printed in the terminal. */
  testsReported: number;
  /** Characters of the line currently being typed, as a 0..1 fraction. */
  cursorProgress: number;
  /** Whether the text cursor is visible in this blink cycle. */
  cursorVisible: boolean;
}

export const SCREEN_TIMING = {
  writing: 6.4,
  running: 4.8,
  passed: 2.8
} as const;

export const SCREEN_CODE_LINE_COUNT = 9;
export const SCREEN_TEST_COUNT = 8;

export const screenLoopDuration = (): number =>
  SCREEN_TIMING.writing + SCREEN_TIMING.running + SCREEN_TIMING.passed;

export function getScreenFrame(time: number): ScreenFrame {
  const loop = screenLoopDuration();
  const t = ((time % loop) + loop) % loop;
  const cursorVisible = Math.floor(t * 2.2) % 2 === 0;

  if (t < SCREEN_TIMING.writing) {
    const typed = (t / SCREEN_TIMING.writing) * SCREEN_CODE_LINE_COUNT;
    return {
      phase: 'writing',
      codeLines: Math.floor(typed),
      testsReported: 0,
      cursorProgress: typed % 1,
      cursorVisible
    };
  }

  const runningTime = t - SCREEN_TIMING.writing;
  if (runningTime < SCREEN_TIMING.running) {
    return {
      phase: 'running',
      codeLines: SCREEN_CODE_LINE_COUNT,
      testsReported: Math.min(
        SCREEN_TEST_COUNT,
        Math.floor((runningTime / SCREEN_TIMING.running) * (SCREEN_TEST_COUNT + 1))
      ),
      cursorProgress: 0,
      cursorVisible
    };
  }

  return {
    phase: 'passed',
    codeLines: SCREEN_CODE_LINE_COUNT,
    testsReported: SCREEN_TEST_COUNT,
    cursorProgress: 0,
    cursorVisible
  };
}

export const SCREEN_STATUS_COPY: Record<ScreenPhase, string> = {
  writing: 'writing tests',
  running: 'running suite',
  passed: `${SCREEN_TEST_COUNT} passed`
};

/* -------------------------------------------------------------------------------------------- */
/* Rendering resolution                                                                          */
/* -------------------------------------------------------------------------------------------- */

/** Target internal width; the canvas is upscaled with nearest-neighbour sampling. */
export const PIXEL_TARGET_WIDTH = 300;

export interface PixelResolution {
  width: number;
  height: number;
  pixelSize: number;
}

export function getPixelResolution(
  cssWidth: number,
  cssHeight: number,
  pixelScale = 1
): PixelResolution {
  const basePixel = Math.max(1.5, cssWidth / PIXEL_TARGET_WIDTH);
  const pixelSize = basePixel * Math.max(1, pixelScale);
  return {
    width: Math.max(1, Math.round(cssWidth / pixelSize)),
    height: Math.max(1, Math.round(cssHeight / pixelSize)),
    pixelSize
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Deterministic pseudo-random values                                                            */
/* -------------------------------------------------------------------------------------------- */

/** Mulberry32: small seeded generator so procedural details stay identical between builds. */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
