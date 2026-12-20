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
  drawCarpet,
  drawHomeWindowView,
  drawLaptopScreen,
  drawMonitorScreen,
  drawPoster,
  drawRug,
  drawSkyline,
  drawWhiteboard,
  drawWoodFloor
} from './textures';
import {
  HOME_CAT_ROUTE,
  createSeededRandom,
  getPatrolPose,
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
}

export interface PersonRig {
  root: Group;
  torso: Mesh;
  head: Group;
  arms: [ArmRig, ArmRig];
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
  const hipY = pose === 'standing' ? 0.92 : 0.5;

  for (const side of [-1, 1] as const) {
    const hip = group(root, side * 0.11, hipY, 0);
    kit.centered(hip, bottom, [0.16, 0.46, 0.18], [0, -0.23, 0]);
    const knee = group(hip, 0, -0.46, 0);
    kit.centered(knee, bottom, [0.15, 0.38, 0.16], [0, -0.19, 0]);
    kit.centered(knee, shoes, [0.15, 0.08, 0.27], [0, -0.42, 0.05]);
    if (pose === 'seated') {
      hip.rotation.x = -Math.PI / 2;
      knee.rotation.x = Math.PI / 2;
    }
  }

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
    shoulder.rotation.set(-0.42, 0, -side * 0.16);
    elbow.rotation.set(-1.1, 0, side * 0.12);
    return { shoulder, elbow };
  }) as [ArmRig, ArmRig];

  return { root, torso, head, arms, top, bottom, pose };
}

/**
 * Typing animation: short bursts of keystrokes separated by pauses, a slow breath, and an
 * occasional glance sideways (towards the cats at home).
 */
