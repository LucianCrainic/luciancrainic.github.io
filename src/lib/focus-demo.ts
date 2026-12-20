/**
 * Timelines for the Work home's focus-area demos, in seconds from the moment a demo starts.
 *
 * The components write these values into `--at` (when a step starts) and `--for` (how long it
 * runs) custom properties; CSS animations read them. Keeping the schedule here keeps it pure,
 * deterministic, and testable.
 */

/** Robot editor: the file is static; pressing Play runs the test in the terminal panel. */
export const ROBOT_TIMING = { start: 0.15, run: 1.05 } as const;

export function robotSchedule() {
  const runAt = ROBOT_TIMING.start;
  const passAt = round(runAt + ROBOT_TIMING.run);
  return { runAt, passAt, total: passAt };
}

/** Simulator log: one line roughly every 0.4 s, with a little jitter so it reads as real. */
export const LOG_TIMING = { start: 0.5, line: 0.42, finish: 0.45 } as const;
const LOG_JITTER = [0, 0.09, -0.05, 0.13, -0.02, 0.07, -0.08, 0.04, 0.11, -0.03] as const;

export function logSchedule(lineCount: number) {
  const lineAt = (index: number) =>
    round(LOG_TIMING.start + index * LOG_TIMING.line + LOG_JITTER[index % LOG_JITTER.length]!);
  const doneAt = round(lineAt(Math.max(lineCount - 1, 0)) + LOG_TIMING.finish);
  return { lineAt, doneAt, total: doneAt };
}

/** Formats a schedule time as the log's `mm:ss.mmm` timestamp. */
export function formatLogTime(seconds: number): string {
  const totalMilliseconds = Math.round(seconds * 1000);
  const minutes = Math.floor(totalMilliseconds / 60_000);
  const rest = totalMilliseconds - minutes * 60_000;
  return `${String(minutes).padStart(2, '0')}:${(rest / 1000).toFixed(3).padStart(6, '0')}`;
}

/** CI/CD pipeline: stages run in order; the jobs of a stage run in parallel. */
export const PIPELINE_TIMING = { start: 0.5, gap: 0.25, job: 0.9, spread: 0.8 } as const;

export interface ScheduledJob {
  name: string;
  start: number;
  end: number;
}

export interface ScheduledStage {
  name: string;
  jobs: ScheduledJob[];
}

export function pipelineSchedule(stages: { name: string; jobs: string[] }[]) {
  let cursor: number = PIPELINE_TIMING.start;
  const scheduled: ScheduledStage[] = stages.map((stage, stageIndex) => {
    const start = cursor;
    const jobs = stage.jobs.map((name, jobIndex) => {
      // Deterministic, varied durations so parallel jobs finish at different times.
      const spread = ((jobIndex * 0.37 + stageIndex * 0.21) % 1) * PIPELINE_TIMING.spread;
      return { name, start: round(start), end: round(start + PIPELINE_TIMING.job + spread) };
    });
    cursor = Math.max(...jobs.map((job) => job.end)) + PIPELINE_TIMING.gap;
    return { name: stage.name, jobs };
  });
  const total = round(Math.max(...scheduled.flatMap((stage) => stage.jobs.map((job) => job.end))));
  return { stages: scheduled, total };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
