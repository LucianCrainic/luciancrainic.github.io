/**
 * Lazily loaded three.js renderer for the homepage workspace scene.
 *
 * This module is only imported after the hero is near the viewport and WebGL 2 is available,
 * so three.js never blocks the first paint. The scene renders at a low internal resolution and
 * the canvas is upscaled with nearest-neighbour sampling for the pixel-art look.
 */
import {
  BasicShadowMap,
  DirectionalLight,
  Group,
  HemisphereLight,
  OrthographicCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D
} from 'three';
import {
  LUCIAN_STYLE,
  SceneKit,
  createHeroItems,
  createLocation,
  createPerson,
  createWorkstation,
  poseHero,
  restylePerson,
  type LocationScene
} from './models';
import { DESK_TRAVEL } from './routines';
import { getPixelResolution, getTransitionFrame } from '../pixel-scene/motion';
import { WORKSPACE_STILL_TIME, type WorkspaceLocation, type WorkspaceTheme } from './timeline';
import { getScreenFrame, type ScreenFrame, type ScreenPhase } from './screen';

export interface WorkspaceSceneOptions {
  canvas: HTMLCanvasElement;
  location: WorkspaceLocation;
  theme: WorkspaceTheme;
  reducedMotion: boolean;
  onPhaseChange?: (phase: ScreenPhase) => void;
  onTransitionChange?: (running: boolean) => void;
}

export interface WorkspaceSceneController {
  readonly location: WorkspaceLocation;
  setLocation(location: WorkspaceLocation): void;
  setTheme(theme: WorkspaceTheme): void;
  setReducedMotion(reduced: boolean): void;
  /** Starts or pauses the animation loop, e.g. when the hero scrolls out of view. */
  setActive(active: boolean): void;
  resize(cssWidth: number, cssHeight: number): void;
  /** Renders a deterministic still at the given size and returns it as a PNG data URL. */
  capture(width: number, height: number, time?: number): string;
  dispose(): void;
}

const LIGHTING: Record<
  WorkspaceTheme,
  {
    sky: string;
    ground: string;
    hemisphere: number;
    sunColor: string;
    sun: number;
    glow: number;
  }
> = {
  light: {
    sky: '#f1f4ff',
    ground: '#b9a68c',
    hemisphere: 1.75,
    sunColor: '#fff0d6',
    sun: 2.1,
    glow: 0.35
  },
  dark: {
    sky: '#58639e',
    ground: '#231d2a',
    hemisphere: 0.62,
    sunColor: '#9fb0ff',
    sun: 0.35,
    glow: 2.6
  }
};

/** Half of the orthographic view height in world units. */
const VIEW_HALF_HEIGHT = 3.78;
const CAMERA_TARGET = new Vector3(-0.1, 1.08, -0.2);
const CAMERA_DIRECTION = new Vector3(1, 0.92, 1.22).normalize();
const HERO_GLANCE: Record<WorkspaceLocation, number> = { home: 1.05, office: 0.85 };

interface Transition {
  from: LocationScene;
  to: LocationScene;
  elapsed: number;
  swapped: boolean;
}

export function supportsWorkspaceScene(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2'));
  } catch {
    return false;
  }
}

