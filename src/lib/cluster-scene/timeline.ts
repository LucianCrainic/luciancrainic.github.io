/**
 * DOM-free and three.js-free model for the Research home's cluster scene.
 *
 * The scene zooms through three levels of an HPC system: the machine room, one compute node,
 * and one CPU package. Everything here is deterministic so it can be unit tested, captured as
 * static posters, and frozen at a stable frame when reduced motion is requested.
 */

export const CLUSTER_LEVELS = ['cluster', 'node', 'package'] as const;
export type ClusterLevel = (typeof CLUSTER_LEVELS)[number];
export type ClusterTheme = 'light' | 'dark';

export interface ClusterLevelCopy {
  label: string;
  /** Host shown in the prompt: the login node for the room, the compute node inside it. */
  host: string;
  path: string;
}

export const CLUSTER_NODE_NAME = 'node07';
export const CLUSTER_SOCKET_NAME = 'socket0';

export const CLUSTER_LEVEL_COPY: Record<ClusterLevel, ClusterLevelCopy> = {
  cluster: {
    label: 'Cluster',
    host: 'login01',
    path: '~/cluster'
  },
  node: {
    label: 'Node',
    host: CLUSTER_NODE_NAME,
    path: `~/cluster/${CLUSTER_NODE_NAME}`
  },
  package: {
    label: 'Package',
    host: CLUSTER_NODE_NAME,
    path: `~/cluster/${CLUSTER_NODE_NAME}/${CLUSTER_SOCKET_NAME}`
  }
};

/** Animation time used for posters, reduced motion, and the first paint. */
export const CLUSTER_STILL_TIME = 9;

export function parseClusterLevel(value: string | null | undefined): ClusterLevel | null {
  return CLUSTER_LEVELS.find((level) => level === value) ?? null;
}

/** The level above `level`; the machine room is the top. */
export function parentClusterLevel(level: ClusterLevel): ClusterLevel {
  const index = CLUSTER_LEVELS.indexOf(level);
  return CLUSTER_LEVELS[Math.max(0, index - 1)] ?? 'cluster';
}

/** The level below `level`; the package is the bottom. */
export function childClusterLevel(level: ClusterLevel): ClusterLevel {
  const index = CLUSTER_LEVELS.indexOf(level);
  return CLUSTER_LEVELS[Math.min(CLUSTER_LEVELS.length - 1, index + 1)] ?? 'package';
}

/** Next level for swipes and tmux `n`, wrapping from the package back to the room. */
export function nextClusterLevel(level: ClusterLevel, step: 1 | -1 = 1): ClusterLevel {
  const count = CLUSTER_LEVELS.length;
  const index = (CLUSTER_LEVELS.indexOf(level) + step + count) % count;
  return CLUSTER_LEVELS[index] ?? 'cluster';
}

/* -------------------------------------------------------------------------------------------- */
/* Terminal commands                                                                             */
/* -------------------------------------------------------------------------------------------- */

/** The command the prompt suggests at each level: go one level deeper, or back up. */
export function clusterPlaceholder(level: ClusterLevel): string {
  switch (level) {
    case 'cluster':
      return `cd ${CLUSTER_NODE_NAME}`;
    case 'node':
      return `cd ${CLUSTER_SOCKET_NAME}`;
    case 'package':
      return 'cd ../..';
  }
}

/** Context shown in the scene's Starship-style prompt. */
export const CLUSTER_PROMPT = {
  user: 'lucian',
  branch: 'research',
  python: 'v3.12.7',
  virtualenv: 'llm-bench'
} as const;

export type ClusterCommandResult =
  | { kind: 'cd'; level: ClusterLevel }
  | { kind: 'output'; text: string }
  | { kind: 'clear' }
  | { kind: 'error'; text: string };

export const CLUSTER_COMMAND_HELP = 'try: cd node07 · cd .. · ls · sinfo · squeue · lstopo';

const LEVEL_SEGMENTS: Record<ClusterLevel, readonly string[]> = {
  cluster: ['cluster'],
  node: ['cluster', CLUSTER_NODE_NAME],
  package: ['cluster', CLUSTER_NODE_NAME, CLUSTER_SOCKET_NAME]
};

