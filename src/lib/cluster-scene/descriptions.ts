/**
 * Accessible descriptions of the cluster scene's levels. They are rendered into the page by
 * `ClusterScene.astro` and read back from the DOM, so this text never ships as JavaScript.
 */
import type { ClusterLevel } from './timeline';

export const CLUSTER_LEVEL_DESCRIPTIONS: Record<ClusterLevel, string> = {
  cluster:
    'Low-poly pixel-art machine room of a High Performance Computing cluster: rows of CPU and GPU racks under an overhead cable tray, where Slurm jobs light up groups of compute nodes as they start and finish, network packets travel between racks along the interconnect, and a wall board tracks how many nodes are allocated.',
  node: 'Low-poly pixel-art view inside one compute node: two CPU sockets with High-Bandwidth Memory stacks on the package, each flanked by DDR5 memory modules, beside four GPUs ringed by their own HBM stacks and joined by a GPU link. Data packets stream quickly over the short, wide HBM paths and slowly from the DDR5 modules while the front fans spin.',
  package:
    'Low-poly pixel-art close-up of one CPU package: a compute die tiled with cores sits on a silicon interposer between four High-Bandwidth Memory stacks of eight DRAM layers each. A wide, fast stream from the HBM stacks and a thin, slow stream from off-package DDR5 modules feed the cores, which light up as they work, and a readout compares the two bandwidths.'
};
