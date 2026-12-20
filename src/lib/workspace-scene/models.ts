/**
 * Low-poly builders for the homepage workspace scene.
 *
 * Every model is assembled from boxes and low-segment primitives with flat-shaded Lambert
 * materials. World units are roughly metres; the floor spans x and z from -3 to 3 and the
 * camera looks at the diorama from the +x/+z corner.
 */
import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type ColorRepresentation,
  type Material,
  type Object3D
} from 'three';
import {
  LAPTOP_TEXTURE,
  MONITOR_TEXTURE,
  POWER_SUPPLY_TEXTURE,
  RADAR_CONSOLE_TEXTURE,
  SIGNAL_GENERATOR_TEXTURE,
  drawAntennaArray,
  drawCarpet,
  drawHomeWindowView,
  drawLaptopScreen,
  drawMonitorScreen,
  drawPowerSupply,
  drawRadarConsole,
  drawSignalGenerator,
  drawPoster,
  drawRug,
  drawSkyline,
  drawWoodFloor
} from './textures';
import {
  DESK_TRAVEL,
  HERO_DESK_SPOT,
  HOME_SPOTS,
  SEAT_DROP,
  getHomeRoutine,
  getLabFrame,
  getOfficeRoutine,
  getPlayCrouch,
  getSeatAmount,
  type CatAction,
  type HeroAction,
  type LabFrame,
  type TrackPose
} from './routines';
import {
  clamp01,
  createSeededRandom,
  getScreenFrame,
  type ScreenFrame,
  type WorkspaceLocation,
  type WorkspaceTheme
} from './timeline';

type Vec3 = readonly [number, number, number];

interface MeshOptions {
  cast?: boolean;
  receive?: boolean;
  rotation?: Vec3;
}

/* -------------------------------------------------------------------------------------------- */
/* Kit: shared materials, geometries, and disposal                                               */
/* -------------------------------------------------------------------------------------------- */

export interface PixelCanvas {
  texture: CanvasTexture;
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
}

export class SceneKit {
  private readonly materials = new Map<string, MeshLambertMaterial>();
  private readonly geometries = new Map<string, BufferGeometry>();
  private readonly owned = new Set<{ dispose(): void }>();

  /** Shared flat-shaded material for a colour. */
  mat(color: ColorRepresentation): MeshLambertMaterial {
    const key = String(color);
    let material = this.materials.get(key);
    if (!material) {
      material = new MeshLambertMaterial({ color, flatShading: true });
      this.materials.set(key, material);
    }
    return material;
  }

  /** Material that may later be recoloured without affecting other meshes. */
  unique(color: ColorRepresentation): MeshLambertMaterial {
    return this.own(new MeshLambertMaterial({ color, flatShading: true }));
  }

  glow(color: ColorRepresentation): MeshBasicMaterial {
    return this.own(new MeshBasicMaterial({ color, toneMapped: false }));
  }

  own<T extends { dispose(): void }>(resource: T): T {
    this.owned.add(resource);
    return resource;
  }

  pixelCanvas(
    width: number,
    height: number,
    draw?: (context: CanvasRenderingContext2D) => void
  ): PixelCanvas {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is unavailable.');
    draw?.(context);
    const texture = this.own(new CanvasTexture(canvas));
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = SRGBColorSpace;
    return { texture, context, width, height };
  }

