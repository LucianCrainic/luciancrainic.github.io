/**
 * Low-poly builders for the Research home's cluster scene.
 *
 * Three levels share one floor plate: the machine room, the inside of one compute node, and one
 * CPU package. Models are boxes and low-segment primitives with flat-shaded Lambert materials;
 * world units are arbitrary per level, and every floor spans x and z from -3 to 3.
 */
import {
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Vector3,
  type Material,
  type Object3D
} from 'three';
import type { PixelCanvas, SceneKit, Vec3 } from '../pixel-scene/kit';
import { createSeededRandom } from '../pixel-scene/random';
import { CPU_RACKS, GPU_RACKS, getNodeAllocation, pointOnPath, type Point3 } from './schedule';
import type { ClusterLevel, ClusterTheme } from './timeline';
import {
  QUEUE_SCREEN_TEXTURE,
  RACK_TEXTURE,
  READOUT_TEXTURE,
  SIGNAL_COLORS,
  STATUS_BOARD_TEXTURE,
  drawBandwidthReadout,
  drawDie,
  drawDimm,
  drawGrille,
  drawHbmLabel,
  drawInterposer,
  drawPcb,
  drawQueueScreen,
  drawRackFront,
  drawRaisedFloor,
  drawStatusBoard,
  drawSubstrate,
  type RackKind
} from './textures';

export interface Practical {
  position: Vec3;
  color: Record<ClusterTheme, string>;
  intensity: Record<ClusterTheme, number>;
  distance: number;
}

export interface CameraPreset {
  target: Vec3;
  /** Direction from the target toward the camera; normalised by the renderer. */
  direction: Vec3;
  /** Half of the orthographic view height in world units. */
  halfHeight: number;
}

export interface LevelScene {
  id: ClusterLevel;
  root: Group;
  /** Floor and walls: swapped at the peak of a transition rather than animated. */
  floor: Group;
  /** Animated in build order during transitions. */
  props: Object3D[];
  practicals: Practical[];
  camera: CameraPreset;
  applyTheme(theme: ClusterTheme): void;
  update(time: number): void;
}

const group = (parent: Object3D, x = 0, y = 0, z = 0): Group => {
  const node = new Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
};

const themed = (kit: SceneKit, colors: Record<ClusterTheme, string>) => {
  const material = kit.unique(colors.light);
  return { material, apply: (theme: ClusterTheme) => material.color.set(colors[theme]) };
};

/** Lambert material with a nearest-filtered canvas texture. */
const textured = (kit: SceneKit, canvas: PixelCanvas): MeshLambertMaterial =>
  kit.own(new MeshLambertMaterial({ map: canvas.texture, flatShading: true }));

/** Unlit material for screens and LED panels, so they glow at night. */
const screenMaterial = (kit: SceneKit, canvas: PixelCanvas): MeshBasicMaterial =>
  kit.own(new MeshBasicMaterial({ map: canvas.texture, toneMapped: false }));

const plane = (kit: SceneKit, width: number, height: number) =>
  kit.geometry(`plane:${width}:${height}`, () => new PlaneGeometry(width, height));

/** Floor slab whose top sits at y = 0, textured on every face. */
function floorSlab(kit: SceneKit, parent: Object3D, material: Material): void {
  kit.block(parent, material, [6, 0.1, 6], [0, -0.1, 0], { cast: false });
}

/* -------------------------------------------------------------------------------------------- */
/* Packets                                                                                       */
/* -------------------------------------------------------------------------------------------- */

export interface PacketLane {
  points: readonly Point3[];
  /** Packets travelling the lane at once, evenly spaced. */
  count: number;
  /** Laps per second. */
  speed: number;
  color: string;
  size: number;
  /** Offset into the lap, so neighbouring lanes do not move in lockstep. */
  phase?: number;
}

/**
 * Small glowing cubes that travel along polylines. One instanced mesh per colour keeps a level
 * to a handful of draw calls however many packets it shows.
 */