export function animatePerson(rig: PersonRig, time: number, seed: number, glance = 0): void {
  const burst = Math.max(0, Math.sin(time * 0.85 + seed)) ** 0.5;
  rig.arms.forEach(({ shoulder, elbow }, index) => {
    const phase = seed * 3 + index * 1.7;
    const tap = Math.sin(time * 17 + phase) * Math.sin(time * 5.3 + phase * 2);
    elbow.rotation.x = -1.1 + tap * 0.09 * burst;
    shoulder.rotation.x = -0.42 + Math.sin(time * 1.3 + phase) * 0.015;
  });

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
/* Cats                                                                                          */
/* -------------------------------------------------------------------------------------------- */

export interface CatStyle {
  coat: string;
  stripes: string | null;
  belly: string;
  ears: string;
  eyes: string;
}

/** The two cats. Adjust colours here to match the real ones. */
export const CAT_STYLES: readonly [CatStyle, CatStyle] = [
  { coat: '#e39a4e', stripes: '#b96a2c', belly: '#f6dcb8', ears: '#f2a3a0', eyes: '#7bb84a' },
  { coat: '#6f7480', stripes: '#4e525c', belly: '#e9e9ea', ears: '#e9a0a8', eyes: '#e3c247' }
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
  const coat = kit.mat(style.coat);
  const belly = kit.mat(style.belly);

  const body = group(root, 0, 0.15, -0.16);
  kit.centered(body, coat, [0.22, 0.19, 0.48], [0, 0.095, 0.16]);
  kit.centered(body, belly, [0.16, 0.04, 0.3], [0, 0.0, 0.2], { cast: false });
  if (style.stripes) {
    const stripes = kit.mat(style.stripes);
    for (const z of [0.0, 0.1, 0.2]) {
      kit.centered(body, stripes, [0.226, 0.06, 0.045], [0, 0.17, z]);
    }
  }

  const makeLeg = (x: number, z: number): Group => {
    const leg = group(body, x, 0.02, z);
    kit.centered(leg, coat, [0.065, 0.16, 0.065], [0, -0.08, 0]);
    kit.centered(leg, belly, [0.07, 0.03, 0.08], [0, -0.155, 0.01], { cast: false });
    return leg;
  };
  const frontLegs = [makeLeg(-0.07, 0.32), makeLeg(0.07, 0.32)];
  const backLegs = [makeLeg(-0.07, 0.02), makeLeg(0.07, 0.02)];

  const head = group(body, 0, 0.2, 0.42);
  kit.centered(head, coat, [0.21, 0.18, 0.18], [0, 0.04, 0.04]);
  kit.centered(head, belly, [0.11, 0.06, 0.05], [0, -0.01, 0.14]);
  kit.centered(head, kit.mat('#e58b95'), [0.03, 0.02, 0.012], [0, 0.025, 0.166], { cast: false });
  const eyeMaterial = kit.mat(style.eyes);
  const eyes = [-0.052, 0.052].map((x) =>
    kit.centered(head, eyeMaterial, [0.036, 0.032, 0.01], [x, 0.07, 0.132], { cast: false })
  );
  const earGeometry = kit.geometry('cat-ear', () => new ConeGeometry(0.055, 0.09, 4));
  for (const x of [-0.062, 0.062]) {
    kit.mesh(head, earGeometry, coat, [x, 0.17, 0.02], { rotation: [0, Math.PI / 4, 0] });
    kit
      .mesh(head, earGeometry, kit.mat(style.ears), [x, 0.155, 0.034], {
        rotation: [0, Math.PI / 4, 0],
        cast: false
      })
      .scale.setScalar(0.6);
  }

  const tail: Group[] = [];
  let parent: Object3D = group(body, 0, 0.13, -0.08);
  for (let index = 0; index < 5; index += 1) {
    const segment = group(parent, 0, 0, index === 0 ? 0 : -0.085);
    kit.centered(
      segment,
      index === 4 && style.stripes ? kit.mat(style.stripes) : coat,
      [0.05, 0.05, 0.09],
      [0, 0, -0.04]
    );
    tail.push(segment);
    parent = segment;
  }

  return { root, body, head, eyes, tail, frontLegs, backLegs };
}

function resetCat(rig: CatRig): void {
  rig.root.position.y = 0;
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

export function poseSleepingCat(rig: CatRig, time: number): void {
  resetCat(rig);
  rig.root.position.y = -0.135;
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
}

export function poseActiveCat(rig: CatRig, time: number): void {
  resetCat(rig);
  const pose = getPatrolPose(time, HOME_CAT_ROUTE);
  rig.root.position.x = pose.x;
  rig.root.position.z = pose.z;
  rig.root.rotation.y = pose.heading;

  if (pose.state === 'walk') {
    const stride = pose.stateTime * 9.5;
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
    return;
  }

  // Sitting: front lifted, haunches folded, tail swishing, head turning to the room.
  const settle = Math.min(1, pose.stateTime / 0.35);
  rig.body.position.y = 0.15 - 0.07 * settle;
  rig.body.rotation.x = -0.62 * settle;
  rig.frontLegs.forEach((leg) => {
    leg.rotation.x = 0.62 * settle;
    leg.scale.y = 1 + 1.25 * settle;
  });
  rig.backLegs.forEach((leg) => {
    leg.rotation.x = -1.3 * settle;
    leg.scale.y = 1 - 0.2 * settle;
  });
  rig.head.rotation.x = 0.55 * settle;
  rig.head.rotation.y = Math.sin(pose.stateTime * 0.8) * 0.55 * settle;
  rig.tail.forEach((segment, index) => {
    segment.rotation.x = index === 0 ? 1.35 * settle : 0.05;
    segment.rotation.y = Math.sin(pose.stateTime * 2.4 - index * 0.7) * 0.32;
  });
  const blink = pose.stateTime % 3.4 > 3.25;
  for (const eye of rig.eyes) eye.scale.y = blink ? 0.2 : 1;
}

/* -------------------------------------------------------------------------------------------- */
/* Shared workstation                                                                            */
/* -------------------------------------------------------------------------------------------- */

export const DESK_POSITION: Vec3 = [0.3, 0, -2.35];
export const HERO_POSITION: Vec3 = [0.28, 0, -1.6];

export interface Workstation {
  root: Group;
  screen: PixelCanvas;
  screenGlow: Vec3;
  updateScreen(frame: ScreenFrame): void;
}

export function createWorkstation(kit: SceneKit): Workstation {
  const root = new Group();
  root.position.set(...DESK_POSITION);
  const frame = kit.mat('#2c2f36');
  const top = kit.mat('#d9c3a0');
  const column = kit.mat('#bfc3ca');

  // Electric standing desk: feet, telescoping columns, crossbar, and top.
  for (const x of [-0.6, 0.6]) {
    kit.block(root, frame, [0.08, 0.05, 0.66], [x, 0, 0]);
    kit.block(root, frame, [0.11, 0.55, 0.09], [x, 0.05, -0.05]);
    kit.block(root, column, [0.085, 0.42, 0.07], [x, 0.58, -0.05]);
  }
  kit.block(root, frame, [1.24, 0.05, 0.06], [0, 0.9, -0.05]);
  kit.block(root, top, [1.5, 0.05, 0.75], [0, 1.0, 0]);
  const panel = kit.block(root, frame, [0.14, 0.03, 0.05], [0.55, 0.965, 0.33]);
  panel.castShadow = false;
  kit.block(root, kit.glow('#6ee7a8'), [0.05, 0.012, 0.012], [0.53, 0.975, 0.356], { cast: false });

  // Monitor on a single stand.
  kit.block(root, frame, [0.28, 0.02, 0.18], [0, 1.05, -0.2]);
  kit.block(root, frame, [0.05, 0.28, 0.04], [0, 1.07, -0.24]);
  kit.centered(root, frame, [0.92, 0.54, 0.04], [0, 1.47, -0.2]);
  const screen = kit.pixelCanvas(MONITOR_TEXTURE.width, MONITOR_TEXTURE.height);
  const screenMaterial = kit.own(new MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  const screenGeometry = kit.geometry('monitor-screen', () => new PlaneGeometry(0.86, 0.48));
  kit.mesh(root, screenGeometry, screenMaterial, [0, 1.47, -0.177], {
    cast: false,
    receive: false
  });

  // Keyboard with a row of key caps, and a mouse.
  kit.block(root, kit.mat('#3a3e47'), [0.46, 0.022, 0.15], [-0.04, 1.05, 0.25]);
  const keys = kit.mat('#596070');
  for (let row = 0; row < 3; row += 1) {
    kit.block(root, keys, [0.42, 0.01, 0.025], [-0.04, 1.072, 0.2 + row * 0.04], { cast: false });
  }
  kit.block(root, kit.mat('#3a3e47'), [0.06, 0.025, 0.1], [0.32, 1.05, 0.27]);
  kit.block(root, kit.mat('#2f3a52'), [0.7, 0.004, 0.3], [0.06, 1.05, 0.24], { cast: false });

  const updateScreen = (state: ScreenFrame) => {
    drawMonitorScreen(screen.context, state);
    screen.texture.needsUpdate = true;
  };
  updateScreen(getScreenFrame(0));

  return {
    root,
    screen,
    screenGlow: [DESK_POSITION[0], 1.5, DESK_POSITION[2] + 0.35],
    updateScreen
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

export interface LocationScene {
  id: WorkspaceLocation;
  root: Group;
  floor: Object3D;
  /** Props in build order; each animates individually during a location change. */
  props: Object3D[];
  practicals: PracticalLight[];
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

  const lamp = prop(root, props, DESK_POSITION[0] - 0.58, 1.05, DESK_POSITION[2] - 0.15);
  const lampMetal = kit.mat('#30343c');
  kit.block(lamp, lampMetal, [0.14, 0.02, 0.14], [0, 0, 0]);
  kit.block(lamp, lampMetal, [0.025, 0.36, 0.025], [0, 0.02, 0], { rotation: [0, 0, 0.2] });
  kit.block(lamp, lampMetal, [0.025, 0.24, 0.025], [0.1, 0.34, 0.06], { rotation: [0.9, 0, 0] });
  const shadeGeometry = kit.geometry('lamp-shade', () => new ConeGeometry(0.09, 0.12, 6, 1, true));
  kit.mesh(lamp, shadeGeometry, kit.mat('#e0a23a'), [0.1, 0.48, 0.2], { rotation: [0.7, 0, 0] });
  const lampBulb = kit.glow('#ffe6b0');
  kit.block(lamp, lampBulb, [0.05, 0.04, 0.05], [0.1, 0.42, 0.22], { cast: false });

  const mug = prop(root, props, DESK_POSITION[0] + 0.52, 1.05, DESK_POSITION[2] - 0.05);
  const mugGeometry = kit.geometry('mug', () => new CylinderGeometry(0.045, 0.045, 0.1, 6));
  kit.mesh(mug, mugGeometry, kit.mat('#4d55d7'), [0, 0.05, 0]);
  kit.block(mug, kit.mat('#4d55d7'), [0.02, 0.05, 0.03], [0.055, 0.025, 0]);
  const succulent = prop(root, props, DESK_POSITION[0] + 0.62, 1.05, DESK_POSITION[2] - 0.25);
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

  const [sleepyStyle, curiousStyle] = CAT_STYLES;
  const sleepy = createCat(kit, sleepyStyle);
  sleepy.root.position.set(0, 0.29, 0.02);
  sleepy.root.rotation.y = 2.3;
  catBed.add(sleepy.root);

  const curious = createCat(kit, curiousStyle);
  const curiousHolder = prop(root, props);
  curiousHolder.add(curious.root);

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
    update(time: number) {
      poseSleepingCat(sleepy, time);
      poseActiveCat(curious, time + 3);
    },
    applyTheme,
    updateScreens() {}
  };
}

function createOfficeChair(kit: SceneKit, parent: Object3D): void {
  const dark = kit.mat('#2b2e35');
  const fabric = kit.mat('#3c4250');
  for (let index = 0; index < 5; index += 1) {
    const leg = kit.block(parent, dark, [0.05, 0.04, 0.3], [0, 0.03, 0]);
    leg.rotation.y = (index / 5) * Math.PI * 2;
    leg.translateZ(0.13);
  }
  kit.block(parent, dark, [0.05, 0.36, 0.05], [0, 0.06, 0]);
  kit.block(parent, fabric, [0.48, 0.07, 0.46], [0, 0.42, 0.02]);
  kit.block(parent, fabric, [0.44, 0.52, 0.07], [0, 0.55, -0.22], { rotation: [-0.1, 0, 0] });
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

  // Whiteboard and clock on the side wall.
  const board = prop(root, props, -2.97, 0, 1.05);
  kit.block(board, kit.mat('#b8bec8'), [0.04, 1.06, 1.76], [0.01, 0.98, 0], { cast: false });
  const boardArt = kit.pixelCanvas(96, 56, (context) => drawWhiteboard(context, 96, 56));
  const boardGeometry = kit.geometry('whiteboard', () => new PlaneGeometry(1.68, 0.98));
  kit.mesh(
    board,
    boardGeometry,
    kit.own(new MeshLambertMaterial({ map: boardArt.texture })),
    [0.035, 1.51, 0],
    { rotation: [0, Math.PI / 2, 0], cast: false }
  );
  kit.block(board, kit.mat('#9aa1ad'), [0.1, 0.03, 1.5], [0.06, 0.96, 0]);
  kit.block(board, kit.mat('#d0452f'), [0.03, 0.025, 0.12], [0.08, 0.99, 0.3]);
  kit.block(board, kit.mat('#3a62d9'), [0.03, 0.025, 0.12], [0.08, 0.99, 0.48]);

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
  for (const [x, z, color] of [
    [-0.72, 0.1, '#e0b34a'],
    [0.55, 0.5, '#4d55d7'],
    [0.2, -0.75, '#3d8f7a']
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
    update(time: number) {
      animatePerson(colleague, time, 2.1);
      minuteHand.rotation.x = -(time / 60) * Math.PI * 2;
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