  boxGeometry(width: number, height: number, depth: number): BufferGeometry {
    const key = `box:${width}:${height}:${depth}`;
    let geometry = this.geometries.get(key);
    if (!geometry) {
      geometry = new BoxGeometry(width, height, depth);
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  geometry<T extends BufferGeometry>(key: string, create: () => T): BufferGeometry {
    let geometry = this.geometries.get(key);
    if (!geometry) {
      geometry = create();
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  /** Adds a box whose `at` position is its bottom-centre. */
  block(
    parent: Object3D,
    material: Material,
    size: Vec3,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    return this.centered(parent, material, size, [at[0], at[1] + size[1] / 2, at[2]], options);
  }

  /** Adds a box whose `at` position is its centre. */
  centered(
    parent: Object3D,
    material: Material,
    size: Vec3,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    return this.mesh(parent, this.boxGeometry(...size), material, at, options);
  }

  mesh(
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    at: Vec3,
    options: MeshOptions = {}
  ): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...at);
    if (options.rotation) mesh.rotation.set(...options.rotation);
    mesh.castShadow = options.cast ?? true;
    mesh.receiveShadow = options.receive ?? true;
    parent.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const resource of this.owned) resource.dispose();
    this.materials.clear();
    this.geometries.clear();
    this.owned.clear();
  }
}

const group = (parent: Object3D, x = 0, y = 0, z = 0): Group => {
  const node = new Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
};

/* -------------------------------------------------------------------------------------------- */
/* People                                                                                        */
/* -------------------------------------------------------------------------------------------- */

export interface PersonStyle {
  skin: string;
  hair: string;
  eyes: string;
  top: string;
  bottom: string;
  shoes: string;
}

interface ArmRig {
  shoulder: Group;
  elbow: Group;
  /** Pivot at the hand, for held items. */
  hand: Group;
}

interface LegRig {
  hip: Group;
  knee: Group;
}

export interface PersonRig {
  root: Group;
  torso: Mesh;
  head: Group;
  /** Index 0 is on the person's -x side, index 1 on the +x side. */
  arms: [ArmRig, ArmRig];
  legs: [LegRig, LegRig];
  top: MeshLambertMaterial;
  bottom: MeshLambertMaterial;
  pose: 'standing' | 'seated';
}

/** The visitor-facing version of Lucian, matched to the profile photograph. */
export const LUCIAN_STYLE: Record<WorkspaceLocation, PersonStyle> = {
  home: {
    skin: '#f0c7a8',
    hair: '#4a2f22',
    eyes: '#2b2622',
    top: '#4d55a8',
    bottom: '#34383f',
    shoes: '#e9e7e2'
  },
  office: {
    skin: '#f0c7a8',
    hair: '#4a2f22',
    eyes: '#2b2622',
    top: '#dfe8f4',
    bottom: '#25304a',
    shoes: '#2a2522'
  }
};

const COLLEAGUE_STYLE: PersonStyle = {
  skin: '#c98d68',
  hair: '#1f1a18',
  eyes: '#1f1a18',
  top: '#3d8f7a',
  bottom: '#3b3f4a',
  shoes: '#26221f'
};

/** Standing hip height; thigh and shin are both 0.46 long, sole included. */
const HIP_HEIGHT = 0.92;
const LEG_SEGMENT = 0.46;

export function createPerson(
  kit: SceneKit,
  style: PersonStyle,
  pose: 'standing' | 'seated'
): PersonRig {
  const root = new Group();
  const skin = kit.mat(style.skin);
  const hair = kit.mat(style.hair);
  const top = kit.unique(style.top);
  const bottom = kit.unique(style.bottom);
  const shoes = kit.unique(style.shoes);
  const hipY = pose === 'standing' ? HIP_HEIGHT : HIP_HEIGHT - SEAT_DROP;

  const legs = ([-1, 1] as const).map((side): LegRig => {
    const hip = group(root, side * 0.11, hipY, 0);
    kit.centered(hip, bottom, [0.16, 0.46, 0.18], [0, -0.23, 0]);
    const knee = group(hip, 0, -LEG_SEGMENT, 0);
    kit.centered(knee, bottom, [0.15, 0.38, 0.16], [0, -0.19, 0]);
    kit.centered(knee, shoes, [0.15, 0.08, 0.27], [0, -0.42, 0.05]);
    if (pose === 'seated') {
      hip.rotation.x = -Math.PI / 2;
      knee.rotation.x = Math.PI / 2;
    }
    return { hip, knee };
  }) as [LegRig, LegRig];

  kit.centered(root, bottom, [0.4, 0.14, 0.22], [0, hipY, 0]);
  const torso = kit.block(root, top, [0.46, 0.56, 0.26], [0, hipY + 0.04, 0]);
  kit.block(root, skin, [0.12, 0.08, 0.12], [0, hipY + 0.58, 0]);

  const head = group(root, 0, hipY + 0.64, 0);
  kit.block(head, skin, [0.3, 0.32, 0.3], [0, 0, 0]);
  kit.centered(head, hair, [0.33, 0.09, 0.33], [0, 0.34, -0.005]);
  kit.centered(head, hair, [0.33, 0.24, 0.08], [0, 0.2, -0.13]);
  kit.centered(head, hair, [0.04, 0.16, 0.25], [-0.165, 0.24, -0.02]);
  kit.centered(head, hair, [0.04, 0.16, 0.25], [0.165, 0.24, -0.02]);
  kit.centered(head, hair, [0.24, 0.07, 0.06], [0.03, 0.29, 0.14], { rotation: [0, 0, -0.18] });
  kit.centered(head, skin, [0.04, 0.07, 0.06], [-0.168, 0.14, 0.01]);
  kit.centered(head, skin, [0.04, 0.07, 0.06], [0.168, 0.14, 0.01]);
  const eyes = kit.mat(style.eyes);
  kit.centered(head, eyes, [0.045, 0.04, 0.01], [-0.07, 0.16, 0.152], { cast: false });
  kit.centered(head, eyes, [0.045, 0.04, 0.01], [0.07, 0.16, 0.152], { cast: false });

  const arms = ([-1, 1] as const).map((side): ArmRig => {
    const shoulder = group(root, side * 0.29, hipY + 0.52, 0);
    kit.centered(shoulder, top, [0.12, 0.32, 0.13], [0, -0.15, 0]);
    const elbow = group(shoulder, 0, -0.3, 0);
    kit.centered(elbow, top, [0.115, 0.26, 0.12], [0, -0.12, 0]);
    kit.centered(elbow, skin, [0.1, 0.1, 0.08], [0, -0.29, 0]);
    const hand = group(elbow, 0, -0.3, 0);
    shoulder.rotation.set(-0.42, 0, -side * 0.16);
    elbow.rotation.set(-1.1, 0, side * 0.12);
    return { shoulder, elbow, hand };
  }) as [ArmRig, ArmRig];

  return { root, torso, head, arms, legs, top, bottom, pose };
}

/** Typing arms: short bursts of keystrokes separated by pauses. */
function typeArms(rig: PersonRig, time: number, seed: number, shoulderX = -0.42, elbowX = -1.1) {
  const burst = Math.max(0, Math.sin(time * 0.85 + seed)) ** 0.5;
  rig.arms.forEach(({ shoulder, elbow }, index) => {
    const side = index === 0 ? -1 : 1;
    const phase = seed * 3 + index * 1.7;
    const tap = Math.sin(time * 17 + phase) * Math.sin(time * 5.3 + phase * 2);
    shoulder.rotation.set(shoulderX + Math.sin(time * 1.3 + phase) * 0.015, 0, -side * 0.16);
    elbow.rotation.set(elbowX + tap * 0.09 * burst, 0, side * 0.12);
  });
  return burst;
}

/**
 * Typing animation: short bursts of keystrokes separated by pauses, a slow breath, and an
 * occasional glance sideways (towards the cats at home).
 */
export function animatePerson(rig: PersonRig, time: number, seed: number, glance = 0): void {
  const burst = typeArms(rig, time, seed);
  rig.torso.scale.y = 1 + Math.sin(time * 1.6 + seed) * 0.012;
  const glanceCycle = (time + seed * 4) % 13;
  const glanceAmount =
    glanceCycle > 10.6 && glanceCycle < 12.4 ? Math.sin(((glanceCycle - 10.6) / 1.8) * Math.PI) : 0;
  rig.head.rotation.y = glance * glanceAmount + Math.sin(time * 0.37 + seed) * 0.05;
  rig.head.rotation.x = 0.06 + Math.sin(time * 0.6 + seed) * 0.025 + burst * 0.04;
  if (rig.pose === 'standing') rig.root.rotation.z = Math.sin(time * 0.45 + seed) * 0.012;
}

export function restylePerson(rig: PersonRig, style: PersonStyle): void {
  rig.top.color.set(style.top);
  rig.bottom.color.set(style.bottom);
}

/* -------------------------------------------------------------------------------------------- */
/* Lucian's routine poses and hand-held items                                                     */
/* -------------------------------------------------------------------------------------------- */

export interface HeroItems {
  /** Cat wand toy; `toy` hangs from its tip on a string. */
  wand: Group;
  toy: Group;
  sandwich: Group;
  /** Test probe, held against the radar unit while checking it. */
  probe: Group;
}

export function createHeroItems(kit: SceneKit, rig: PersonRig): HeroItems {
  const [freeHand, mainHand] = [rig.arms[0].hand, rig.arms[1].hand];

  // Wand: a stick that angles upwards from the fist, a string, and a feather toy.
  const wand = group(mainHand);
  wand.rotation.x = -0.7;
  kit.centered(wand, kit.mat('#8a5d3b'), [0.02, 0.56, 0.02], [0, -0.28, 0]);
  const toy = group(wand, 0, -0.56, 0);
  kit.centered(toy, kit.mat('#f2f0ea'), [0.008, 0.2, 0.008], [0, -0.1, 0], { cast: false });
  kit.centered(toy, kit.mat('#e46b9b'), [0.05, 0.07, 0.05], [0, -0.22, 0]);
  kit.centered(toy, kit.mat('#f2c14e'), [0.03, 0.06, 0.03], [0.02, -0.27, 0.01]);

  const sandwich = group(mainHand);
  sandwich.rotation.x = 1.2;
  kit.centered(sandwich, kit.mat('#e8c58c'), [0.14, 0.03, 0.1], [0, -0.02, 0.04]);
  kit.centered(sandwich, kit.mat('#79b26a'), [0.15, 0.015, 0.105], [0, 0.0, 0.04]);
  kit.centered(sandwich, kit.mat('#e8c58c'), [0.14, 0.03, 0.1], [0, 0.02, 0.04]);

  const probe = group(freeHand);
  kit.centered(probe, kit.mat('#2a2d33'), [0.025, 0.16, 0.025], [0, -0.06, 0]);
  kit.centered(probe, kit.mat('#d0452f'), [0.012, 0.05, 0.012], [0, -0.16, 0]);

  for (const item of [wand, sandwich, probe]) item.visible = false;
  return { wand, toy, sandwich, probe };
}

const setArm = (
  arm: ArmRig,
  side: -1 | 1,
  shoulderX: number,
  elbowX: number,
  spread = 0.08
): void => {
  arm.shoulder.rotation.set(shoulderX, 0, side * spread);
  arm.elbow.rotation.set(elbowX, 0, 0);
};

const relaxArms = (rig: PersonRig, time: number): void => {
  rig.arms.forEach((arm, index) => {
    const sway = Math.sin(time * 1.1 + index) * 0.03;
    setArm(arm, index === 0 ? -1 : 1, 0.04 + sway, -0.18);
  });
};

/** Bends hips and knees; `crouch` 0..1 squats with the feet kept on the floor. */
function poseLegs(rig: PersonRig, seat: number, crouch: number): number {
  const thigh = 1.2 * crouch;
  const shin = 2.2 * crouch;
  const crouchDrop =
    HIP_HEIGHT - LEG_SEGMENT * Math.cos(thigh) - LEG_SEGMENT * Math.cos(shin - thigh);
  for (const leg of rig.legs) {
    leg.hip.rotation.set(-(Math.PI / 2) * seat - thigh, 0, 0);
    leg.knee.rotation.set((Math.PI / 2) * seat + shin, 0, 0);
  }
  return SEAT_DROP * seat + crouchDrop;
}

function walkCycle(rig: PersonRig, actionTime: number): number {
  const phase = actionTime * Math.PI * 2 * 1.6;
  rig.legs.forEach((leg, index) => {
    const swing = Math.sin(phase + index * Math.PI);
    leg.hip.rotation.x = -swing * 0.5;
    leg.knee.rotation.x = Math.max(0, -Math.cos(phase + index * Math.PI)) * 0.55;
  });
  rig.arms.forEach((arm, index) => {
    const swing = Math.sin(phase + index * Math.PI);
    setArm(arm, index === 0 ? -1 : 1, swing * 0.42, -0.28);
  });
  return Math.abs(Math.cos(phase)) * 0.025;
}

/**
 * Poses Lucian for one frame of his routine: typing, walking, lowering the desk and sitting,
 * playing with the cats, working at the lab bench, or eating lunch.
 */
export function poseHero(
  rig: PersonRig,
  items: HeroItems,
  pose: TrackPose<HeroAction>,
  time: number,
  glance = 0
): void {
  const seed = 0.4;
  const [freeArm, mainArm] = rig.arms;
  rig.root.position.set(pose.x, pose.y, pose.z);
  rig.root.rotation.set(0, pose.heading, 0);
  rig.head.rotation.set(0.06 + Math.sin(time * 0.6) * 0.02, Math.sin(time * 0.37) * 0.05, 0);
  rig.torso.scale.y = 1 + Math.sin(time * 1.6 + seed) * 0.012;
  for (const item of [items.wand, items.sandwich, items.probe]) {
    item.visible = false;
  }

  const seat = getSeatAmount(pose);
  const crouch = pose.action === 'play' ? getPlayCrouch(pose.actionTime) : 0;
  let drop = poseLegs(rig, seat, crouch);

  switch (pose.action) {
    case 'type':
      animatePerson(rig, time, seed, glance);
      break;
    case 'type-seated': {
      // The desk is lowered, so the arms reach further forward and less far down.
      const burst = typeArms(rig, time, seed, -1.2, -0.38);
      rig.head.rotation.x = 0.04 + burst * 0.04;
      break;
    }
    case 'walk':
      drop -= walkCycle(rig, pose.actionTime);
      break;
    case 'desk-down':
    case 'desk-up':
      // One hand holds the desk's control panel while the top travels.
      relaxArms(rig, time);
      setArm(freeArm, -1, -0.75, -0.35, -0.42);
      rig.head.rotation.set(0.35, -0.35, 0);
      break;
    case 'sit-down':
    case 'stand-up': {
      relaxArms(rig, time);
      const reach = seat * 0.6;
      setArm(freeArm, -1, -reach, -0.18 - reach);
      setArm(mainArm, 1, -reach, -0.18 - reach);
      break;
    }
    case 'play': {
      items.wand.visible = true;
      const wave = Math.sin(pose.actionTime * 2.6);
      // Standing, the wand teases the cat on the tree; crouched, it dangles low.
      setArm(
        mainArm,
        1,
        -1.25 + 0.45 * crouch + wave * 0.25,
        -0.25 + Math.sin(pose.actionTime * 2.6 + 1) * 0.15,
        0.05 + Math.sin(pose.actionTime * 1.9) * 0.22
      );
      const stroke = Math.sin(pose.actionTime * 4);
      setArm(
        freeArm,
        -1,
        0.04 - crouch * (0.85 + stroke * 0.12),
        -0.18 - crouch * (0.05 + stroke * 0.2),
        0.08 + crouch * 0.2
      );
      const chain = mainArm.shoulder.rotation.x + mainArm.elbow.rotation.x + items.wand.rotation.x;
      items.toy.rotation.x = -chain + Math.sin(pose.actionTime * 5) * 0.35;
      rig.head.rotation.set(-0.2 + crouch * 0.6, -0.35 * crouch, 0);
      break;
    }
    case 'lab': {
      // Facing the wall bench: the power supply is on the free-hand side, the RF generator
      // straight ahead, and the radar monitor on the main-hand side.
      const lab = getLabFrame(pose.actionTime);
      const fiddle = Math.sin(pose.actionTime * 3.1);
      if (lab.task === 'power') {
        const press = pose.actionTime > 1.3 && pose.actionTime < 1.7 ? 0.15 : 0;
        setArm(freeArm, -1, -1.75 + press, -0.15 - press, -0.12);
        setArm(mainArm, 1, -0.45, -0.6);
        rig.head.rotation.set(-0.25, -0.3, 0);
      } else if (lab.task === 'tune') {
        setArm(mainArm, 1, -1.7, -0.2, -0.05);
        mainArm.hand.rotation.y = fiddle * 0.6;
        setArm(freeArm, -1, -0.5, -0.6);
        rig.head.rotation.set(-0.2, 0.05, 0);
      } else {
        items.probe.visible = true;
        setArm(freeArm, -1, -0.95 + fiddle * 0.05, -0.45, -0.1);
        const typing = Math.sin(pose.actionTime * 15) * 0.06;
        setArm(mainArm, 1, -0.8, -0.7 + typing, -0.15);
        rig.head.rotation.set(0.15, lab.target ? 0.55 : 0.35, 0);
      }
      break;
    }
    case 'eat': {
      items.sandwich.visible = true;
      const cycle = (pose.actionTime % 3.2) / 3.2;
      const lift = Math.sin(Math.PI * clamp01((cycle - 0.1) / 0.45)) ** 2;
      setArm(mainArm, 1, -0.75 - lift * 0.7, -0.7 - lift * 1.3, -0.1 - lift * 0.3);
      setArm(freeArm, -1, -0.7, -0.7, -0.1);
      const chew = lift < 0.1 ? Math.sin(pose.actionTime * 12) * 0.02 : 0;
      rig.head.rotation.set(0.1 - lift * 0.12 + chew, 0, 0);
      break;
    }
    default:
      relaxArms(rig, time);
  }

  if (pose.action !== 'lab') mainArm.hand.rotation.set(0, 0, 0);
  if (pose.action !== 'type') rig.root.rotation.z = 0;
  rig.root.position.y = pose.y - drop;
}

/* -------------------------------------------------------------------------------------------- */
/* Cats                                                                                          */
/* -------------------------------------------------------------------------------------------- */

export interface CatPatch {
  color: string;
  size: Vec3;
  at: Vec3;
}

export interface CatStyle {
  /** Uniform size; the two cats differ by about a fifth. */
  scale: number;
  coat: string;
  /** Chest bib, belly, muzzle, and paws. */
  white: string;
  head: string;
  stripes: { color: string; rows: readonly number[] } | null;
  /** Coloured patches in body space: x ±0.11, y 0 to 0.19, z -0.08 (tail) to 0.4 (chest). */
  bodyPatches: readonly CatPatch[];
  /** Coloured patches in head space: x ±0.105, y -0.05 to 0.13, z -0.05 to 0.13 (face). */
  headPatches: readonly CatPatch[];
  /** Outer ear colours, -x ear first. */
  ears: readonly [string, string];
  innerEar: string;
  eyes: string;
  nose: string;
  /** Leg fur: front -x, front +x, back -x, back +x. Paws are always white. */
  legs: readonly [string, string, string, string];
  /** Five tail segments from the base to the tip. */
  tail: readonly [string, string, string, string, string];
}

const CALICO = { white: '#f1ede6', black: '#3b322b', ginger: '#c8763d', stripe: '#241d19' };
const TORBIE = { brown: '#4b3f36', ginger: '#b8692f', stripe: '#211a16', grey: '#64574c' };

/**
 * The two cats, matched to a photograph of the real ones. Index 0 is the bigger calico, who
 * naps in the bed; index 1 is the smaller tortoiseshell tabby, who climbs the cat tree.
 */
export const CAT_STYLES: readonly [CatStyle, CatStyle] = [
  {
    scale: 1.12,
    coat: CALICO.white,
    white: '#f7f4ef',
    head: CALICO.white,
    stripes: { color: CALICO.stripe, rows: [0.0, 0.08, 0.16] },
    bodyPatches: [
      // Dark tabby saddle over the back, ginger on one hip and the opposite shoulder.
      { color: CALICO.black, size: [0.224, 0.1, 0.3], at: [0, 0.142, 0.075] },
      { color: CALICO.ginger, size: [0.117, 0.13, 0.13], at: [0.0585, 0.1, 0.0] },
      { color: CALICO.ginger, size: [0.117, 0.07, 0.09], at: [-0.0585, 0.14, 0.3] }
    ],
    headPatches: [
      // Split cap, dark on one side and ginger on the other, with a white blaze between.
      { color: CALICO.black, size: [0.094, 0.09, 0.184], at: [-0.06, 0.0875, 0.04] },
      { color: CALICO.ginger, size: [0.094, 0.09, 0.184], at: [0.06, 0.0875, 0.04] }
    ],
    ears: [CALICO.black, CALICO.ginger],
    innerEar: '#eaa6a6',
    eyes: '#c9d36a',
    nose: '#e79a9a',
    legs: [CALICO.white, CALICO.white, CALICO.white, CALICO.ginger],
    tail: [CALICO.black, CALICO.ginger, CALICO.black, CALICO.black, CALICO.stripe]
  },
  {
    scale: 0.92,
    coat: TORBIE.brown,
    white: '#ece6dc',
    head: TORBIE.grey,
    stripes: { color: TORBIE.stripe, rows: [-0.03, 0.04, 0.11, 0.18, 0.25, 0.32] },
    bodyPatches: [
      // Ginger brindling on the flank and haunch, a lighter dapple on the shoulders.
      { color: TORBIE.ginger, size: [0.116, 0.1, 0.15], at: [0.058, 0.1, 0.1] },
      { color: TORBIE.ginger, size: [0.116, 0.09, 0.11], at: [-0.058, 0.115, -0.01] },
      { color: TORBIE.grey, size: [0.12, 0.022, 0.12], at: [0.02, 0.19, 0.25] }
    ],
    headPatches: [
      { color: TORBIE.stripe, size: [0.018, 0.012, 0.12], at: [-0.04, 0.131, 0.05] },
      { color: TORBIE.stripe, size: [0.018, 0.012, 0.12], at: [0, 0.131, 0.05] },
      { color: TORBIE.stripe, size: [0.018, 0.012, 0.12], at: [0.04, 0.131, 0.05] },
      { color: TORBIE.ginger, size: [0.06, 0.08, 0.12], at: [0.077, 0.03, 0.065] }
    ],
    ears: [TORBIE.brown, TORBIE.brown],
    innerEar: '#d9a09a',
    eyes: '#c8b65a',
    nose: '#d98c8c',
    legs: [TORBIE.brown, TORBIE.ginger, TORBIE.brown, TORBIE.brown],
    tail: [TORBIE.brown, TORBIE.stripe, TORBIE.brown, TORBIE.ginger, TORBIE.stripe]
  }
];

export interface CatRig {
  root: Group;
  body: Group;
  head: Group;
  eyes: Mesh[];
  tail: Group[];
  frontLegs: Group[];
  backLegs: Group[];
}

export function createCat(kit: SceneKit, style: CatStyle): CatRig {
  const root = new Group();
  root.scale.setScalar(style.scale);
  const coat = kit.mat(style.coat);
  const white = kit.mat(style.white);
  const patch = (parent: Object3D, { color, size, at }: CatPatch) =>
    kit.centered(parent, kit.mat(color), size, at);

  const body = group(root, 0, 0.15, -0.16);
  kit.centered(body, coat, [0.22, 0.19, 0.48], [0, 0.095, 0.16]);
  kit.centered(body, white, [0.16, 0.04, 0.3], [0, 0.0, 0.2], { cast: false });
  kit.centered(body, white, [0.15, 0.11, 0.03], [0, 0.075, 0.4], { cast: false });
  for (const bodyPatch of style.bodyPatches) patch(body, bodyPatch);
  if (style.stripes) {
    const stripes = kit.mat(style.stripes.color);
    for (const z of style.stripes.rows) {
      kit.centered(body, stripes, [0.228, 0.025, 0.03], [0, 0.185, z]);
    }
  }

  const makeLeg = (x: number, z: number, color: string): Group => {
    const leg = group(body, x, 0.02, z);
    kit.centered(leg, kit.mat(color), [0.065, 0.16, 0.065], [0, -0.08, 0]);
    kit.centered(leg, white, [0.07, 0.035, 0.08], [0, -0.155, 0.01], { cast: false });
    return leg;
  };
  const [frontLeft, frontRight, backLeft, backRight] = style.legs;
  const frontLegs = [makeLeg(-0.07, 0.32, frontLeft), makeLeg(0.07, 0.32, frontRight)];
  const backLegs = [makeLeg(-0.07, 0.02, backLeft), makeLeg(0.07, 0.02, backRight)];

  const head = group(body, 0, 0.2, 0.42);
  kit.centered(head, kit.mat(style.head), [0.21, 0.18, 0.18], [0, 0.04, 0.04]);
  for (const headPatch of style.headPatches) patch(head, headPatch);
  kit.centered(head, white, [0.11, 0.06, 0.05], [0, -0.01, 0.14]);
  kit.centered(head, kit.mat(style.nose), [0.03, 0.02, 0.012], [0, 0.025, 0.166], { cast: false });
  const eyeMaterial = kit.mat(style.eyes);
  const eyes = [-0.052, 0.052].map((x) =>
    kit.centered(head, eyeMaterial, [0.036, 0.032, 0.01], [x, 0.07, 0.134], { cast: false })
  );
  const earGeometry = kit.geometry('cat-ear', () => new ConeGeometry(0.055, 0.09, 4));
  [-0.062, 0.062].forEach((x, index) => {
    kit.mesh(head, earGeometry, kit.mat(style.ears[index] ?? style.coat), [x, 0.17, 0.02], {
      rotation: [0, Math.PI / 4, 0]
    });
    kit
      .mesh(head, earGeometry, kit.mat(style.innerEar), [x, 0.155, 0.034], {
        rotation: [0, Math.PI / 4, 0],
        cast: false
      })
      .scale.setScalar(0.6);
  });

  const tail: Group[] = [];
  let parent: Object3D = group(body, 0, 0.13, -0.08);
  style.tail.forEach((color, index) => {
    const segment = group(parent, 0, 0, index === 0 ? 0 : -0.085);
    kit.centered(segment, kit.mat(color), [0.05, 0.05, 0.09], [0, 0, -0.04]);
    tail.push(segment);
    parent = segment;
  });

  return { root, body, head, eyes, tail, frontLegs, backLegs };
}

function resetCat(rig: CatRig): void {
  rig.body.position.set(0, 0.15, -0.16);
  rig.body.rotation.set(0, 0, 0);
  rig.body.scale.set(1, 1, 1);
  rig.head.rotation.set(0, 0, 0);
  rig.head.position.set(0, 0.2, 0.42);
  for (const leg of [...rig.frontLegs, ...rig.backLegs]) {
    leg.visible = true;
    leg.rotation.set(0, 0, 0);
    leg.scale.set(1, 1, 1);
  }
  for (const eye of rig.eyes) eye.scale.y = 1;
}

/** Curled up asleep: legs tucked away, slow breathing, the occasional tail flick. */
function poseSleeping(rig: CatRig, time: number): number {
  for (const leg of [...rig.frontLegs, ...rig.backLegs]) leg.visible = false;
  const breath = Math.sin(time * 1.4);
  rig.body.scale.set(1 + breath * 0.025, 1 + breath * 0.05, 0.88);
  rig.head.position.set(0.08, 0.1, 0.38);
  rig.head.rotation.set(0.25, 0.85, 0.35);
  for (const eye of rig.eyes) eye.scale.y = 0.25;
  rig.tail.forEach((segment, index) => {
    segment.rotation.set(index === 0 ? -0.15 : 0, index === 0 ? -0.6 : -0.62, 0);
  });
  const flick = time % 9 > 8.6 ? Math.sin((time % 9) * 30) * 0.2 : 0;
  const tip = rig.tail[4];
  if (tip) tip.rotation.y += flick;
  // Nestled into the cushion of the bed.
  return -0.295;
}

function poseWalking(rig: CatRig, actionTime: number): void {
  const stride = actionTime * 9.5;
  rig.frontLegs.forEach(
    (leg, index) => (leg.rotation.x = Math.sin(stride + index * Math.PI) * 0.55)
  );
  rig.backLegs.forEach(
    (leg, index) => (leg.rotation.x = Math.sin(stride + index * Math.PI + 1.6) * 0.55)
  );
  rig.body.position.y = 0.15 + Math.abs(Math.sin(stride)) * 0.012;
  rig.head.rotation.x = Math.sin(stride * 2) * 0.04;
  rig.tail.forEach((segment, index) => {
    segment.rotation.x = index === 0 ? 0.95 : 0.12;
    segment.rotation.y = Math.sin(stride * 0.5 - index * 0.6) * 0.12;
  });
}

/** Sitting: front lifted, haunches folded, tail swishing; `swipe` lifts a front paw. */
function poseSitting(rig: CatRig, actionTime: number, swipe = 0, tailSpeed = 2.4): void {
  const settle = Math.min(1, actionTime / 0.35);
  rig.body.position.y = 0.15 - 0.07 * settle;
  rig.body.rotation.x = -0.62 * settle;
  rig.frontLegs.forEach((leg, index) => {
    const raise = index === 1 ? swipe : 0;
    leg.rotation.x = 0.62 * settle - 1.5 * raise;
    leg.scale.y = 1 + 1.25 * settle - 0.6 * raise;
  });
  rig.backLegs.forEach((leg) => {
    leg.rotation.x = -1.3 * settle;
    leg.scale.y = 1 - 0.2 * settle;
  });
  rig.head.rotation.x = 0.55 * settle;
  rig.head.rotation.y = Math.sin(actionTime * 0.8) * 0.55 * settle;
  rig.tail.forEach((segment, index) => {
    segment.rotation.x = index === 0 ? 1.35 * settle : 0.05;
    segment.rotation.y = Math.sin(actionTime * tailSpeed - index * 0.7) * 0.32;
  });
  const blink = actionTime % 3.4 > 3.25;
  for (const eye of rig.eyes) eye.scale.y = blink ? 0.2 : 1;
}

/** Swats at the wand toy in short bursts. */
const pawSwipe = (actionTime: number, period: number): number =>
  actionTime % period < period * 0.4 ? Math.max(0, Math.sin(actionTime * 9)) : 0;

/** Poses a cat for one frame of its track. */
export function poseCat(rig: CatRig, pose: TrackPose<CatAction>, time: number): void {
  resetCat(rig);
  rig.root.rotation.set(0, pose.heading, 0);
  let offsetY = 0;

  switch (pose.action) {
    case 'sleep':
      offsetY = poseSleeping(rig, time);
      break;
    case 'stretch': {
      // Rises out of the curl, then a long play-bow stretch with the tail held high.
      const rise = clamp01(pose.actionTime / 0.3);
      offsetY = -0.295 * (1 - rise);
      const bow = Math.sin(Math.PI * clamp01((pose.actionTime - 0.3) / 1.4));
      rig.body.rotation.x = 0.32 * bow;
      rig.frontLegs.forEach((leg) => (leg.rotation.x = -1.0 * bow));
      rig.head.rotation.x = -0.3 * bow;
      rig.tail.forEach((segment, index) => (segment.rotation.x = index === 0 ? 1.2 : 0.1));
      for (const eye of rig.eyes) eye.scale.y = 0.25 + 0.75 * rise * (1 - bow * 0.6);
      break;
    }
    case 'walk':
      poseWalking(rig, pose.actionTime);
      break;
    case 'jump': {
      // Nose up on take-off, forelegs reaching, nose down for the landing.
      rig.body.rotation.x = -0.5 + pose.progress * 0.9;
      rig.frontLegs.forEach((leg) => (leg.rotation.x = -0.9));
      rig.backLegs.forEach((leg) => (leg.rotation.x = 0.9));
      rig.tail.forEach((segment, index) => (segment.rotation.x = index === 0 ? 0.3 : 0.05));
      break;
    }
    case 'stand':
      rig.tail.forEach((segment, index) => {
        segment.rotation.x = index === 0 ? 1.1 : 0.1;
        segment.rotation.y = Math.sin(pose.actionTime * 2 - index * 0.6) * 0.2;
      });
      break;
    case 'perch':
      // On the cat tree, tracking the toy with fast tail swishes and quick swats.
      poseSitting(rig, pose.actionTime, pawSwipe(pose.actionTime, 1.7), 5.5);
      rig.head.rotation.x = 0.8 + Math.sin(pose.actionTime * 2.6) * 0.15;
      rig.head.rotation.y = Math.sin(pose.actionTime * 1.9) * 0.3;
      break;
    case 'paw':
      // On the floor beside Lucian: looks up at him and bats at his hand now and then.
      poseSitting(rig, pose.actionTime, pawSwipe(pose.actionTime, 2.6), 1.6);
      rig.head.rotation.x = 0.3 + Math.sin(pose.actionTime * 1.3) * 0.1;
      break;
    default:
      poseSitting(rig, pose.actionTime);
  }

  rig.root.position.set(pose.x, pose.y + offsetY * rig.root.scale.y, pose.z);
}

/* -------------------------------------------------------------------------------------------- */
/* Shared workstation                                                                            */
/* -------------------------------------------------------------------------------------------- */

export const DESK_POSITION: Vec3 = [0.3, 0, -2.35];
export const HERO_POSITION: Vec3 = [HERO_DESK_SPOT.x, 0, HERO_DESK_SPOT.z];

export interface Workstation {
  root: Group;
  screen: PixelCanvas;
  screenGlow: Vec3;
  updateScreen(frame: ScreenFrame): void;
  /** Lowers the desk top, monitor, and keyboard; 0 is standing height, 1 sitting height. */
  setLift(amount: number): void;
}

export function createWorkstation(kit: SceneKit): Workstation {
  const root = new Group();
  root.position.set(...DESK_POSITION);
  const frame = kit.mat('#2c2f36');
  const top = kit.mat('#d9c3a0');
  const column = kit.mat('#bfc3ca');

  // Electric standing desk: feet and outer columns stay put; everything above telescopes.
  for (const x of [-0.6, 0.6]) {
    kit.block(root, frame, [0.08, 0.05, 0.66], [x, 0, 0]);
    kit.block(root, frame, [0.11, 0.55, 0.09], [x, 0.05, -0.05]);
  }
  const lift = group(root);
  for (const x of [-0.6, 0.6]) {
    kit.block(lift, column, [0.085, 0.42, 0.07], [x, 0.58, -0.05]);
  }
  kit.block(lift, frame, [1.24, 0.05, 0.06], [0, 0.9, -0.05]);
  kit.block(lift, top, [1.5, 0.05, 0.75], [0, 1.0, 0]);
  const panel = kit.block(lift, frame, [0.14, 0.03, 0.05], [0.55, 0.965, 0.33]);
  panel.castShadow = false;
  kit.block(lift, kit.glow('#6ee7a8'), [0.05, 0.012, 0.012], [0.53, 0.975, 0.356], { cast: false });

  // Monitor on a single stand.
  kit.block(lift, frame, [0.28, 0.02, 0.18], [0, 1.05, -0.2]);
  kit.block(lift, frame, [0.05, 0.28, 0.04], [0, 1.07, -0.24]);
  kit.centered(lift, frame, [0.92, 0.54, 0.04], [0, 1.47, -0.2]);
  const screen = kit.pixelCanvas(MONITOR_TEXTURE.width, MONITOR_TEXTURE.height);
  const screenMaterial = kit.own(new MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  const screenGeometry = kit.geometry('monitor-screen', () => new PlaneGeometry(0.86, 0.48));
  kit.mesh(lift, screenGeometry, screenMaterial, [0, 1.47, -0.177], {
    cast: false,
    receive: false
  });

  // Keyboard with a row of key caps, and a mouse.
  kit.block(lift, kit.mat('#3a3e47'), [0.46, 0.022, 0.15], [-0.04, 1.05, 0.25]);
  const keys = kit.mat('#596070');
  for (let row = 0; row < 3; row += 1) {
    kit.block(lift, keys, [0.42, 0.01, 0.025], [-0.04, 1.072, 0.2 + row * 0.04], { cast: false });
  }
  kit.block(lift, kit.mat('#3a3e47'), [0.06, 0.025, 0.1], [0.32, 1.05, 0.27]);
  kit.block(lift, kit.mat('#2f3a52'), [0.7, 0.004, 0.3], [0.06, 1.05, 0.24], { cast: false });

  const updateScreen = (state: ScreenFrame) => {
    drawMonitorScreen(screen.context, state);
    screen.texture.needsUpdate = true;
  };
  updateScreen(getScreenFrame(0));

  return {
    root,
    screen,
    screenGlow: [DESK_POSITION[0], 1.5, DESK_POSITION[2] + 0.35],
    updateScreen,
    setLift(amount: number) {
      lift.position.y = -DESK_TRAVEL * amount;
    }
  };
}

/* -------------------------------------------------------------------------------------------- */
/* Locations                                                                                     */
/* -------------------------------------------------------------------------------------------- */

export interface PracticalLight {
  position: Vec3;
  color: Record<WorkspaceTheme, string>;
  intensity: Record<WorkspaceTheme, number>;
  distance: number;
}

export interface LocationRoutine {
  hero: TrackPose<HeroAction>;
  deskLift: number;
}

export interface LocationScene {
  id: WorkspaceLocation;
  root: Group;
  floor: Object3D;
  /** Props in build order; each animates individually during a location change. */
  props: Object3D[];
  practicals: PracticalLight[];
  /** Where Lucian is and what he is doing in this room, plus the desk height. */
  routine(time: number): LocationRoutine;
  update(time: number): void;
  applyTheme(theme: WorkspaceTheme): void;
  updateScreens(frame: ScreenFrame): void;
}

function createFloor(
  kit: SceneKit,
  parent: Object3D,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): Mesh {
  const surface = kit.pixelCanvas(48, 48, (context) => draw(context, 48, 48));
  const material = kit.own(new MeshLambertMaterial({ map: surface.texture }));
  const floor = kit.block(parent, material, [6, 0.14, 6], [0, -0.14, 0], { cast: false });
  return floor;
}

function prop(parent: Object3D, props: Object3D[], x = 0, y = 0, z = 0): Group {
  const node = group(parent, x, y, z);
  props.push(node);
  return node;
}

function createPlant(
  kit: SceneKit,
  parent: Object3D,
  height: number,
  leafColor: string,
  potColor: string
): void {
  const potGeometry = kit.geometry('pot', () => new CylinderGeometry(0.2, 0.15, 0.34, 6));
  kit.mesh(parent, potGeometry, kit.mat(potColor), [0, 0.17, 0]);
  kit.block(parent, kit.mat('#5a4030'), [0.3, 0.02, 0.3], [0, 0.32, 0], { cast: false });
  const leafGeometry = kit.geometry('leaf', () => new IcosahedronGeometry(0.2, 0));
  const random = createSeededRandom(Math.round(height * 100));
  const leaves = [kit.mat(leafColor), kit.mat('#3f7d4a')];
  for (let index = 0; index < 7; index += 1) {
    const angle = (index / 7) * Math.PI * 2;
    const radius = index === 0 ? 0 : 0.16 + random() * 0.08;
    const y = 0.45 + (height - 0.45) * (index === 0 ? 1 : 0.35 + random() * 0.5);
    const leaf = kit.mesh(parent, leafGeometry, leaves[index % 2] ?? kit.mat(leafColor), [
      Math.cos(angle) * radius,
      y,
      Math.sin(angle) * radius
    ]);
    leaf.scale.set(0.9 + random() * 0.4, 0.7 + random() * 0.5, 0.9 + random() * 0.4);
    leaf.rotation.set(random(), random() * 3, random());
  }
  kit.block(parent, kit.mat('#4b6b3a'), [0.04, height * 0.55, 0.04], [0, 0.32, 0]);
}

function createBookshelf(kit: SceneKit, parent: Object3D): void {
  const wood = kit.mat('#8a5d3b');
  kit.block(parent, wood, [0.05, 1.9, 0.32], [-0.45, 0, 0]);
  kit.block(parent, wood, [0.05, 1.9, 0.32], [0.45, 0, 0]);
  kit.block(parent, kit.mat('#6f4a2f'), [0.9, 1.9, 0.02], [0, 0, -0.15], { cast: false });
  const random = createSeededRandom(5);
  const bookColors = ['#4d55d7', '#d1603d', '#e0b34a', '#2f9e66', '#8c5bb5', '#e9e4d6', '#3a6ea5'];
  for (const [index, y] of [0, 0.47, 0.94, 1.41, 1.86].entries()) {
    kit.block(parent, wood, [0.86, 0.04, 0.3], [0, y, 0]);
    if (index === 4) continue;
    let x = -0.38;
    while (x < 0.33) {
      const width = 0.05 + random() * 0.05;
      const height = 0.24 + random() * 0.14;
      if (random() > 0.12) {
        const book = kit.block(
          parent,
          kit.mat(bookColors[Math.floor(random() * bookColors.length)] ?? '#4d55d7'),
          [width, height, 0.22],
          [x + width / 2, y + 0.04, 0.01]
        );
        if (random() > 0.85) book.rotation.z = 0.18;
      }
      x += width + 0.008;
    }
  }
}

function createCatTree(kit: SceneKit, parent: Object3D): void {
  const carpet = kit.mat('#cfc3b0');
  const sisal = kit.mat('#c9a36a');
  const postGeometry = kit.geometry('sisal-post', () => new CylinderGeometry(0.07, 0.07, 1, 6));
  kit.block(parent, carpet, [0.62, 0.08, 0.62], [0, 0, 0]);
  kit.mesh(parent, postGeometry, sisal, [-0.12, 0.55, -0.1]).scale.y = 0.95;
  kit.mesh(parent, postGeometry, sisal, [0.14, 0.5, 0.12]).scale.set(1, 0.85, 1);
  kit.block(parent, carpet, [0.5, 0.06, 0.45], [0.05, 0.92, 0.05]);
  kit.mesh(parent, postGeometry, sisal, [0.05, 1.22, 0.02]).scale.set(1, 0.55, 1);
  kit.block(parent, carpet, [0.42, 0.06, 0.42], [0.05, 1.48, 0.02]);
  kit.block(parent, kit.mat('#e46b6b'), [0.06, 0.06, 0.06], [0.2, 0.75, 0.2]);
}

function createHome(kit: SceneKit): LocationScene {
  const root = new Group();
  const props: Object3D[] = [];
  const floor = createFloor(kit, root, drawWoodFloor);
  const backWall = kit.mat('#ede3d3');
  const sideWall = kit.mat('#e3d6c2');
  const trim = kit.mat('#f7f2ea');

  const walls = prop(root, props);
  kit.block(walls, backWall, [6.2, 3, 0.2], [-0.1, -0.14, -3.1], { cast: false });
  kit.block(walls, sideWall, [0.2, 3, 6], [-3.1, -0.14, 0], { cast: false });
  kit.block(walls, trim, [6, 0.1, 0.04], [0, 0, -2.98], { cast: false });
  kit.block(walls, trim, [0.04, 0.1, 6], [-2.98, 0, 0], { cast: false });

  // Window on the side wall.
  const windowFrame = prop(root, props, -2.97, 0, -0.85);
  const view = { light: kit.pixelCanvas(40, 34), dark: kit.pixelCanvas(40, 34) };
  drawHomeWindowView(view.light.context, 40, 34, 'light');
  drawHomeWindowView(view.dark.context, 40, 34, 'dark');
  const glass = kit.own(new MeshBasicMaterial({ map: view.light.texture, toneMapped: false }));
  const glassGeometry = kit.geometry('home-window', () => new PlaneGeometry(1.3, 1.1));
  kit.mesh(windowFrame, glassGeometry, glass, [0.02, 1.7, 0], {
    rotation: [0, Math.PI / 2, 0],
    cast: false
  });
  const frame = kit.mat('#f8f5ef');
  kit.block(windowFrame, frame, [0.08, 0.07, 1.46], [0.02, 1.08, 0]);
  kit.block(windowFrame, frame, [0.06, 0.07, 1.46], [0.02, 2.25, 0]);
  kit.block(windowFrame, frame, [0.06, 1.24, 0.07], [0.02, 1.08, -0.69]);
  kit.block(windowFrame, frame, [0.06, 1.24, 0.07], [0.02, 1.08, 0.69]);
  kit.block(windowFrame, frame, [0.05, 1.12, 0.04], [0.03, 1.12, 0]);
  kit.block(windowFrame, frame, [0.22, 0.04, 1.5], [0.08, 1.06, 0]);

  const shelf = prop(root, props, -1.85, 0, -2.82);
  createBookshelf(kit, shelf);

  const poster = prop(root, props, 2.05, 1.45, -2.97);
  kit.block(poster, kit.mat('#2a2a30'), [0.66, 0.86, 0.03], [0, 0, 0], { cast: false });
  const posterArt = kit.pixelCanvas(26, 34, (context) => drawPoster(context, 26, 34));
  const posterGeometry = kit.geometry('poster', () => new PlaneGeometry(0.58, 0.78));
  kit.mesh(
    poster,
    posterGeometry,
    kit.own(new MeshLambertMaterial({ map: posterArt.texture })),
    [0, 0.43, 0.017],
    { cast: false }
  );

  const fairyLights = prop(root, props, 0, 2.55, -2.97);
  const bulbColors = ['#ffd27a', '#ff9e7a', '#ffe9a8', '#9fd3ff'] as const;
  const bulbs = bulbColors.map((color) => kit.glow(color));
  bulbs.forEach((bulb, colorIndex) => {
    for (let index = colorIndex; index < 18; index += bulbs.length) {
      const x = -2.7 + index * 0.31;
      const y = -Math.abs(Math.sin(index * 0.9)) * 0.12;
      kit.block(fairyLights, bulb, [0.045, 0.045, 0.045], [x, y, 0.02], { cast: false });
    }
  });

  const rug = prop(root, props, 0.4, 0, 0.4);
  const rugArt = kit.pixelCanvas(36, 26, (context) => drawRug(context, 36, 26));
  kit.block(
    rug,
    kit.own(new MeshLambertMaterial({ map: rugArt.texture })),
    [2.6, 0.02, 1.9],
    [0, 0, 0],
    { cast: false }
  );

  const plant = prop(root, props, 1.75, 0, -2.55);
  createPlant(kit, plant, 1.45, '#4f9a52', '#d9d3c7');

  const catTree = prop(root, props, -2.45, 0, 1.75);
  createCatTree(kit, catTree);

  // Items on the standing desk sit in inner groups that follow the desk top up and down.
  const deskItems: Group[] = [];
  const deskProp = (x: number, z: number): Group => {
    const item = group(prop(root, props, DESK_POSITION[0] + x, 1.05, DESK_POSITION[2] + z));
    deskItems.push(item);
    return item;
  };

  const lamp = deskProp(-0.58, -0.15);
  const lampMetal = kit.mat('#30343c');
  kit.block(lamp, lampMetal, [0.14, 0.02, 0.14], [0, 0, 0]);
  kit.block(lamp, lampMetal, [0.025, 0.36, 0.025], [0, 0.02, 0], { rotation: [0, 0, 0.2] });
  kit.block(lamp, lampMetal, [0.025, 0.24, 0.025], [0.1, 0.34, 0.06], { rotation: [0.9, 0, 0] });
  const shadeGeometry = kit.geometry('lamp-shade', () => new ConeGeometry(0.09, 0.12, 6, 1, true));
  kit.mesh(lamp, shadeGeometry, kit.mat('#e0a23a'), [0.1, 0.48, 0.2], { rotation: [0.7, 0, 0] });
  const lampBulb = kit.glow('#ffe6b0');
  kit.block(lamp, lampBulb, [0.05, 0.04, 0.05], [0.1, 0.42, 0.22], { cast: false });

  const mug = deskProp(0.52, -0.05);
  const mugGeometry = kit.geometry('mug', () => new CylinderGeometry(0.045, 0.045, 0.1, 6));
  kit.mesh(mug, mugGeometry, kit.mat('#4d55d7'), [0, 0.05, 0]);
  kit.block(mug, kit.mat('#4d55d7'), [0.02, 0.05, 0.03], [0.055, 0.025, 0]);
  const succulent = deskProp(0.62, -0.25);
  kit.block(succulent, kit.mat('#c46f48'), [0.1, 0.08, 0.1], [0, 0, 0]);
  kit.mesh(
    succulent,
    kit.geometry('succulent', () => new IcosahedronGeometry(0.07, 0)),
    kit.mat('#79b26a'),
    [0, 0.12, 0]
  );

  const catBed = prop(root, props, -2.35, 0, -0.5);
  const bedGeometry = kit.geometry('cat-bed', () => new CylinderGeometry(0.38, 0.4, 0.14, 8));
  const cushionGeometry = kit.geometry(
    'cat-cushion',
    () => new CylinderGeometry(0.3, 0.3, 0.06, 8)
  );
  kit.mesh(catBed, bedGeometry, kit.mat('#a7b7d8'), [0, 0.07, 0]);
  kit.mesh(catBed, cushionGeometry, kit.mat('#e8e2f2'), [0, 0.13, 0], { cast: false });

  // Desk chair, parked behind Lucian; it rolls in when he lowers the desk to sit.
  const chairPark = prop(root, props, HOME_SPOTS.chairParked.x, 0, HOME_SPOTS.chairParked.z);
  const chair = group(chairPark);
  chair.rotation.y = Math.PI;
  createOfficeChair(kit, chair, { frame: '#2b2e35', fabric: '#3b4a6b' });

  // Both cats move in room coordinates, so each lives in a prop at the room's origin.
  const [sleepyStyle, curiousStyle] = CAT_STYLES;
  const sleepy = createCat(kit, sleepyStyle);
  prop(root, props).add(sleepy.root);
  const curious = createCat(kit, curiousStyle);
  prop(root, props).add(curious.root);

  const applyTheme = (theme: WorkspaceTheme) => {
    glass.map = view[theme].texture;
    glass.needsUpdate = true;
    lampBulb.color.set(theme === 'dark' ? '#ffd9a0' : '#f3efe6');
    bulbs.forEach((bulb, index) =>
      bulb.color.set(theme === 'dark' ? (bulbColors[index] ?? '#ffd27a') : '#efe8da')
    );
  };

  return {
    id: 'home',
    root,
    floor,
    props,
    practicals: [
      {
        position: [DESK_POSITION[0] - 0.4, 1.55, DESK_POSITION[2] + 0.2],
        color: { light: '#ffe2b8', dark: '#ffb867' },
        intensity: { light: 0.4, dark: 3.1 },
        distance: 4.5
      },
      {
        position: [0, 2.4, -2.6],
        color: { light: '#ffe7c2', dark: '#ff9f6e' },
        intensity: { light: 0, dark: 1.8 },
        distance: 4
      }
    ],
    routine(time: number) {
      const { hero, deskLift } = getHomeRoutine(time);
      return { hero, deskLift };
    },
    update(time: number) {
      const frame = getHomeRoutine(time);
      for (const item of deskItems) item.position.y = -DESK_TRAVEL * frame.deskLift;
      chair.position.z = frame.chair.z - HOME_SPOTS.chairParked.z;
      chair.rotation.y = Math.PI + Math.sin(time * 0.7) * 0.04 * getSeatAmount(frame.hero);
      poseCat(sleepy, frame.sleepyCat, time);
      poseCat(curious, frame.curiousCat, time);
    },
    applyTheme,
    updateScreens() {}
  };
}

function createOfficeChair(
  kit: SceneKit,
  parent: Object3D,
  colors = { frame: '#2b2e35', fabric: '#3c4250' }
): void {
  const dark = kit.mat(colors.frame);
  const fabric = kit.mat(colors.fabric);
  for (let index = 0; index < 5; index += 1) {
    const leg = kit.block(parent, dark, [0.05, 0.04, 0.3], [0, 0.03, 0]);
    leg.rotation.y = (index / 5) * Math.PI * 2;
    leg.translateZ(0.13);
  }
  kit.block(parent, dark, [0.05, 0.36, 0.05], [0, 0.06, 0]);
  kit.block(parent, fabric, [0.48, 0.07, 0.46], [0, 0.42, 0.02]);
  kit.block(parent, fabric, [0.44, 0.52, 0.07], [0, 0.55, -0.22], { rotation: [-0.1, 0, 0] });
}

/** Centre of the radar test bench, against the left-hand wall. */
const LAB_BENCH_POSITION: Vec3 = [-2.66, 0, 1.0];

interface HardwareLab {
  update(frame: LabFrame, time: number): void;
}

/**
 * Radar hardware test bench. The unit under test sits on an ESD mat, powered by a bench supply
 * and fed a simulated echo by an RF signal generator, both on a wall shelf; a monitor shows the
 * radar's display. Local +x faces the room, where Lucian stands.
 */
function createHardwareLab(kit: SceneKit, parent: Group): HardwareLab {
  const surface = 0.928;
  const steel = kit.mat('#5b616c');
  const worktop = kit.mat('#c9ced6');
  const casing = kit.mat('#3a3e47');
  const screenOf = (canvas: PixelCanvas) =>
    kit.own(new MeshBasicMaterial({ map: canvas.texture, toneMapped: false }));
  /** A flat display on the +x face of an instrument. */
  const display = (
    target: Object3D,
    canvas: PixelCanvas,
    key: string,
    size: readonly [number, number],
    at: Vec3
  ) =>
    kit.mesh(
      target,
      kit.geometry(key, () => new PlaneGeometry(...size)),
      screenOf(canvas),
      at,
      {
        rotation: [0, Math.PI / 2, 0],
        cast: false,
        receive: false
      }
    );

  // Steel lab bench with an ESD mat, a lower shelf, and spare hardware underneath.
  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.8, 0.8]) kit.block(parent, steel, [0.05, 0.87, 0.05], [x, 0, z]);
  }
  kit.block(parent, worktop, [0.62, 0.05, 1.7], [0, 0.87, 0]);
  kit.block(parent, kit.mat('#3f6e86'), [0.5, 0.008, 1.5], [0.02, 0.92, 0], { cast: false });
  kit.block(parent, kit.mat('#9aa1ad'), [0.56, 0.03, 1.6], [0, 0.18, 0]);
  kit.block(parent, casing, [0.3, 0.18, 0.4], [0, 0.21, -0.4]);
  kit.block(parent, kit.mat('#b08a5a'), [0.3, 0.24, 0.32], [0, 0.21, 0.4]);

  // Wall shelf on two uprights for the instruments.
  for (const z of [-0.78, 0.78]) kit.block(parent, steel, [0.04, 1.0, 0.04], [-0.27, 0.92, z]);
  kit.block(parent, worktop, [0.26, 0.04, 1.6], [-0.17, 1.36, 0]);
  const shelfTop = 1.4;

  // Bench power supply, wired to the radar with red and black leads.
  const supply = group(parent, -0.17, shelfTop, -0.45);
  kit.block(supply, kit.mat('#5f6b7a'), [0.22, 0.16, 0.28], [0, 0, 0]);
  const supplyScreen = kit.pixelCanvas(POWER_SUPPLY_TEXTURE.width, POWER_SUPPLY_TEXTURE.height);
  display(supply, supplyScreen, 'supply-screen', [0.14, 0.08], [0.111, 0.1, -0.04]);
  const supplyLight = kit.glow('#3b2f1a');
  kit.block(supply, supplyLight, [0.01, 0.02, 0.02], [0.112, 0.03, -0.1], { cast: false });
  kit.block(supply, kit.mat('#d0452f'), [0.02, 0.025, 0.025], [0.115, 0.05, 0.07]);
  kit.block(supply, kit.mat('#1f2226'), [0.02, 0.025, 0.025], [0.115, 0.05, 0.11]);

  // RF signal generator injecting a simulated target echo over a blue coax cable.
  const generator = group(parent, -0.17, shelfTop, 0.12);
  kit.block(generator, kit.mat('#e3e6eb'), [0.24, 0.15, 0.42], [0, 0, 0]);
  const generatorScreen = kit.pixelCanvas(
    SIGNAL_GENERATOR_TEXTURE.width,
    SIGNAL_GENERATOR_TEXTURE.height
  );
  display(generator, generatorScreen, 'generator-screen', [0.16, 0.075], [0.121, 0.08, -0.09]);
  kit.mesh(
    generator,
    kit.geometry('generator-knob', () => new CylinderGeometry(0.03, 0.03, 0.02, 8)),
    casing,
    [0.13, 0.08, 0.1],
    { rotation: [0, 0, Math.PI / 2] }
  );
  const rfLight = kit.glow('#3b2f1a');
  kit.block(generator, rfLight, [0.01, 0.02, 0.025], [0.122, 0.02, 0.15], { cast: false });

  // The radar unit under test: a finned housing with a patch-array antenna facing the room.
  const radar = group(parent, -0.04, surface, -0.1);
  kit.block(radar, kit.mat('#6b7280'), [0.3, 0.14, 0.34], [0, 0, 0]);
  for (let fin = 0; fin < 5; fin += 1) {
    kit.block(radar, kit.mat('#4b515c'), [0.26, 0.04, 0.014], [-0.01, 0.14, -0.13 + fin * 0.065]);
  }
  const radarLight = kit.glow('#3b2f1a');
  kit.block(radar, radarLight, [0.01, 0.025, 0.025], [0.151, 0.08, 0.12], { cast: false });
  const antenna = group(radar, 0.1, 0.14, 0);
  antenna.rotation.z = 0.2;
  kit.block(antenna, kit.mat('#e9e4d6'), [0.035, 0.3, 0.32], [0, 0, 0]);
  const array = kit.pixelCanvas(12, 12, (context) => drawAntennaArray(context, 12, 12));
  kit.mesh(
    antenna,
    kit.geometry('antenna-array', () => new PlaneGeometry(0.29, 0.27)),
    kit.own(new MeshLambertMaterial({ map: array.texture })),
    [0.019, 0.15, 0],
    { rotation: [0, Math.PI / 2, 0], cast: false }
  );

  // Leads from the shelf down to the radar.
  for (const [z, color] of [
    [-0.34, '#d0452f'],
    [-0.31, '#1f2226'],
    [0.06, '#3a62d9']
  ] as const) {
    const cable = kit.mat(color);
    kit.block(parent, cable, [0.014, shelfTop - surface, 0.014], [-0.03, surface, z], {
      cast: false
    });
    const toRadar = z < 0 ? -0.27 - z : 0.07 - z;
    kit.block(
      parent,
      cable,
      [0.014, 0.014, Math.abs(toRadar) + 0.02],
      [-0.03, surface, z + toRadar / 2],
      {
        cast: false
      }
    );
  }

  // Monitor showing the radar's display, turned a little towards the room, and a keyboard.
  const monitor = group(parent, -0.12, surface, 0.52);
  monitor.rotation.y = -0.3;
  kit.block(monitor, casing, [0.14, 0.02, 0.16], [0, 0, 0]);
  kit.block(monitor, casing, [0.03, 0.18, 0.04], [-0.02, 0.02, 0]);
  kit.centered(monitor, casing, [0.03, 0.3, 0.46], [0, 0.32, 0]);
  const consoleScreen = kit.pixelCanvas(RADAR_CONSOLE_TEXTURE.width, RADAR_CONSOLE_TEXTURE.height);
  display(monitor, consoleScreen, 'radar-console', [0.42, 0.27], [0.016, 0.32, 0]);
  const keyboard = group(parent, 0.14, surface, 0.5);
  keyboard.rotation.y = -0.3;
  kit.block(keyboard, casing, [0.13, 0.02, 0.34], [0, 0, 0]);
  kit.block(parent, kit.mat('#e0b34a'), [0.1, 0.03, 0.15], [0.16, surface, -0.55]);

  let keys = { supply: '', generator: '', console: '' };
  return {
    update(frame: LabFrame, time: number) {
      const supplyKey = `${frame.volts.toFixed(1)}:${frame.amps.toFixed(2)}`;
      if (supplyKey !== keys.supply) {
        drawPowerSupply(supplyScreen.context, frame.volts, frame.amps);
        supplyScreen.texture.needsUpdate = true;
      }
      const generatorKey = String(frame.rf);
      if (generatorKey !== keys.generator) {
        drawSignalGenerator(generatorScreen.context, frame.rf);
        generatorScreen.texture.needsUpdate = true;
      }
      const powered = frame.volts > 0;
      const consoleKey = powered
        ? `${frame.target}:${frame.status}:${Math.floor(time * 12)}`
        : 'off';
      if (consoleKey !== keys.console) {
        drawRadarConsole(
          consoleScreen.context,
          { powered, target: frame.target, status: frame.status },
          time
        );
        consoleScreen.texture.needsUpdate = true;
      }
      keys = { supply: supplyKey, generator: generatorKey, console: consoleKey };

      supplyLight.color.set(powered ? '#6ee7a8' : '#3b2f1a');
      rfLight.color.set(frame.rf ? '#ffb84d' : '#3b2f1a');
      const blink = Math.floor(time * 3) % 2 === 0;
      radarLight.color.set(
        frame.status === 'pass'
          ? '#6ee7a8'
          : frame.status === 'testing' && blink
            ? '#ffb84d'
            : '#3b2f1a'
      );
    }
  };
}

