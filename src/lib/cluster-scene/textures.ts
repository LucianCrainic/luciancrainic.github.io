/**
 * Tiny 2D canvas drawings used as nearest-filtered textures in the cluster scene. They are
 * deliberately low resolution so they read as pixel art once upscaled.
 */
import { drawPixelText } from '../pixel-scene/pixel-font';
import { createSeededRandom } from '../pixel-scene/random';
import {
  BANDWIDTH_BARS,
  CLUSTER_JOBS,
  CPU_NODES_PER_RACK,
  CPU_RACKS,
  GPU_NODES_PER_RACK,
  GPU_RACKS,
  CLUSTER_NODE_COUNT,
  countAllocatedNodes
} from './schedule';
import type { ClusterTheme } from './timeline';

type Context = CanvasRenderingContext2D;

/** Job light colours, indexed by `ClusterJob.color`. */
export const JOB_COLORS = ['#a78bfa', '#5eead4', '#fbbf24', '#f472b6', '#60a5fa'] as const;

const jobColor = (job: number): string =>
  JOB_COLORS[CLUSTER_JOBS[job]?.color ?? 0] ?? JOB_COLORS[0];

/** Packet and highlight colours shared by the 3D models. */
export const SIGNAL_COLORS = {
  hbm: '#5eead4',
  ddr: '#fbbf24',
  pcie: '#a78bfa',
  link: '#86efac',
  network: '#e0f2fe',
  gpuHbm: '#7dd3fc'
} as const;

const RACK_PALETTE: Record<
  ClusterTheme,
  { frame: string; bezel: string; seam: string; slot: string; idle: string; off: string }
> = {
  light: {
    frame: '#3b414d',
    bezel: '#c9ced8',
    seam: '#9aa1ae',
    slot: '#596170',
    idle: '#4f9a6c',
    off: '#7b8392'
  },
  dark: {
    frame: '#10131a',
    bezel: '#262b36',
    seam: '#1a1e27',
    slot: '#0c0e13',
    idle: '#2c7a4f',
    off: '#3a404c'
  }
};

export const RACK_TEXTURE = { width: 16, height: 44 } as const;

export type RackKind = 'cpu' | 'gpu' | 'storage';

/** Deterministic flicker for a node's activity light. */
const blinks = (node: number, tick: number): boolean =>
  ((node * 2654435761 + tick * 40503) >>> 0) % 7 < 3;

/**
 * Front of one rack. CPU racks hold eight 1U nodes, GPU racks four 4U nodes, and the storage
 * rack a wall of drive bays. Each node shows its job colour, or a dim idle light.
 */
export function drawRackFront(
  ctx: Context,
  kind: RackKind,
  rack: number,
  allocation: Int8Array,
  tick: number,
  theme: ClusterTheme
): void {
  const { width, height } = RACK_TEXTURE;
  const palette = RACK_PALETTE[theme];
  ctx.fillStyle = palette.frame;
  ctx.fillRect(0, 0, width, height);

  if (kind === 'storage') {
    for (let row = 0; row < 10; row += 1) {
      const y = 2 + row * 4;
      ctx.fillStyle = palette.bezel;
      ctx.fillRect(1, y, width - 2, 3);
      for (let bay = 0; bay < 6; bay += 1) {
        ctx.fillStyle = palette.slot;
        ctx.fillRect(2 + bay * 2, y + 1, 1, 1);
        ctx.fillStyle = blinks(row * 6 + bay, tick) ? '#60a5fa' : palette.off;
        ctx.fillRect(2 + bay * 2, y + 2, 1, 1);
      }
    }
    return;
  }

  const nodes = kind === 'cpu' ? CPU_NODES_PER_RACK : GPU_NODES_PER_RACK;
  const first =
    kind === 'cpu'
      ? rack * CPU_NODES_PER_RACK
      : CPU_RACKS * CPU_NODES_PER_RACK + rack * GPU_NODES_PER_RACK;
  const unit = kind === 'cpu' ? 5 : 10;

  for (let index = 0; index < nodes; index += 1) {
    const node = first + index;
    const job = allocation[node] ?? -1;
    const color = job >= 0 ? jobColor(job) : null;
    const y = 2 + index * unit;
    ctx.fillStyle = palette.bezel;
    ctx.fillRect(1, y, width - 2, unit - 1);
    ctx.fillStyle = palette.seam;
    ctx.fillRect(1, y + unit - 2, width - 2, 1);

    if (kind === 'cpu') {
      // Status light, activity light, then a row of drive slots.
      ctx.fillStyle = color ?? palette.idle;
      ctx.fillRect(2, y + 1, 2, 2);
      ctx.fillStyle = color && blinks(node, tick) ? '#ffffff' : palette.off;
      ctx.fillRect(5, y + 1, 1, 1);
      ctx.fillStyle = palette.slot;
      ctx.fillRect(7, y + 1, 7, 2);
    } else {
      // GPU nodes: two fan grilles and a full-width job bar.
      for (const fan of [3, 9]) {
        ctx.fillStyle = palette.slot;
        ctx.fillRect(fan - 1, y + 1, 4, 5);
        ctx.fillStyle = palette.seam;
        ctx.fillRect(fan, y + 2, 2, 3);
      }
      ctx.fillStyle = color ?? palette.idle;
      ctx.fillRect(2, y + 7, color ? 12 : 3, 1);
      if (color && blinks(node, tick)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(13, y + 1, 1, 1);
      }
    }
  }
}

