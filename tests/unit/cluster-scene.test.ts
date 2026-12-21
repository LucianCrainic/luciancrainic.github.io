import { CLUSTER_LEVEL_DESCRIPTIONS } from '@/lib/cluster-scene/descriptions';
import {
  CLUSTER_JOBS,
  CLUSTER_NODE_COUNT,
  SCHEDULE_LOOP,
  countAllocatedNodes,
  getNodeAllocation,
  isJobRunning,
  pointOnPath
} from '@/lib/cluster-scene/schedule';
import {
  CLUSTER_LEVELS,
  CLUSTER_LEVEL_COPY,
  CLUSTER_STILL_TIME,
  childClusterLevel,
  clusterPlaceholder,
  nextClusterLevel,
  parentClusterLevel,
  parseClusterLevel,
  resolveClusterPath,
  runClusterCommand
} from '@/lib/cluster-scene/timeline';
import { PIXEL_GLYPHS, pixelTextWidth } from '@/lib/pixel-scene/pixel-font';

describe('cluster scene levels', () => {
  it('parses only known levels and walks the hierarchy', () => {
    expect(CLUSTER_LEVELS).toEqual(['cluster', 'node', 'package']);
    expect(parseClusterLevel('node')).toBe('node');
    expect(parseClusterLevel('rack')).toBeNull();
    expect(parseClusterLevel(null)).toBeNull();
    expect(parentClusterLevel('package')).toBe('node');
    expect(parentClusterLevel('cluster')).toBe('cluster');
    expect(childClusterLevel('cluster')).toBe('node');
    expect(childClusterLevel('package')).toBe('package');
    expect(nextClusterLevel('package')).toBe('cluster');
    expect(nextClusterLevel('cluster', -1)).toBe('package');
  });

  it('describes every level with a nested path and a prompt host', () => {
    expect(CLUSTER_LEVEL_COPY.cluster).toMatchObject({ host: 'login01', path: '~/cluster' });
    expect(CLUSTER_LEVEL_COPY.node).toMatchObject({ host: 'node07', path: '~/cluster/node07' });
    expect(CLUSTER_LEVEL_COPY.package.path).toBe('~/cluster/node07/socket0');
    for (const level of CLUSTER_LEVELS) {
      expect(CLUSTER_LEVEL_DESCRIPTIONS[level]).toMatch(/^Low-poly pixel-art/);
    }
    expect(CLUSTER_LEVEL_DESCRIPTIONS.node).toContain('High-Bandwidth Memory');
    expect(clusterPlaceholder('cluster')).toBe('cd node07');
    expect(clusterPlaceholder('package')).toBe('cd ../..');
  });
});

describe('cluster terminal', () => {
  it('resolves relative, absolute, and shortcut paths', () => {
    expect(resolveClusterPath('node07', 'cluster')).toBe('node');
    expect(resolveClusterPath('node07/socket0/', 'cluster')).toBe('package');
    expect(resolveClusterPath('socket0', 'node')).toBe('package');
    expect(resolveClusterPath('..', 'package')).toBe('node');
    expect(resolveClusterPath('../..', 'package')).toBe('cluster');
    expect(resolveClusterPath('..', 'cluster')).toBe('cluster');
    expect(resolveClusterPath('~/cluster/node07', 'package')).toBe('node');
    expect(resolveClusterPath(undefined, 'package')).toBe('cluster');
    expect(resolveClusterPath('package', 'cluster')).toBe('package');
    expect(resolveClusterPath('-', 'node', 'cluster')).toBe('cluster');
    expect(resolveClusterPath('socket0', 'cluster')).toBeNull();
    expect(resolveClusterPath('/etc', 'cluster')).toBeNull();
  });

  it('runs a small, shell-flavoured vocabulary without throwing', () => {
    expect(runClusterCommand('  ', 'cluster')).toBeNull();
    expect(runClusterCommand('cd node07', 'cluster')).toEqual({ kind: 'cd', level: 'node' });
    expect(runClusterCommand('CD ..', 'node')).toEqual({ kind: 'cd', level: 'cluster' });
    expect(runClusterCommand('ssh node07', 'cluster')).toEqual({ kind: 'cd', level: 'node' });
    expect(runClusterCommand('ssh login01', 'package')).toEqual({ kind: 'cd', level: 'cluster' });
    expect(runClusterCommand('package', 'cluster')).toEqual({ kind: 'cd', level: 'package' });
    expect(runClusterCommand('pwd', 'package')).toEqual({
      kind: 'output',
      text: '~/cluster/node07/socket0'
    });
    expect(runClusterCommand('hostname', 'node')).toEqual({ kind: 'output', text: 'node07' });
    expect(runClusterCommand('ls', 'cluster')).toMatchObject({ kind: 'output' });
    expect(runClusterCommand('squeue', 'cluster')).toMatchObject({
      kind: 'output',
      text: expect.stringContaining('llm-bench')
    });
    expect(runClusterCommand('lstopo', 'node')).toMatchObject({
      text: expect.stringContaining('HBM')
    });
    expect(runClusterCommand('clear', 'node')).toEqual({ kind: 'clear' });

    expect(runClusterCommand('cd rack9', 'cluster')).toEqual({
      kind: 'error',
      text: 'cd: no such directory: rack9'
    });
    expect(runClusterCommand('cd -', 'cluster')).toEqual({
      kind: 'error',
      text: 'cd: OLDPWD not set'
    });
    expect(runClusterCommand('cd a b', 'cluster')).toMatchObject({ kind: 'error' });
    expect(runClusterCommand('ssh gpu99', 'cluster')).toMatchObject({ kind: 'error' });
    expect(runClusterCommand('rm -rf /', 'cluster')).toMatchObject({
      kind: 'error',
      text: expect.stringContaining('command not found')
    });
  });
});

