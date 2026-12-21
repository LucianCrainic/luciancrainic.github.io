/**
 * The workspace monitor's writing, running, and passed loop. Renderer-only: kept out of
 * `timeline.ts`, which the scene's shell loads up front.
 */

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