export const STATUS_BOARD_TEXTURE = { width: 64, height: 24 } as const;

/** Wall board: allocated nodes and a utilisation bar for each rack. */
export function drawStatusBoard(ctx: Context, allocation: Int8Array): void {
  const { width, height } = STATUS_BOARD_TEXTURE;
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, width, 1);
  ctx.fillRect(0, height - 1, width, 1);

  const allocated = countAllocatedNodes(allocation);
  drawPixelText(ctx, 'SLURM', 2, 2, '#7dd3fc');
  drawPixelText(ctx, `${allocated}/${CLUSTER_NODE_COUNT}`, 40, 2, '#e2e8f0');

  const racks = [
    ...Array.from({ length: CPU_RACKS }, (_, rack) => ({
      first: rack * CPU_NODES_PER_RACK,
      count: CPU_NODES_PER_RACK
    })),
    ...Array.from({ length: GPU_RACKS }, (_, rack) => ({
      first: CPU_RACKS * CPU_NODES_PER_RACK + rack * GPU_NODES_PER_RACK,
      count: GPU_NODES_PER_RACK
    }))
  ];
  racks.forEach(({ first, count }, index) => {
    const x = 3 + index * 10;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, 10, 7, 12);
    for (let node = 0; node < count; node += 1) {
      const job = allocation[first + node] ?? -1;
      if (job < 0) continue;
      ctx.fillStyle = jobColor(job);
      const rows = 12 / count;
      ctx.fillRect(x, 22 - Math.ceil((node + 1) * rows), 7, Math.ceil(rows) - (count > 4 ? 0 : 1));
    }
  });
}

export const QUEUE_SCREEN_TEXTURE = { width: 48, height: 30 } as const;

/** Crash-cart monitor: the first jobs in the queue with their state. */
export function drawQueueScreen(ctx: Context, allocation: Int8Array): void {
  const { width, height } = QUEUE_SCREEN_TEXTURE;
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, width, height);
  drawPixelText(ctx, 'JOB', 1, 1, '#7d8590');
  drawPixelText(ctx, 'ST', 39, 1, '#7d8590');
  CLUSTER_JOBS.slice(0, 4).forEach((job, index) => {
    const running = allocation.includes(CLUSTER_JOBS.indexOf(job));
    const y = 7 + index * 6;
    drawPixelText(ctx, job.name.slice(0, 9), 1, y, jobColor(CLUSTER_JOBS.indexOf(job)));
    drawPixelText(ctx, running ? ' R' : 'PD', 39, y, running ? '#3fb950' : '#d29922');
  });
}

/** Raised machine-room floor, one tile per world unit, with perforated cold-aisle tiles. */
export function drawRaisedFloor(ctx: Context, size: number): void {
  const tile = size / 6;
  for (let row = 0; row < 6; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      const x = column * tile;
      const y = row * tile;
      const perforated = (row === 1 && column >= 1 && column <= 4) || (column === 1 && row <= 3);
      ctx.fillStyle = (row + column) % 2 === 0 ? '#d5d9e0' : '#ccd1d9';
      ctx.fillRect(x, y, tile, tile);
      ctx.fillStyle = '#a9b0bc';
      ctx.fillRect(x, y, tile, 1);
      ctx.fillRect(x, y, 1, tile);
      if (perforated) {
        ctx.fillStyle = '#8b93a1';
        for (let dy = 2; dy < tile - 1; dy += 2) {
          for (let dx = 2; dx < tile - 1; dx += 2) ctx.fillRect(x + dx, y + dy, 1, 1);
        }
      }
    }
  }
}

