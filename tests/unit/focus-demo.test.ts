import { formatLogTime, logSchedule, pipelineSchedule, robotSchedule } from '@/lib/focus-demo';

describe('focus-area demo timelines', () => {
  it('runs the robot test and then passes it', () => {
    const schedule = robotSchedule();

    expect(schedule.runAt).toBeGreaterThan(0);
    expect(schedule.passAt).toBeGreaterThan(schedule.runAt);
    expect(schedule.total).toBe(schedule.passAt);
  });

  it('streams log lines in increasing time and formats timestamps', () => {
    const schedule = logSchedule(7);
    const times = Array.from({ length: 7 }, (_, index) => schedule.lineAt(index));

    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(schedule.doneAt).toBeGreaterThan(times.at(-1)!);
    expect(formatLogTime(0.5)).toBe('00:00.500');
    expect(formatLogTime(62.04)).toBe('01:02.040');
  });

  it('runs stages in order and the jobs of a stage in parallel', () => {
    const { stages, total } = pipelineSchedule([
      { name: 'build', jobs: ['image'] },
      { name: 'test', jobs: ['bit', 'esm', 'elint'] },
      { name: 'report', jobs: ['publish'] }
    ]);
    const [build, test, report] = stages;

    expect(new Set(test!.jobs.map((job) => job.start)).size).toBe(1);
    expect(new Set(test!.jobs.map((job) => job.end)).size).toBe(3);
    expect(test!.jobs[0]!.start).toBeGreaterThan(build!.jobs[0]!.end);
    expect(report!.jobs[0]!.start).toBeGreaterThan(Math.max(...test!.jobs.map((job) => job.end)));
    expect(total).toBe(report!.jobs[0]!.end);
  });
});