function createOffice(kit: SceneKit): LocationScene {
  const root = new Group();
  const props: Object3D[] = [];
  const floor = createFloor(kit, root, drawCarpet);
  const wall = kit.mat('#e3e6eb');
  const mullion = kit.mat('#4a505b');

  const walls = prop(root, props);
  kit.block(walls, wall, [6.2, 0.86, 0.2], [-0.1, -0.14, -3.1], { cast: false });
  kit.block(walls, wall, [6.2, 0.3, 0.2], [-0.1, 2.56, -3.1], { cast: false });
  kit.block(walls, wall, [0.2, 3, 6], [-3.1, -0.14, 0], { cast: false });
  kit.block(walls, kit.mat('#c9ced6'), [6, 0.1, 0.04], [0, 0, -2.98], { cast: false });

  // Window band with a pixel skyline behind it.
  const windows = prop(root, props, 0, 0, -3.02);
  const skyline = { light: kit.pixelCanvas(96, 30), dark: kit.pixelCanvas(96, 30) };
  drawSkyline(skyline.light.context, 96, 30, 'light');
  drawSkyline(skyline.dark.context, 96, 30, 'dark');
  const glass = kit.own(new MeshBasicMaterial({ map: skyline.light.texture, toneMapped: false }));
  const glassGeometry = kit.geometry('office-window', () => new PlaneGeometry(6, 1.84));
  kit.mesh(windows, glassGeometry, glass, [-0.1, 1.64, -0.04], { cast: false, receive: false });
  for (let x = -3; x <= 2.9; x += 1.2) {
    kit.block(windows, mullion, [0.06, 1.84, 0.08], [x, 0.72, 0], { cast: false });
  }
  kit.block(windows, mullion, [6.1, 0.05, 0.1], [-0.1, 0.7, 0], { cast: false });
  kit.block(windows, mullion, [6.1, 0.05, 0.1], [-0.1, 2.54, 0], { cast: false });

  // Radar hardware test bench on the side wall, below the clock.
  const lab = createHardwareLab(
    kit,
    prop(root, props, LAB_BENCH_POSITION[0], 0, LAB_BENCH_POSITION[2])
  );

  const clock = prop(root, props, -2.97, 2.25, -0.2);
  const clockGeometry = kit.geometry('clock', () => new CylinderGeometry(0.18, 0.18, 0.04, 8));
  kit.mesh(clock, clockGeometry, kit.mat('#f7f7f4'), [0.02, 0, 0], {
    rotation: [0, 0, Math.PI / 2]
  });
  kit.block(clock, kit.mat('#2a2d33'), [0.01, 0.09, 0.02], [0.045, 0, 0], {
    cast: false,
    rotation: [1.1, 0, 0]
  });
  const minuteHand = group(clock, 0.048, 0, 0);
  kit.block(minuteHand, kit.mat('#2a2d33'), [0.01, 0.14, 0.015], [0, 0, 0], { cast: false });

  // Colleague's desk against the side wall.
  const pod = prop(root, props, -2.42, 0, -1.25);
  const desk = kit.mat('#e8e4dc');
  const legs = kit.mat('#5b616c');
  kit.block(pod, desk, [0.72, 0.04, 1.3], [0, 0.72, 0]);
  for (const z of [-0.58, 0.58]) kit.block(pod, legs, [0.6, 0.72, 0.04], [0, 0, z]);
  kit.block(pod, legs, [0.18, 0.02, 0.12], [-0.18, 0.76, 0]);
  kit.block(pod, legs, [0.04, 0.2, 0.04], [-0.2, 0.78, 0]);
  kit.centered(pod, legs, [0.03, 0.34, 0.6], [-0.2, 1.1, 0]);
  const colleagueScreen = kit.pixelCanvas(LAPTOP_TEXTURE.width, LAPTOP_TEXTURE.height);
  const colleagueScreenMaterial = kit.own(
    new MeshBasicMaterial({ map: colleagueScreen.texture, toneMapped: false })
  );
  const colleagueScreenGeometry = kit.geometry(
    'colleague-screen',
    () => new PlaneGeometry(0.56, 0.3)
  );
  kit.mesh(pod, colleagueScreenGeometry, colleagueScreenMaterial, [-0.18, 1.1, 0], {
    rotation: [0, Math.PI / 2, 0],
    cast: false
  });
  kit.block(pod, kit.mat('#3a3e47'), [0.14, 0.02, 0.4], [0.1, 0.76, 0]);
  const chair = group(pod, 0.62, 0, 0);
  chair.rotation.y = -Math.PI / 2;
  createOfficeChair(kit, chair);
  const colleague = createPerson(kit, COLLEAGUE_STYLE, 'seated');
  colleague.root.position.set(0.66, -0.02, 0);
  colleague.root.rotation.y = -Math.PI / 2;
  colleague.arms.forEach(({ shoulder, elbow }) => {
    shoulder.rotation.x = -0.5;
    elbow.rotation.x = -1.0;
  });
  pod.add(colleague.root);

  const laptop = prop(root, props, DESK_POSITION[0] - 0.5, 1.05, DESK_POSITION[2] + 0.05);
  laptop.rotation.y = 0.45;
  const shell = kit.mat('#c4c8cf');
  kit.block(laptop, shell, [0.34, 0.015, 0.23], [0, 0, 0]);
  const lid = group(laptop, 0, 0.015, -0.11);
  lid.rotation.x = -0.28;
  kit.block(lid, shell, [0.34, 0.22, 0.012], [0, 0, 0]);
  const laptopScreen = kit.pixelCanvas(LAPTOP_TEXTURE.width, LAPTOP_TEXTURE.height);
  const laptopMaterial = kit.own(
    new MeshBasicMaterial({ map: laptopScreen.texture, toneMapped: false })
  );
  const laptopGeometry = kit.geometry('laptop-screen', () => new PlaneGeometry(0.31, 0.19));
  kit.mesh(lid, laptopGeometry, laptopMaterial, [0, 0.11, 0.007], { cast: false });

  const cup = prop(root, props, DESK_POSITION[0] + 0.55, 1.05, DESK_POSITION[2] - 0.12);
  const cupGeometry = kit.geometry('paper-cup', () => new CylinderGeometry(0.05, 0.038, 0.13, 6));
  kit.mesh(cup, cupGeometry, kit.mat('#f4efe6'), [0, 0.065, 0]);
  kit.mesh(
    cup,
    kit.geometry('cup-sleeve', () => new CylinderGeometry(0.048, 0.043, 0.05, 6)),
    kit.mat('#9a6a45'),
    [0, 0.06, 0]
  );
  kit.mesh(
    cup,
    kit.geometry('cup-lid', () => new CylinderGeometry(0.052, 0.052, 0.015, 6)),
    kit.mat('#2a2d33'),
    [0, 0.135, 0]
  );
  const notebook = prop(root, props, DESK_POSITION[0] + 0.45, 1.05, DESK_POSITION[2] + 0.12);
  notebook.rotation.y = -0.25;
  kit.block(notebook, kit.mat('#2f3a52'), [0.18, 0.02, 0.24], [0, 0, 0]);
  kit.block(notebook, kit.mat('#e0b34a'), [0.02, 0.022, 0.24], [0.06, 0, 0], { cast: false });

  const plant = prop(root, props, 1.7, 0, -2.6);
  createPlant(kit, plant, 1.2, '#5a9e5a', '#3e434d');

  const cooler = prop(root, props, 2.55, 0, -2.55);
  kit.block(cooler, kit.mat('#eef0f3'), [0.34, 0.95, 0.34], [0, 0, 0]);
  kit.block(cooler, kit.mat('#5b6270'), [0.2, 0.08, 0.04], [0, 0.62, 0.17]);
  const bottleGeometry = kit.geometry(
    'cooler-bottle',
    () => new CylinderGeometry(0.14, 0.14, 0.42, 8)
  );
  kit.mesh(cooler, bottleGeometry, kit.mat('#8cc8ef'), [0, 1.16, 0]);

  const cabinet = prop(root, props, 2.5, 0, -1.25);
  kit.block(cabinet, kit.mat('#c9ced6'), [0.5, 0.68, 0.9], [0, 0, 0]);
  for (const z of [-0.22, 0.22]) {
    kit.block(cabinet, kit.mat('#9aa1ad'), [0.02, 0.02, 0.16], [-0.26, 0.5, z], { cast: false });
  }
  kit.block(cabinet, kit.mat('#2f3a52'), [0.26, 0.06, 0.34], [0, 0.68, 0.12]);
  kit.block(cabinet, kit.mat('#e9e4d6'), [0.24, 0.05, 0.32], [0, 0.74, 0.12], {
    rotation: [0, 0.2, 0]
  });

  const meeting = prop(root, props, 0.9, 0, 1.35);
  const tableTop = kit.geometry('meeting-top', () => new CylinderGeometry(0.5, 0.5, 0.05, 8));
  const tableStem = kit.geometry('meeting-stem', () => new CylinderGeometry(0.05, 0.05, 0.7, 6));
  const stoolTop = kit.geometry('stool-top', () => new CylinderGeometry(0.17, 0.17, 0.06, 8));
  kit.mesh(meeting, tableTop, kit.mat('#e8e4dc'), [0, 0.74, 0]);
  kit.mesh(meeting, tableStem, kit.mat('#5b616c'), [0, 0.37, 0]);
  kit.block(meeting, kit.mat('#5b616c'), [0.4, 0.03, 0.4], [0, 0, 0]);
  // The near stool, facing the room, is where Lucian sits down for lunch.
  for (const [x, z, color] of [
    [-0.72, 0.1, '#e0b34a'],
    [0.55, 0.5, '#4d55d7'],
    [0, -0.75, '#3d8f7a']
  ] as const) {
    kit.mesh(meeting, stoolTop, kit.mat(color), [x, 0.46, z]);
    kit.mesh(meeting, tableStem, kit.mat('#5b616c'), [x, 0.22, z]).scale.y = 0.62;
  }
  kit.block(meeting, kit.mat('#f4efe6'), [0.2, 0.01, 0.28], [-0.12, 0.765, 0.05], {
    rotation: [0, 0.4, 0],
    cast: false
  });
  kit.mesh(
    meeting,
    kit.geometry('paper-cup', () => new CylinderGeometry(0.05, 0.038, 0.13, 6)),
    kit.mat('#f4efe6'),
    [0.18, 0.83, -0.12]
  );
  // Lunch: a salad bowl in front of the lunch stool.
  kit.mesh(
    meeting,
    kit.geometry('lunch-bowl', () => new CylinderGeometry(0.1, 0.065, 0.07, 8)),
    kit.mat('#f4efe6'),
    [-0.02, 0.8, -0.3]
  );
  kit.mesh(
    meeting,
    kit.geometry('lunch-salad', () => new CylinderGeometry(0.085, 0.085, 0.02, 8)),
    kit.mat('#7fb069'),
    [-0.02, 0.83, -0.3],
    { cast: false }
  );
  for (const [x, z] of [
    [-0.05, -0.32],
    [0.02, -0.27]
  ] as const) {
    kit.block(meeting, kit.mat('#e4572e'), [0.03, 0.02, 0.03], [x, 0.835, z], { cast: false });
  }
  const tinyPlant = group(meeting, 0.05, 0.765, 0.22);
  tinyPlant.scale.setScalar(0.4);
  createPlant(kit, tinyPlant, 0.95, '#6aa85f', '#e2ddd3');

  const pendants = prop(root, props);
  const shades: MeshBasicMaterial[] = [];
  for (const [x, z] of [[-2.1, -1.25]] as const) {
    kit.block(pendants, kit.mat('#3a3e47'), [0.015, 0.5, 0.015], [x, 2.55, z], { cast: false });
    const shadeGeometry = kit.geometry('pendant', () => new ConeGeometry(0.22, 0.2, 8, 1, true));
    kit.mesh(pendants, shadeGeometry, kit.mat('#2b2e35'), [x, 2.47, z], { cast: false });
    const bulb = kit.glow('#fff4dc');
    shades.push(bulb);
    kit.block(pendants, bulb, [0.08, 0.05, 0.08], [x, 2.35, z], { cast: false });
  }

  return {
    id: 'office',
    root,
    floor,
    props,
    practicals: [
      {
        position: [-2.1, 2.2, -1.25],
        color: { light: '#fff1d9', dark: '#ffe2b0' },
        intensity: { light: 0.6, dark: 3.4 },
        distance: 4.5
      },
      {
        position: [1.1, 2.6, -0.6],
        color: { light: '#fff1d9', dark: '#ffe2b0' },
        intensity: { light: 0.4, dark: 3.2 },
        distance: 5
      }
    ],
    routine(time: number) {
      const { hero, deskLift } = getOfficeRoutine(time);
      return { hero, deskLift };
    },
    update(time: number) {
      animatePerson(colleague, time, 2.1);
      minuteHand.rotation.x = -(time / 60) * Math.PI * 2;
      lab.update(getOfficeRoutine(time).lab, time);
    },
    applyTheme(theme: WorkspaceTheme) {
      glass.map = skyline[theme].texture;
      glass.needsUpdate = true;
      for (const shade of shades) shade.color.set(theme === 'dark' ? '#ffe6b8' : '#f0ede6');
    },
    updateScreens(frame: ScreenFrame) {
      drawLaptopScreen(laptopScreen.context, frame);
      laptopScreen.texture.needsUpdate = true;
      drawLaptopScreen(colleagueScreen.context, { ...frame, phase: 'passed', testsReported: 8 });
      colleagueScreen.texture.needsUpdate = true;
    }
  };
}

export function createLocation(kit: SceneKit, location: WorkspaceLocation): LocationScene {
  return location === 'home' ? createHome(kit) : createOffice(kit);
}