/** Vent grille for the cooling unit. */
export function drawGrille(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = '#b9c0cb';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#7d8592';
  for (let y = 2; y < height - 1; y += 2) ctx.fillRect(1, y, width - 2, 1);
  ctx.fillStyle = '#5eead4';
  ctx.fillRect(width - 4, 1, 2, 1);
}

/** Motherboard: green solder mask, copper traces, and vias from a fixed seed. */
export function drawPcb(ctx: Context, width: number, height: number, seed: number): void {
  const random = createSeededRandom(seed);
  ctx.fillStyle = '#1f5240';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#2a6650';
  for (let index = 0; index < 34; index += 1) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    const length = 6 + Math.floor(random() * 20);
    if (random() > 0.5) ctx.fillRect(x, y, length, 1);
    else ctx.fillRect(x, y, 1, length);
  }
  ctx.fillStyle = '#c9a54a';
  for (let index = 0; index < 40; index += 1) {
    ctx.fillRect(Math.floor(random() * width), Math.floor(random() * height), 1, 1);
  }
}

/** Side of a DDR5 module: eight DRAM chips above a gold edge connector. */
export function drawDimm(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = '#1d4a3a';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#16181d';
  for (let chip = 0; chip < 8; chip += 1) ctx.fillRect(1 + chip * 4, 1, 3, height - 4);
  ctx.fillStyle = '#d4b04c';
  ctx.fillRect(0, height - 2, width, 2);
}

/** Compute die: a grid of core tiles joined by a mesh interconnect. */
export function drawDie(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = '#4a5368';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#5d6780';
  const cell = width / 4;
  for (let index = 0; index <= 4; index += 1) {
    ctx.fillRect(Math.min(width - 1, Math.round(index * cell)), 0, 1, height);
    ctx.fillRect(0, Math.min(height - 1, Math.round(index * cell)), width, 1);
  }
}

/** Silicon interposer: micro-bump field and the wide memory buses toward each HBM stack. */
export function drawInterposer(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = '#a5adb9';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#939ba8';
  for (let y = 1; y < height; y += 3) {
    for (let x = (y % 2) + 1; x < width; x += 3) ctx.fillRect(x, y, 1, 1);
  }
  // Bus ribbons between the die (centre) and the four stacks (left and right).
  ctx.fillStyle = '#c4a653';
  for (const band of [0.2, 0.65]) {
    const y = Math.round(height * band);
    for (let line = 0; line < 8; line += 2) {
      ctx.fillRect(Math.round(width * 0.27), y + line, Math.round(width * 0.06), 1);
      ctx.fillRect(Math.round(width * 0.67), y + line, Math.round(width * 0.06), 1);
    }
  }
}

/** Organic package substrate with fine routing. */
export function drawSubstrate(ctx: Context, width: number, height: number): void {
  const random = createSeededRandom(31);
  ctx.fillStyle = '#25443b';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#2d5247';
  for (let index = 0; index < 60; index += 1) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    ctx.fillRect(x, y, random() > 0.5 ? 1 + Math.floor(random() * 10) : 1, 1);
  }
  ctx.fillStyle = '#b08f45';
  for (let x = 1; x < width; x += 3) {
    ctx.fillRect(x, 1, 1, 1);
    ctx.fillRect(x, height - 2, 1, 1);
  }
}

/** Label on top of an HBM stack. */
export function drawHbmLabel(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = '#4b5262';
  ctx.fillRect(0, 0, width, height);
  drawPixelText(ctx, 'HBM', Math.floor((width - 11) / 2), Math.floor((height - 5) / 2), '#cbd5e1');
}

export const READOUT_TEXTURE = { width: 44, height: 16 } as const;

/** Qualitative bandwidth comparison: a wide HBM bar beside a narrow DDR bar. */
export function drawBandwidthReadout(ctx: Context): void {
  const { width, height } = READOUT_TEXTURE;
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, width, height);
  const bar = width - 18;
  drawPixelText(ctx, 'HBM', 2, 2, '#e2e8f0');
  ctx.fillStyle = '#5eead4';
  ctx.fillRect(16, 2, Math.round(bar * BANDWIDTH_BARS.hbm), 5);
  drawPixelText(ctx, 'DDR', 2, 9, '#e2e8f0');
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(16, 9, Math.max(1, Math.round(bar * BANDWIDTH_BARS.ddr)), 5);
}
