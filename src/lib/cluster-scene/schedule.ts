/**
 * Pure, deterministic motion for the cluster scene: the Slurm schedule that lights the racks and
 * the paths packets travel. Only the lazily loaded renderer imports this module, so none of it
 * reaches the page's initial JavaScript.
 */

/* -------------------------------------------------------------------------------------------- */
/* Slurm schedule for the machine room                                                           */
/* -------------------------------------------------------------------------------------------- */

/** Four CPU racks of eight nodes, then two GPU racks of four nodes. */
export const CPU_RACKS = 4;
export const CPU_NODES_PER_RACK = 8;
export const GPU_RACKS = 2;
export const GPU_NODES_PER_RACK = 4;
export const CLUSTER_NODE_COUNT = CPU_RACKS * CPU_NODES_PER_RACK + GPU_RACKS * GPU_NODES_PER_RACK;

/** Length of one schedule loop in seconds. */
export const SCHEDULE_LOOP = 30;

export interface ClusterJob {
  name: string;
  /** Palette slot used for the job's node lights. */
  color: number;
  start: number;
  duration: number;
  /** Global node indices: CPU nodes first, rack by rack, then GPU nodes. */
  nodes: readonly number[];
}

const cpuNodes = (rack: number, from: number, count: number): number[] =>
  Array.from({ length: count }, (_, index) => rack * CPU_NODES_PER_RACK + from + index);
const gpuNodes = (rack: number, from: number, count: number): number[] =>
  Array.from(
    { length: count },
    (_, index) => CPU_RACKS * CPU_NODES_PER_RACK + rack * GPU_NODES_PER_RACK + from + index
  );

export const CLUSTER_JOBS: readonly ClusterJob[] = [
  { name: 'llm-bench', color: 0, start: 0, duration: 19, nodes: cpuNodes(1, 0, 8) },
  { name: 'train-vit', color: 1, start: 1.5, duration: 22, nodes: gpuNodes(0, 0, 4) },
  { name: 'hbm-stream', color: 2, start: 3, duration: 11, nodes: cpuNodes(2, 0, 4) },
  { name: 'mpi-solver', color: 3, start: 7.5, duration: 16, nodes: cpuNodes(0, 2, 6) },
  { name: 'decode-sweep', color: 4, start: 11, duration: 15, nodes: gpuNodes(1, 0, 3) },
  { name: 'kv-cache', color: 2, start: 15.5, duration: 12, nodes: cpuNodes(3, 0, 6) },
  { name: 'stream-triad', color: 4, start: 19.5, duration: 8, nodes: cpuNodes(2, 4, 4) },
  { name: 'prefill-scan', color: 3, start: 22.5, duration: 6.5, nodes: cpuNodes(1, 2, 5) }
];

/** True while `job` holds its nodes at `time`; schedules wrap around the loop. */
export function isJobRunning(job: ClusterJob, time: number): boolean {
  const offset = (((time - job.start) % SCHEDULE_LOOP) + SCHEDULE_LOOP) % SCHEDULE_LOOP;
  return offset < job.duration;
}

/**
 * Job index holding each node at `time`, or -1 when idle. A node held by two overlapping jobs
 * belongs to the later one, as if the earlier job had just finished on it.
 */
export function getNodeAllocation(time: number): Int8Array {
  const allocation = new Int8Array(CLUSTER_NODE_COUNT).fill(-1);
  CLUSTER_JOBS.forEach((job, index) => {
    if (!isJobRunning(job, time)) return;
    for (const node of job.nodes) allocation[node] = index;
  });
  return allocation;
}

export function countAllocatedNodes(allocation: Int8Array): number {
  return allocation.reduce((count, job) => count + (job >= 0 ? 1 : 0), 0);
}

/* -------------------------------------------------------------------------------------------- */
/* Paths for packets                                                                             */
/* -------------------------------------------------------------------------------------------- */

export type Point3 = readonly [number, number, number];

/** Point at fraction `u` (wrapped into 0..1) along a polyline, by arc length. */
export function pointOnPath(points: readonly Point3[], u: number): Point3 {
  const first = points[0];
  if (!first) return [0, 0, 0];
  if (points.length === 1) return first;
  const lengths = points.slice(1).map((point, index) => {
    const previous = points[index]!;
    return Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total === 0) return first;
  let distance = (((u % 1) + 1) % 1) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index]!;
    if (distance <= length || index === lengths.length - 1) {
      const from = points[index]!;
      const to = points[index + 1]!;
      const t = length === 0 ? 0 : Math.min(1, distance / length);
      return [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t
      ];
    }
    distance -= length;
  }
  return points[points.length - 1]!;
}

/** Relative bandwidths drawn on the package readout; qualitative, not measured values. */
export const BANDWIDTH_BARS = { hbm: 1, ddr: 0.22 } as const;