function createPacketField(kit: SceneKit, parent: Object3D, lanes: readonly PacketLane[]) {
  const root = group(parent);
  const byColor = new Map<string, PacketLane[]>();
  for (const lane of lanes) byColor.set(lane.color, [...(byColor.get(lane.color) ?? []), lane]);

  const cube = kit.boxGeometry(1, 1, 1);
  const fields = [...byColor].map(([color, colorLanes]) => {
    const total = colorLanes.reduce((sum, lane) => sum + lane.count, 0);
    const mesh = kit.own(new InstancedMesh(cube, kit.glow(color), total));
    mesh.frustumCulled = false;
    root.add(mesh);
    return { mesh, lanes: colorLanes };
  });

  const matrix = new Matrix4();
  return {
    root,
    update(time: number) {
      for (const { mesh, lanes: colorLanes } of fields) {
        let index = 0;
        for (const lane of colorLanes) {
          for (let packet = 0; packet < lane.count; packet += 1) {
            const u = time * lane.speed + (lane.phase ?? 0) + packet / lane.count;
            const [x, y, z] = pointOnPath(lane.points, u);
            matrix.makeScale(lane.size, lane.size, lane.size).setPosition(x, y, z);
            mesh.setMatrixAt(index, matrix);
            index += 1;
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Level 1: the machine room                                                                     */
/* -------------------------------------------------------------------------------------------- */

const RACK_SIZE: Vec3 = [0.62, 2.1, 0.9];
const TRAY_HEIGHT = 2.36;

interface RackFace {
  kind: RackKind;
  rack: number;
  canvas: PixelCanvas;
}

function createRack(kit: SceneKit, parent: Object3D, face: RackFace, at: Vec3, turn = 0) {
  const root = group(parent, ...at);
  root.rotation.y = turn;
  const [width, height, depth] = RACK_SIZE;
  kit.block(root, kit.mat('#1d2129'), RACK_SIZE, [0, 0, 0]);
  kit.block(root, kit.mat('#2b303a'), [width + 0.02, 0.06, depth + 0.02], [0, height, 0]);
  const front = kit.mesh(
    root,
    plane(kit, width - 0.06, height - 0.08),
    screenMaterial(kit, face.canvas),
    [0, height / 2, depth / 2 + 0.003],
    { cast: false, receive: false }
  );
  front.name = `${face.kind}-rack-${face.rack}`;
  // Network drop from the rack top up to the cable tray.
  kit.block(root, kit.mat('#2c3e66'), [0.05, TRAY_HEIGHT - height, 0.05], [0.12, height, -0.2]);
  kit.block(root, kit.mat('#b45309'), [0.05, TRAY_HEIGHT - height, 0.05], [-0.12, height, -0.2]);
  return root;
}

/** Lucian's colours, shared with the workspace scene's home outfit. */
const OPERATOR_STYLE = {
  skin: '#f0c7a8',
  hair: '#4a2f22',
  eyes: '#2b2622',
  top: '#4d55a8',
  bottom: '#34383f',
  shoes: '#e9e7e2'
} as const;

/** A small blocky figure, origin at the feet and facing +z, whose arms type on a keyboard. */
function createOperator(kit: SceneKit, parent: Object3D, at: Vec3) {
  const style = OPERATOR_STYLE;
  const root = group(parent, ...at);
  for (const side of [-1, 1]) {
    kit.block(root, kit.mat(style.shoes), [0.13, 0.06, 0.22], [side * 0.09, 0, 0.03]);
    kit.block(root, kit.mat(style.bottom), [0.13, 0.86, 0.15], [side * 0.09, 0.06, 0]);
  }
  kit.block(root, kit.mat(style.top), [0.42, 0.6, 0.24], [0, 0.9, 0]);
  kit.block(root, kit.mat(style.skin), [0.12, 0.06, 0.12], [0, 1.5, 0]);
  kit.block(root, kit.mat(style.skin), [0.3, 0.32, 0.3], [0, 1.55, 0]);
  kit.block(root, kit.mat(style.hair), [0.32, 0.1, 0.32], [0, 1.84, 0]);
  kit.block(root, kit.mat(style.hair), [0.32, 0.22, 0.08], [0, 1.64, -0.13]);
  for (const side of [-1, 1]) {
    kit.block(root, kit.mat(style.eyes), [0.05, 0.05, 0.02], [side * 0.07, 1.71, 0.15]);
  }
  const arms = [-1, 1].map((side) => {
    const shoulder = group(root, side * 0.27, 1.44, 0);
    kit.block(shoulder, kit.mat(style.top), [0.11, 0.42, 0.12], [0, -0.42, 0]);
    kit.block(shoulder, kit.mat(style.skin), [0.09, 0.09, 0.09], [0, -0.51, 0]);
    return shoulder;
  });
  return {
    root,
    type(time: number) {
      arms.forEach((shoulder, index) => {
        shoulder.rotation.x = -1.05 + Math.sin(time * 11 + index * 2.1) * 0.07;
      });
    }
  };
}

function buildMachineRoom(kit: SceneKit): LevelScene {
  const root = new Group();
  const floor = group(root);
  const props: Object3D[] = [];

  const floorTexture = kit.pixelCanvas(48, 48, (ctx) => drawRaisedFloor(ctx, 48));
  floorSlab(kit, floor, textured(kit, floorTexture));
  const wall = themed(kit, { light: '#d9dde5', dark: '#262a35' });
  kit.block(floor, wall.material, [0.12, 2.9, 6], [-2.94, 0, 0], { cast: false });
  kit.block(floor, wall.material, [6, 2.9, 0.12], [0, 0, -2.94], { cast: false });
  const skirting = kit.mat('#8a919e');
  kit.block(floor, skirting, [0.14, 0.12, 6], [-2.93, 0, 0], { cast: false });
  kit.block(floor, skirting, [6, 0.12, 0.14], [0, 0, -2.93], { cast: false });

  // Cooling unit in the back-left corner.
  const cooling = group(root, -2.42, 0, -2.5);
  kit.block(cooling, kit.mat('#cfd5de'), [0.82, 2.3, 0.68], [0, 0, 0]);
  const grille = kit.pixelCanvas(16, 24, (ctx) => drawGrille(ctx, 16, 24));
  kit.mesh(cooling, plane(kit, 0.6, 1.6), textured(kit, grille), [0, 1.2, 0.342], {
    cast: false
  });
  kit.mesh(cooling, plane(kit, 0.5, 1.6), textured(kit, grille), [0.412, 1.2, 0], {
    cast: false,
    rotation: [0, Math.PI / 2, 0]
  });
  props.push(cooling);

  // Racks: four CPU racks and a storage rack on the back row, two GPU racks along the left.
  const faces: RackFace[] = [];
  const addRack = (kind: RackKind, rack: number, at: Vec3, turn = 0) => {
    const canvas = kit.pixelCanvas(RACK_TEXTURE.width, RACK_TEXTURE.height);
    const face = { kind, rack, canvas };
    faces.push(face);
    props.push(createRack(kit, root, face, at, turn));
  };
  for (let rack = 0; rack < CPU_RACKS; rack += 1)
    addRack('cpu', rack, [-1.6 + rack * 0.7, 0, -2.3]);
  addRack('storage', 0, [1.2, 0, -2.3]);
  for (let rack = 0; rack < GPU_RACKS; rack += 1) {
    addRack('gpu', rack, [-2.38, 0, -1.0 + rack * 0.7], Math.PI / 2);
  }

  // Overhead cable tray with a bundle of network cables.
  const tray = group(root, 0, TRAY_HEIGHT, 0);
  const steel = kit.mat('#d1a93c');
  kit.centered(tray, steel, [4.1, 0.04, 0.34], [-0.42, 0, -2.3]);
  kit.centered(tray, steel, [4.1, 0.1, 0.02], [-0.42, 0.04, -2.13]);
  kit.centered(tray, steel, [4.1, 0.1, 0.02], [-0.42, 0.04, -2.47]);
  kit.centered(tray, steel, [0.34, 0.04, 2.3], [-2.38, 0, -1.0]);
  kit.centered(tray, steel, [0.02, 0.1, 2.3], [-2.21, 0.04, -1.0]);
  kit.centered(tray, kit.mat('#2c3e66'), [4.0, 0.04, 0.08], [-0.42, 0.04, -2.36]);
  kit.centered(tray, kit.mat('#b45309'), [4.0, 0.04, 0.06], [-0.42, 0.04, -2.24]);
  props.push(tray);

  // Status board on the back wall.
  const board = kit.pixelCanvas(STATUS_BOARD_TEXTURE.width, STATUS_BOARD_TEXTURE.height);
  const boardGroup = group(root, 0.55, 0, -2.87);
  kit.block(boardGroup, kit.mat('#1f2430'), [1.7, 0.66, 0.04], [0, 2.42, 0]);
  kit.mesh(boardGroup, plane(kit, 1.6, 0.6), screenMaterial(kit, board), [0, 2.75, 0.022], {
    cast: false,
    receive: false
  });
  props.push(boardGroup);

  // Crash cart at the front right, its monitor turned toward the viewer.
  const cart = group(root, 1.55, 0, 1.0);
  cart.rotation.y = 0.6;
  const cartMetal = kit.mat('#4b5260');
  for (const [x, z] of [
    [-0.36, -0.2],
    [0.36, -0.2],
    [-0.36, 0.2],
    [0.36, 0.2]
  ] as const) {
    kit.block(cart, cartMetal, [0.05, 0.92, 0.05], [x, 0, z]);
  }
  kit.block(cart, kit.mat('#e5e7eb'), [0.86, 0.05, 0.5], [0, 0.92, 0]);
  kit.block(cart, cartMetal, [0.8, 0.04, 0.44], [0, 0.3, 0]);
  kit.block(cart, kit.mat('#262a33'), [0.5, 0.02, 0.16], [0, 0.97, 0.12]);
  kit.block(cart, cartMetal, [0.06, 0.2, 0.06], [0, 0.97, -0.12]);
  kit.block(cart, kit.mat('#16181d'), [0.66, 0.44, 0.04], [0, 1.15, -0.12]);
  const queue = kit.pixelCanvas(QUEUE_SCREEN_TEXTURE.width, QUEUE_SCREEN_TEXTURE.height);
  kit.mesh(cart, plane(kit, 0.6, 0.38), screenMaterial(kit, queue), [0, 1.37, -0.098], {
    cast: false,
    receive: false
  });
  // Lucian stands beside the cart, typing at the login node.
  const lucian = createOperator(kit, cart, [0.66, 0, 0.16]);
  lucian.root.rotation.y = -Math.PI / 2;
  props.push(cart);

  // Interconnect traffic along the tray, in both directions.
  const trayPath: Point3[] = [
    [1.5, TRAY_HEIGHT + 0.08, -2.3],
    [-2.38, TRAY_HEIGHT + 0.08, -2.3],
    [-2.38, TRAY_HEIGHT + 0.08, 0.1]
  ];
  const packets = createPacketField(kit, root, [
    { points: trayPath, count: 6, speed: 0.11, color: SIGNAL_COLORS.network, size: 0.07 },
    {
      points: [...trayPath].reverse().map(([x, y, z]) => [x + 0.08, y, z + 0.08] as const),
      count: 5,
      speed: 0.09,
      color: SIGNAL_COLORS.pcie,
      size: 0.07,
      phase: 0.3
    }
  ]);
  props.push(packets.root);

  let theme: ClusterTheme = 'light';
  let faceKey = '';
  const redraw = (time: number) => {
    const allocation = getNodeAllocation(time);
    const tick = Math.floor(time * 5);
    const key = `${theme}:${tick}:${allocation.join(',')}`;
    if (key === faceKey) return;
    faceKey = key;
    for (const face of faces) {
      drawRackFront(face.canvas.context, face.kind, face.rack, allocation, tick, theme);
      face.canvas.texture.needsUpdate = true;
    }
    drawStatusBoard(board.context, allocation);
    board.texture.needsUpdate = true;
    drawQueueScreen(queue.context, allocation);
    queue.texture.needsUpdate = true;
  };

  return {
    id: 'cluster',
    root,
    floor,
    props,
    camera: { target: [-0.3, 0.95, -0.55], direction: [1, 0.92, 1.22], halfHeight: 3.5 },
    practicals: [
      {
        position: [-0.6, 1.6, -1.1],
        color: { light: '#ffffff', dark: '#7aa2ff' },
        intensity: { light: 0, dark: 7 },
        distance: 5
      },
      {
        position: [1.6, 1.5, 1.4],
        color: { light: '#ffffff', dark: '#9fb8ff' },
        intensity: { light: 0, dark: 2.4 },
        distance: 2.6
      }
    ],
    applyTheme(nextTheme) {
      theme = nextTheme;
      wall.apply(nextTheme);
      faceKey = '';
    },
    update(time) {
      redraw(time);
      packets.update(time);
      lucian.type(time);
    }
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Level 2: inside one compute node                                                              */
/* -------------------------------------------------------------------------------------------- */

const BOARD_Y = 0.005;

/** CPU package with four HBM stacks beside the die, sitting in its socket. */
function createCpuPackage(kit: SceneKit, parent: Object3D, at: Vec3, die: MeshLambertMaterial) {
  const root = group(parent, ...at);
  kit.block(root, kit.mat('#2b2f37'), [1.12, 0.05, 1.12], [0, BOARD_Y, 0]);
  kit.block(root, kit.mat('#2f5d4f'), [0.94, 0.05, 0.94], [0, 0.05, 0]);
  kit.block(root, die, [0.44, 0.05, 0.44], [0, 0.1, 0]);
  for (const [x, z] of HBM_SPOTS_CPU)
    kit.block(root, kit.mat('#3a3f4a'), [0.16, 0.11, 0.22], [x, 0.1, z]);
  return root;
}

const HBM_SPOTS_CPU = [
  [-0.33, -0.2],
  [-0.33, 0.2],
  [0.33, -0.2],
  [0.33, 0.2]
] as const;

const HBM_SPOTS_GPU = [-0.22, 0, 0.22].flatMap((z) => [
  [-0.33, z],
  [0.33, z]
]) as readonly (readonly [number, number])[];

function createDimmBank(kit: SceneKit, parent: Object3D, at: Vec3, side: MeshLambertMaterial) {
  const root = group(parent, ...at);
  for (let index = 0; index < 4; index += 1) {
    const x = -0.135 + index * 0.09;
    kit.block(root, kit.mat('#15171c'), [0.06, 0.05, 1.42], [x, BOARD_Y, 0]);
    kit.block(root, side, [0.03, 0.34, 1.3], [x, 0.05, 0]);
    kit.block(root, kit.mat('#e5e7eb'), [0.06, 0.08, 0.04], [x, 0.05, 0.69]);
    kit.block(root, kit.mat('#e5e7eb'), [0.06, 0.08, 0.04], [x, 0.05, -0.69]);
  }
  return root;
}

function createGpuModule(kit: SceneKit, parent: Object3D, at: Vec3) {
  const root = group(parent, ...at);
  kit.block(root, kit.mat('#23272e'), [1.08, 0.05, 1.36], [0, BOARD_Y, 0]);
  kit.block(root, kit.mat('#4a4f5c'), [0.46, 0.07, 0.56], [0, 0.055, 0]);
  kit.block(root, kit.mat('#6b7280'), [0.3, 0.01, 0.36], [0, 0.125, 0]);
  for (const [x, z] of HBM_SPOTS_GPU)
    kit.block(root, kit.mat('#3a3f4a'), [0.14, 0.1, 0.17], [x, 0.055, z]);
  // Power stages along the module's edges.
  for (let index = 0; index < 6; index += 1) {
    kit.block(root, kit.mat('#8a919c'), [0.1, 0.06, 0.08], [-0.4 + index * 0.16, 0.055, 0.58]);
  }
  return root;
}

interface Fan {
  rotor: Group;
  speed: number;
}

function createFan(kit: SceneKit, parent: Object3D, x: number, speed: number): Fan {
  const root = group(parent, x, 0, 2.6);
  kit.block(root, kit.mat('#2b2f36'), [0.98, 0.72, 0.24], [0, BOARD_Y, 0]);
  kit.block(root, kit.mat('#16181d'), [0.8, 0.6, 0.02], [0, 0.07, 0.12]);
  const rotor = group(root, 0, 0.37, 0.14);
  const hub = kit.geometry('fan-hub', () => new CylinderGeometry(0.09, 0.09, 0.05, 8));
  kit.mesh(rotor, hub, kit.mat('#4b5260'), [0, 0, 0], { rotation: [Math.PI / 2, 0, 0] });
  for (let blade = 0; blade < 5; blade += 1) {
    const arm = group(rotor);
    arm.rotation.z = (blade / 5) * Math.PI * 2;
    kit.centered(arm, kit.mat('#5b6270'), [0.09, 0.22, 0.015], [0, 0.17, 0], {
      rotation: [0, 0.5, 0]
    });
  }
  return { rotor, speed };
}

function buildNode(kit: SceneKit): LevelScene {
  const root = new Group();
  const floor = group(root);
  const props: Object3D[] = [];

  const pcb = kit.pixelCanvas(64, 64, (ctx) => drawPcb(ctx, 64, 64, 7));
  floorSlab(kit, floor, textured(kit, pcb));
  const chassis = themed(kit, { light: '#a3aab6', dark: '#4a505c' });
  kit.block(floor, chassis.material, [6, 0.4, 0.06], [0, 0, -2.97], { cast: false });
  kit.block(floor, chassis.material, [0.06, 0.4, 6], [-2.97, 0, 0], { cast: false });
  kit.block(floor, chassis.material, [0.06, 0.4, 6], [2.97, 0, 0], { cast: false });

  // Front fans spin at slightly different speeds.
  const fans = [-2.4, -1.2, 0, 1.2, 2.4].map((x, index) =>
    createFan(kit, root, x, 9 + index * 0.7)
  );
  props.push(...fans.map((fan) => fan.rotor.parent!));

  // Two CPU sockets, each between two banks of DDR5 modules.
  const dieCanvas = kit.pixelCanvas(16, 16, (ctx) => drawDie(ctx, 16, 16));
  const die = textured(kit, dieCanvas);
  const dimmCanvas = kit.pixelCanvas(34, 10, (ctx) => drawDimm(ctx, 34, 10));
  const dimmSide = textured(kit, dimmCanvas);
  const cpuX = [-1.25, 1.25] as const;
  const socketZ = 0.85;
  const bankX = [-2.1, -0.45, 0.45, 2.1] as const;
  for (const x of bankX) props.push(createDimmBank(kit, root, [x, 0, socketZ], dimmSide));
  for (const x of cpuX) props.push(createCpuPackage(kit, root, [x, 0, socketZ], die));

  // Four GPUs on the back half, joined by a link bridge behind them.
  const gpuX = [-1.9, -0.63, 0.63, 1.9] as const;
  const gpuZ = -1.45;
  for (const x of gpuX) props.push(createGpuModule(kit, root, [x, 0, gpuZ]));
  const bridge = group(root, 0, 0, -2.45);
  kit.block(bridge, kit.mat('#c9a54a'), [4.4, 0.05, 0.12], [0, BOARD_Y, 0]);
  for (const x of gpuX)
    kit.block(bridge, kit.mat('#a88a3d'), [0.12, 0.04, 0.32], [x, BOARD_Y, 0.2]);
  props.push(bridge);

  // InfiniBand adapter in a riser between the sockets and the GPUs.
  const nic = group(root, 0, 0, -0.3);
  kit.block(nic, kit.mat('#15171c'), [1.0, 0.06, 0.07], [0, BOARD_Y, 0]);
  kit.block(nic, kit.mat('#1f5240'), [0.9, 0.34, 0.03], [0, 0.06, 0]);
  kit.block(nic, kit.mat('#9aa1ad'), [0.36, 0.24, 0.08], [0.1, 0.1, 0.05]);
  kit.block(nic, kit.mat('#c0c6cf'), [0.06, 0.42, 0.06], [0.48, BOARD_Y, 0]);
  props.push(nic);

  // Data movement. HBM paths are short and busy; DDR paths are long and slow.
  const lanes: PacketLane[] = [];
  const lift = 0.2;
  cpuX.forEach((x, cpu) => {
    HBM_SPOTS_CPU.forEach(([dx, dz], index) => {
      lanes.push({
        points: [
          [x + dx, lift, socketZ + dz],
          [x, lift, socketZ]
        ],
        count: 2,
        speed: 1.5,
        color: SIGNAL_COLORS.hbm,
        size: 0.05,
        phase: index * 0.13
      });
    });
    for (const bank of [bankX[cpu * 2]!, bankX[cpu * 2 + 1]!]) {
      lanes.push({
        points: [
          [bank, 0.42, socketZ],
          [bank, 0.08, socketZ],
          [x + Math.sign(bank - x) * 0.5, 0.08, socketZ],
          [x, lift, socketZ]
        ],
        count: 2,
        speed: 0.2,
        color: SIGNAL_COLORS.ddr,
        size: 0.06,
        phase: cpu * 0.4
      });
    }
    for (const gpu of [gpuX[cpu * 2]!, gpuX[cpu * 2 + 1]!]) {
      lanes.push({
        points: [
          [x, 0.08, socketZ - 0.5],
          [x, 0.08, -0.62],
          [gpu, 0.08, -0.62],
          [gpu, 0.08, gpuZ + 0.7]
        ],
        count: 2,
        speed: 0.32,
        color: SIGNAL_COLORS.pcie,
        size: 0.055,
        phase: gpu * 0.2
      });
    }
    lanes.push({
      points: [
        [Math.sign(x) * 0.3, 0.08, -0.3],
        [Math.sign(x) * 0.3, 0.08, 0.2],
        [x, 0.08, 0.2],
        [x, 0.08, socketZ - 0.5]
      ],
      count: 1,
      speed: 0.4,
      color: SIGNAL_COLORS.network,
      size: 0.05,
      phase: cpu * 0.5
    });
  });
  gpuX.forEach((x, gpu) => {
    HBM_SPOTS_GPU.forEach(([dx, dz], index) => {
      lanes.push({
        points: [
          [x + dx, 0.18, gpuZ + dz],
          [x, 0.18, gpuZ]
        ],
        count: 1,
        speed: 1.7,
        color: SIGNAL_COLORS.gpuHbm,
        size: 0.045,
        phase: gpu * 0.17 + index * 0.21
      });
    });
  });
  lanes.push(
    {
      points: [
        [-2.2, 0.1, -2.45],
        [2.2, 0.1, -2.45]
      ],
      count: 4,
      speed: 0.3,
      color: SIGNAL_COLORS.link,
      size: 0.05
    },
    {
      points: [
        [2.2, 0.1, -2.38],
        [-2.2, 0.1, -2.38]
      ],
      count: 4,
      speed: 0.3,
      color: SIGNAL_COLORS.link,
      size: 0.05,
      phase: 0.12
    }
  );
  const packets = createPacketField(kit, root, lanes);
  props.push(packets.root);

  return {
    id: 'node',
    root,
    floor,
    props,
    camera: { target: [0, 0.15, -0.1], direction: [1, 1.5, 1.25], halfHeight: 3.3 },
    practicals: [
      {
        position: [0, 1.3, socketZ],
        color: { light: '#ffffff', dark: SIGNAL_COLORS.hbm },
        intensity: { light: 0, dark: 7 },
        distance: 4.5
      },
      {
        position: [0, 1.3, gpuZ],
        color: { light: '#ffffff', dark: SIGNAL_COLORS.gpuHbm },
        intensity: { light: 0, dark: 7 },
        distance: 4.5
      }
    ],
    applyTheme(theme) {
      chassis.apply(theme);
    },
    update(time) {
      for (const fan of fans) fan.rotor.rotation.z = -time * fan.speed;
      packets.update(time);
    }
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Level 3: one CPU package                                                                      */
/* -------------------------------------------------------------------------------------------- */

const INTERPOSER_Z = -0.25;
const INTERPOSER_TOP = 0.08;
const DIE_HALF = 0.95;
const STACK_SPOTS = [
  [-1.55, -0.95],
  [-1.55, 0.45],
  [1.55, -0.95],
  [1.55, 0.45]
] as const;
const STACK_LAYERS = 8;
const CORE_GRID = 4;

function buildPackage(kit: SceneKit): LevelScene {
  const root = new Group();
  const floor = group(root);
  const props: Object3D[] = [];

  const substrate = kit.pixelCanvas(64, 64, (ctx) => drawSubstrate(ctx, 64, 64));
  floorSlab(kit, floor, textured(kit, substrate));

  const interposerCanvas = kit.pixelCanvas(64, 46, (ctx) => drawInterposer(ctx, 64, 46));
  const interposer = group(root, 0, 0, INTERPOSER_Z);
  kit.block(interposer, textured(kit, interposerCanvas), [4.3, INTERPOSER_TOP, 3.1], [0, 0, 0]);
  props.push(interposer);

  // Compute die with a grid of cores that light up as they work.
  const dieCanvas = kit.pixelCanvas(24, 24, (ctx) => drawDie(ctx, 24, 24));
  const dieGroup = group(root, 0, INTERPOSER_TOP, INTERPOSER_Z);
  kit.block(dieGroup, textured(kit, dieCanvas), [DIE_HALF * 2, 0.12, DIE_HALF * 2], [0, 0, 0]);
  const cores: MeshLambertMaterial[] = [];
  const pitch = (DIE_HALF * 2) / CORE_GRID;
  for (let row = 0; row < CORE_GRID; row += 1) {
    for (let column = 0; column < CORE_GRID; column += 1) {
      const material = kit.unique('#8a93a8');
      cores.push(material);
      kit.block(
        dieGroup,
        material,
        [pitch * 0.72, 0.06, pitch * 0.72],
        [-DIE_HALF + pitch * (column + 0.5), 0.12, -DIE_HALF + pitch * (row + 0.5)]
      );
    }
  }
  props.push(dieGroup);

  // Four HBM stacks: a base logic die under eight DRAM layers, with a read wave climbing them.
  const labelCanvas = kit.pixelCanvas(16, 20, (ctx) => drawHbmLabel(ctx, 16, 20));
  const label = textured(kit, labelCanvas);
  const layers: MeshLambertMaterial[][] = [];
  for (const [x, z] of STACK_SPOTS) {
    const stack = group(root, x, INTERPOSER_TOP, z);
    kit.block(stack, kit.mat('#3b4150'), [0.75, 0.07, 0.95], [0, 0, 0]);
    const stackLayers: MeshLambertMaterial[] = [];
    for (let layer = 0; layer < STACK_LAYERS; layer += 1) {
      const material = kit.unique(layer % 2 === 0 ? '#4b5262' : '#565e70');
      stackLayers.push(material);
      kit.block(stack, material, [0.72, 0.045, 0.92], [0, 0.075 + layer * 0.055, 0]);
    }
    kit.block(stack, label, [0.72, 0.02, 0.92], [0, 0.075 + STACK_LAYERS * 0.055, 0]);
    layers.push(stackLayers);
    props.push(stack);
  }

  // Off-package DDR5: two modules at the edge and a long, thin route to the die.
  const ddr = group(root);
  const dimmCanvas = kit.pixelCanvas(34, 10, (ctx) => drawDimm(ctx, 34, 10));
  const dimmSide = textured(kit, dimmCanvas);
  for (const x of [2.5, 2.66]) {
    kit.block(ddr, kit.mat('#15171c'), [0.07, 0.06, 1.5], [x, 0, 0.1]);
    kit.block(ddr, dimmSide, [0.035, 0.4, 1.36], [x, 0.06, 0.1]);
  }
  const trace = kit.mat('#c9a54a');
  kit.block(ddr, trace, [0.06, 0.012, 1.0], [2.36, 0, 1.15]);
  kit.block(ddr, trace, [2.36, 0.012, 0.06], [1.18, 0, 1.65]);
  kit.block(ddr, trace, [0.06, 0.012, 0.36], [0, 0, 1.47]);
  props.push(ddr);

  // Land-side capacitors scattered along the substrate's front and right edges.
  const caps = group(root);
  const random = createSeededRandom(53);
  for (let index = 0; index < 26; index += 1) {
    const alongFront = index < 16;
    const x = alongFront ? -2.7 + random() * 3.6 : -2.75 + random() * 0.4;
    const z = alongFront ? 1.95 + random() * 0.8 : -2.7 + random() * 4.2;
    kit.block(
      caps,
      kit.mat(index % 3 === 0 ? '#8a7350' : '#c9a66b'),
      [0.08, 0.06, 0.14],
      [x, 0, z]
    );
  }
  props.push(caps);

  // Bandwidth readout turned toward the viewer.
  const readout = kit.pixelCanvas(READOUT_TEXTURE.width, READOUT_TEXTURE.height, (ctx) =>
    drawBandwidthReadout(ctx)
  );
  const sign = group(root, 1.25, 0, 2.3);
  sign.rotation.y = 0.68;
  kit.block(sign, kit.mat('#1f2430'), [1.5, 0.56, 0.06], [0, 0, 0]);
  kit.mesh(sign, plane(kit, 1.42, 0.5), screenMaterial(kit, readout), [0, 0.29, 0.031], {
    cast: false,
    receive: false
  });
  props.push(sign);

  // Packets: eight wide lanes per HBM stack, one thin lane from the DDR5 modules.
  const lanes: PacketLane[] = [];
  const busY = INTERPOSER_TOP + 0.1;
  STACK_SPOTS.forEach(([x, z], stack) => {
    const toward = -Math.sign(x);
    for (let lane = 0; lane < 8; lane += 1) {
      const laneZ = z - 0.38 + lane * 0.11;
      lanes.push({
        points: [
          [x + toward * 0.38, busY, laneZ],
          [toward * -DIE_HALF, busY, laneZ],
          [toward * -(DIE_HALF - 0.25), busY + 0.12, laneZ]
        ],
        count: 2,
        speed: 0.95,
        color: SIGNAL_COLORS.hbm,
        size: 0.06,
        phase: stack * 0.21 + lane * 0.137
      });
    }
  });
  lanes.push({
    points: [
      [2.5, 0.5, 0.1],
      [2.36, 0.06, 0.65],
      [2.36, 0.06, 1.65],
      [0, 0.06, 1.65],
      [0, 0.06, 1.29],
      [0, busY + 0.12, INTERPOSER_Z + DIE_HALF - 0.2]
    ],
    count: 3,
    speed: 0.07,
    color: SIGNAL_COLORS.ddr,
    size: 0.09
  });
  const packets = createPacketField(kit, root, lanes);
  props.push(packets.root);

  let theme: ClusterTheme = 'light';
  const coreGlow = { light: 0.55, dark: 1.1 } as const;
  const scratch = new Vector3();

  return {
    id: 'package',
    root,
    floor,
    props,
    camera: { target: [0.1, 0.25, 0.05], direction: [1, 1.6, 1.3], halfHeight: 2.85 },
    practicals: [
      {
        position: [0, 1.3, INTERPOSER_Z],
        color: { light: '#ffffff', dark: '#a78bfa' },
        intensity: { light: 0, dark: 4 },
        distance: 3.5
      },
      {
        position: [0, 0.9, 1.6],
        color: { light: '#ffffff', dark: SIGNAL_COLORS.ddr },
        intensity: { light: 0, dark: 1.6 },
        distance: 2.4
      }
    ],
    applyTheme(nextTheme) {
      theme = nextTheme;
    },
    update(time) {
      // Cores: a pseudo-random but deterministic pattern of busy tiles.
      cores.forEach((material, index) => {
        const wave = Math.sin(time * 2.1 + index * 1.7) * 0.5 + Math.sin(time * 0.7 + index) * 0.5;
        const busy = Math.max(0, wave);
        scratch.set(0.65, 0.55, 0.98).multiplyScalar(busy * coreGlow[theme]);
        material.emissive.setRGB(scratch.x, scratch.y, scratch.z);
      });
      // HBM layers: a read wave climbs each stack, offset per stack.
      layers.forEach((stack, stackIndex) => {
        const head = (time * 6 + stackIndex * 2.3) % (STACK_LAYERS + 3);
        stack.forEach((material, layer) => {
          const glow = Math.max(0, 1 - Math.abs(head - layer)) * (theme === 'dark' ? 0.7 : 0.4);
          material.emissive.setRGB(0.37 * glow, 0.92 * glow, 0.83 * glow);
        });
      });
      packets.update(time);
    }
  };
}

export function createLevel(kit: SceneKit, level: ClusterLevel): LevelScene {
  switch (level) {
    case 'cluster':
      return buildMachineRoom(kit);
    case 'node':
      return buildNode(kit);
    case 'package':
      return buildPackage(kit);
  }
}