describe('cluster schedule', () => {
  it('only allocates nodes that exist, and never two jobs to one node at once', () => {
    for (const job of CLUSTER_JOBS) {
      expect(job.duration).toBeLessThan(SCHEDULE_LOOP);
      for (const node of job.nodes) {
        expect(node).toBeGreaterThanOrEqual(0);
        expect(node).toBeLessThan(CLUSTER_NODE_COUNT);
      }
    }
    for (let time = 0; time < SCHEDULE_LOOP; time += 0.5) {
      const holders = new Map<number, number>();
      CLUSTER_JOBS.forEach((job, index) => {
        if (!isJobRunning(job, time)) return;
        for (const node of job.nodes) {
          expect(holders.has(node), `node ${node} at ${time}s`).toBe(false);
          holders.set(node, index);
        }
      });
    }
  });

  it('is deterministic, loops, and keeps the room busy but not full at the still time', () => {
    const still = getNodeAllocation(CLUSTER_STILL_TIME);
    expect(getNodeAllocation(CLUSTER_STILL_TIME)).toEqual(still);
    expect(getNodeAllocation(CLUSTER_STILL_TIME + SCHEDULE_LOOP)).toEqual(still);
    const allocated = countAllocatedNodes(still);
    expect(allocated).toBeGreaterThan(CLUSTER_NODE_COUNT / 3);
    expect(allocated).toBeLessThan(CLUSTER_NODE_COUNT);
    // The thesis benchmark is running in the posters.
    expect(still).toContain(CLUSTER_JOBS.findIndex((job) => job.name === 'llm-bench'));
  });
});

describe('packet paths', () => {
  const path = [
    [0, 0, 0],
    [2, 0, 0],
    [2, 0, 2]
  ] as const;

  it('interpolates by arc length and wraps around', () => {
    expect(pointOnPath(path, 0)).toEqual([0, 0, 0]);
    expect(pointOnPath(path, 0.25)).toEqual([1, 0, 0]);
    expect(pointOnPath(path, 0.75)).toEqual([2, 0, 1]);
    expect(pointOnPath(path, 1.25)).toEqual([1, 0, 0]);
    expect(pointOnPath(path, -0.25)).toEqual([2, 0, 1]);
    expect(pointOnPath([[1, 2, 3]], 0.4)).toEqual([1, 2, 3]);
    expect(pointOnPath([], 0.4)).toEqual([0, 0, 0]);
  });
});

describe('pixel font', () => {
  it('has a 3×5 glyph for every character the scenes draw', () => {
    const labels = [
      'SLURM',
      'JOB',
      'ST',
      'PD',
      ' R',
      'HBM',
      'DDR',
      '40/40',
      ...CLUSTER_JOBS.map((job) => job.name.slice(0, 9))
    ];
    for (const character of new Set(labels.join('').toUpperCase())) {
      const glyph = PIXEL_GLYPHS[character];
      expect(glyph, `glyph for "${character}"`).toBeDefined();
      expect(glyph).toHaveLength(5);
      for (const row of glyph!) expect(row).toMatch(/^[01]{3}$/);
    }
    expect(pixelTextWidth('HBM')).toBe(11);
    expect(pixelTextWidth('')).toBe(0);
  });
});