const LISTINGS: Record<ClusterLevel, string> = {
  cluster: `${CLUSTER_NODE_NAME}/  slurm.conf  jobs.sbatch`,
  node: `${CLUSTER_SOCKET_NAME}/  gpu0-3  dimm0-15  ib0`,
  package: 'core0-15  hbm0-3  ddr0-1'
};

const STATIC_OUTPUT = {
  sinfo: 'cpu up 32 nodes · gpu up 8 nodes · idle/alloc/mix shown on the racks',
  squeue: 'llm-bench R · hbm-stream R · train-vit R · kv-cache PD (Resources)',
  lstopo: `${CLUSTER_SOCKET_NAME}: 16 cores · 4 HBM stacks · 2 DDR5 channels`
} as const;

function segmentsToLevel(segments: readonly string[]): ClusterLevel | null {
  return (
    CLUSTER_LEVELS.find((level) => {
      const expected = LEVEL_SEGMENTS[level];
      return (
        expected.length === segments.length &&
        expected.every((segment, index) => segment === segments[index])
      );
    }) ?? null
  );
}

/**
 * Resolves a `cd` target as a path relative to the current level: `node07`, `..`, `../..`,
 * `~/cluster/node07/socket0`, or `-`. Level names (`node`, `package`) are accepted anywhere as a
 * forgiving shortcut.
 */
export function resolveClusterPath(
  target: string | undefined,
  current: ClusterLevel,
  previous: ClusterLevel | null = null
): ClusterLevel | null {
  if (target === undefined || target === '~' || target === '~/') return 'cluster';
  if (target === '-') return previous;
  const shortcut = parseClusterLevel(target.replace(/\/+$/, ''));
  if (shortcut) return shortcut;

  let segments: string[];
  let rest = target;
  if (rest.startsWith('~/')) {
    segments = [];
    rest = rest.slice(2);
  } else if (rest.startsWith('/')) {
    return null;
  } else {
    segments = [...LEVEL_SEGMENTS[current]];
  }

  for (const part of rest.split('/').filter(Boolean)) {
    if (part === '.') continue;
    if (part === '..') {
      // The machine room is the top of this tiny filesystem: `..` never leaves it.
      if (segments.length > 1) segments.pop();
      continue;
    }
    segments.push(part);
  }
  return segmentsToLevel(segments);
}

/**
 * Interprets one line typed into the scene's terminal. Only a tiny, shell-flavoured vocabulary is
 * understood; everything else returns a friendly error so the prompt never throws.
 */
export function runClusterCommand(
  input: string,
  current: ClusterLevel,
  previous: ClusterLevel | null = null
): ClusterCommandResult | null {
  const [command, ...args] = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!command) return null;

  switch (command) {
    case 'cd': {
      if (args.length > 1) return { kind: 'error', text: 'cd: too many arguments' };
      if (args[0] === '-' && !previous) return { kind: 'error', text: 'cd: OLDPWD not set' };
      const level = resolveClusterPath(args[0], current, previous);
      return level
        ? { kind: 'cd', level }
        : { kind: 'error', text: `cd: no such directory: ${args[0]}` };
    }
    case 'ssh': {
      const host = args[0];
      if (!host) return { kind: 'error', text: 'usage: ssh <host>' };
      if (host === CLUSTER_LEVEL_COPY.cluster.host) return { kind: 'cd', level: 'cluster' };
      if (host === CLUSTER_NODE_NAME) return { kind: 'cd', level: 'node' };
      return { kind: 'error', text: `ssh: Could not resolve hostname ${host}` };
    }
    case 'ls':
      return { kind: 'output', text: LISTINGS[current] };
    case 'pwd':
      return { kind: 'output', text: CLUSTER_LEVEL_COPY[current].path };
    case 'hostname':
      return { kind: 'output', text: CLUSTER_LEVEL_COPY[current].host };
    case 'sinfo':
    case 'squeue':
    case 'lstopo':
      return { kind: 'output', text: STATIC_OUTPUT[command] };
    case 'clear':
      return { kind: 'clear' };
    case 'help':
    case '?':
      return { kind: 'output', text: CLUSTER_COMMAND_HELP };
    default: {
      const level = parseClusterLevel(command);
      if (level && args.length === 0) return { kind: 'cd', level };
      return { kind: 'error', text: `${command}: command not found — ${CLUSTER_COMMAND_HELP}` };
    }
  }
}