export function createWorkspaceScene(options: WorkspaceSceneOptions): WorkspaceSceneController {
  const { canvas } = options;
  const kit = new SceneKit();
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = BasicShadowMap;

  const scene = new Scene();
  const camera = new OrthographicCamera(-4, 4, VIEW_HALF_HEIGHT, -VIEW_HALF_HEIGHT, 0.1, 60);
  camera.position.copy(CAMERA_TARGET).addScaledVector(CAMERA_DIRECTION, 24);
  camera.lookAt(CAMERA_TARGET);

  /* Lights -------------------------------------------------------------------------------- */
  const hemisphere = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(2, 8, 6.5);
  sun.target.position.set(0, 0, -0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 25 });
  const monitorGlow = new PointLight('#9fb8ff', 1, 3.2, 1.2);
  // A fixed pool keeps the shader light count stable, so a location change never recompiles.
  const practicals = [new PointLight('#ffffff', 0, 4, 1.1), new PointLight('#ffffff', 0, 4, 1.1)];
  scene.add(hemisphere, sun, sun.target, monitorGlow, ...practicals);

  /* Persistent workstation and character -------------------------------------------------- */
  const base = new Group();
  kit.block(base, kit.mat('#3d4048'), [6.08, 0.3, 6.08], [0, -0.44, 0], { cast: false });
  scene.add(base);

  const workstation = createWorkstation(kit);
  scene.add(workstation.root);
  monitorGlow.position.set(...workstation.screenGlow);

  // Lucian persists across rooms; each room's routine decides where he is and what he does.
  const hero = createPerson(kit, LUCIAN_STYLE[options.location], 'standing');
  const heroItems = createHeroItems(kit, hero);
  scene.add(hero.root);

  /* Locations ----------------------------------------------------------------------------- */
  const locations: Record<WorkspaceLocation, LocationScene> = {
    home: createLocation(kit, 'home'),
    office: createLocation(kit, 'office')
  };
  const baseY = new Map<Object3D, number>();
  for (const location of Object.values(locations)) {
    scene.add(location.root);
    for (const item of location.props) baseY.set(item, item.position.y);
  }

  /* State --------------------------------------------------------------------------------- */
  let current = locations[options.location];
  let theme = options.theme;
  let reducedMotion = options.reducedMotion;
  let transition: Transition | null = null;
  let active = false;
  let disposed = false;
  let frameRequest = 0;
  let lastTimestamp = 0;
  let clock = WORKSPACE_STILL_TIME;
  let cssSize = { width: 0, height: 0 };
  let pixelScale = 1;
  let screenKey = '';
  let phase: ScreenPhase | null = null;

  const resetProps = (location: LocationScene) => {
    for (const item of location.props) {
      item.visible = true;
      item.scale.setScalar(1);
      item.position.y = baseY.get(item) ?? item.position.y;
    }
  };

  const showOnly = (location: LocationScene) => {
    for (const candidate of Object.values(locations)) {
      candidate.root.visible = candidate === location;
      candidate.floor.visible = candidate === location;
      resetProps(candidate);
    }
  };

  const applyPracticals = (location: LocationScene) => {
    practicals.forEach((light, index) => {
      const practical = location.practicals[index];
      light.visible = Boolean(practical);
      if (!practical) return;
      light.position.set(...practical.position);
      light.color.set(practical.color[theme]);
      light.intensity = practical.intensity[theme];
      light.distance = practical.distance;
    });
  };

  const applyTheme = () => {
    const lighting = LIGHTING[theme];
    hemisphere.color.set(lighting.sky);
    hemisphere.groundColor.set(lighting.ground);
    hemisphere.intensity = lighting.hemisphere;
    sun.color.set(lighting.sunColor);
    sun.intensity = lighting.sun;
    monitorGlow.intensity = lighting.glow;
    for (const location of Object.values(locations)) location.applyTheme(theme);
    applyPracticals(transition && !transition.swapped ? transition.from : current);
  };

  const updateCamera = () => {
    const aspect = cssSize.width > 0 && cssSize.height > 0 ? cssSize.width / cssSize.height : 6 / 5;
    camera.left = -VIEW_HALF_HEIGHT * aspect;
    camera.right = VIEW_HALF_HEIGHT * aspect;
    camera.top = VIEW_HALF_HEIGHT;
    camera.bottom = -VIEW_HALF_HEIGHT;
    camera.updateProjectionMatrix();
  };

  const applyResolution = () => {
    if (cssSize.width === 0 || cssSize.height === 0) return;
    const resolution = getPixelResolution(cssSize.width, cssSize.height, pixelScale);
    if (canvas.width !== resolution.width || canvas.height !== resolution.height) {
      renderer.setSize(resolution.width, resolution.height, false);
    }
  };

  const updateScreens = (frame: ScreenFrame) => {
    const key = `${frame.phase}:${frame.codeLines}:${frame.testsReported}:${frame.cursorVisible}:${Math.floor(frame.cursorProgress * 10)}`;
    if (key === screenKey) return;
    screenKey = key;
    workstation.updateScreen(frame);
    locations.office.updateScreens(frame);
    if (frame.phase !== phase) {
      phase = frame.phase;
      options.onPhaseChange?.(frame.phase);
    }
  };

  const animate = (time: number) => {
    const displayed = transition && !transition.swapped ? transition.from : current;
    const routine = displayed.routine(time);
    poseHero(hero, heroItems, routine.hero, time, HERO_GLANCE[displayed.id]);
    workstation.setLift(routine.deskLift);
    monitorGlow.position.y = workstation.screenGlow[1] - DESK_TRAVEL * routine.deskLift;
    for (const location of Object.values(locations)) {
      if (location.root.visible) location.update(time);
    }
    updateScreens(getScreenFrame(time));
  };

  const finishTransition = () => {
    if (!transition) return;
    transition = null;
    showOnly(current);
    applyPracticals(current);
    restylePerson(hero, LUCIAN_STYLE[current.id]);
    if (pixelScale !== 1) {
      pixelScale = 1;
      applyResolution();
    }
    options.onTransitionChange?.(false);
  };

  const stepTransition = (delta: number) => {
    if (!transition) return;
    transition.elapsed += delta;
    const { from, to } = transition;
    const frame = getTransitionFrame(transition.elapsed, from.props.length, to.props.length);

    from.props.forEach((item, index) => {
      const transform = frame.outgoing[index];
      if (!transform) return;
      item.visible = transform.visible;
      item.scale.setScalar(Math.max(0.0001, transform.scale));
    });
    to.props.forEach((item, index) => {
      const transform = frame.incoming[index];
      if (!transform) return;
      item.visible = transform.visible;
      item.scale.setScalar(Math.max(0.0001, transform.scale));
      item.position.y = (baseY.get(item) ?? 0) + transform.offsetY;
    });

    if (frame.swapped && !transition.swapped) {
      transition.swapped = true;
      from.root.visible = false;
      from.floor.visible = false;
      to.floor.visible = true;
      restylePerson(hero, LUCIAN_STYLE[to.id]);
      applyPracticals(to);
    }

    if (frame.pixelScale !== pixelScale) {
      pixelScale = frame.pixelScale;
      applyResolution();
    }

    if (frame.done) finishTransition();
  };

  const render = () => {
    if (disposed) return;
    renderer.render(scene, camera);
  };

  const renderStill = () => {
    animate(reducedMotion ? WORKSPACE_STILL_TIME : clock);
    render();
  };

  const tick = (timestamp: number) => {
    frameRequest = 0;
    if (disposed || !active || reducedMotion) return;
    const delta = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0;
    lastTimestamp = timestamp;
    clock += delta;
    stepTransition(delta);
    animate(clock);
    render();
    frameRequest = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (frameRequest || disposed || !active || reducedMotion) return;
    lastTimestamp = 0;
    frameRequest = requestAnimationFrame(tick);
  };

  const stopLoop = () => {
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
  };

  /* Initial state ------------------------------------------------------------------------- */
  showOnly(current);
  applyTheme();
  updateCamera();

  return {
    get location() {
      return current.id;
    },

    setLocation(location: WorkspaceLocation) {
      if (disposed) return;
      if (transition) finishTransition();
      const next = locations[location];
      if (next === current) return;
      const previous = current;
      current = next;

      if (reducedMotion || !active) {
        showOnly(current);
        applyPracticals(current);
        restylePerson(hero, LUCIAN_STYLE[current.id]);
        renderStill();
        return;
      }

      next.root.visible = true;
      next.floor.visible = false;
      for (const item of next.props) item.visible = false;
      transition = { from: previous, to: next, elapsed: 0, swapped: false };
      options.onTransitionChange?.(true);
      startLoop();
    },

    setTheme(nextTheme: WorkspaceTheme) {
      if (disposed || nextTheme === theme) return;
      theme = nextTheme;
      applyTheme();
      if (!frameRequest) renderStill();
    },

    setReducedMotion(reduced: boolean) {
      if (disposed || reduced === reducedMotion) return;
      reducedMotion = reduced;
      if (reduced) {
        stopLoop();
        finishTransition();
        renderStill();
      } else {
        startLoop();
      }
    },

    setActive(nextActive: boolean) {
      if (disposed || nextActive === active) return;
      active = nextActive;
      if (active) {
        if (reducedMotion) renderStill();
        else startLoop();
      } else {
        stopLoop();
        finishTransition();
      }
    },

    resize(cssWidth: number, cssHeight: number) {
      if (disposed) return;
      cssSize = { width: cssWidth, height: cssHeight };
      updateCamera();
      applyResolution();
      if (!frameRequest) renderStill();
    },

    capture(width: number, height: number, time = WORKSPACE_STILL_TIME) {
      const previousSize = cssSize;
      const previousScale = pixelScale;
      finishTransition();
      cssSize = { width, height };
      pixelScale = 1;
      updateCamera();
      renderer.setSize(width, height, false);
      screenKey = '';
      animate(time);
      render();
      const dataUrl = canvas.toDataURL('image/png');
      cssSize = previousSize;
      pixelScale = previousScale;
      updateCamera();
      applyResolution();
      renderStill();
      return dataUrl;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      stopLoop();
      kit.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
    }
  };
}
