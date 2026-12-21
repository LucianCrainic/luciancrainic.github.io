/**
 * Lazily loaded three.js renderer for the Research home's cluster scene.
 *
 * Like the workspace scene, it is imported only once the hero nears the viewport and WebGL 2 is
 * available, renders at a low internal resolution, and is upscaled with nearest-neighbour
 * sampling for the pixel-art look. Each level has its own camera framing, which changes at the
 * most pixelated moment of a transition so the cut is hidden.
 */
import {
  BasicShadowMap,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D
} from 'three';
import { SceneKit } from '../pixel-scene/kit';
import { getPixelResolution, getTransitionFrame } from '../workspace-scene/timeline';
import { createLevel, type CameraPreset, type LevelScene } from './models';
import {
  CLUSTER_LEVELS,
  CLUSTER_STILL_TIME,
  type ClusterLevel,
  type ClusterTheme
} from './timeline';

export interface ClusterSceneOptions {
  canvas: HTMLCanvasElement;
  level: ClusterLevel;
  theme: ClusterTheme;
  reducedMotion: boolean;
  onTransitionChange?: (running: boolean) => void;
}

export interface ClusterSceneController {
  readonly level: ClusterLevel;
  setLevel(level: ClusterLevel): void;
  setTheme(theme: ClusterTheme): void;
  setReducedMotion(reduced: boolean): void;
  /** Starts or pauses the animation loop, e.g. when the hero scrolls out of view. */
  setActive(active: boolean): void;
  resize(cssWidth: number, cssHeight: number): void;
  /** Renders a deterministic still at the given size and returns it as a PNG data URL. */
  capture(width: number, height: number, time?: number): string;
  dispose(): void;
}

const LIGHTING: Record<
  ClusterTheme,
  { sky: string; ground: string; hemisphere: number; sunColor: string; sun: number }
> = {
  light: { sky: '#f3f6ff', ground: '#a9b3c2', hemisphere: 1.9, sunColor: '#fff4e0', sun: 2.0 },
  dark: { sky: '#4b5690', ground: '#1b1d29', hemisphere: 0.7, sunColor: '#93a4ff', sun: 0.32 }
};

interface Transition {
  from: LevelScene;
  to: LevelScene;
  elapsed: number;
  swapped: boolean;
}

export function createClusterScene(options: ClusterSceneOptions): ClusterSceneController {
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
  const camera = new OrthographicCamera(-4, 4, 3.7, -3.7, 0.1, 60);

  /* Lights -------------------------------------------------------------------------------- */
  const hemisphere = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.position.set(2.5, 8, 5.5);
  sun.target.position.set(0, 0, -0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 25 });
  // A fixed pool keeps the shader light count stable, so a level change never recompiles.
  const practicals = [new PointLight('#ffffff', 0, 4, 1.1), new PointLight('#ffffff', 0, 4, 1.1)];
  scene.add(hemisphere, sun, sun.target, ...practicals);

  const base = kit.mat('#3d4048');
  kit.block(scene, base, [6.08, 0.3, 6.08], [0, -0.4, 0], { cast: false });

  /* Levels -------------------------------------------------------------------------------- */
  const levels = Object.fromEntries(
    CLUSTER_LEVELS.map((level) => [level, createLevel(kit, level)])
  ) as Record<ClusterLevel, LevelScene>;
  const baseY = new Map<Object3D, number>();
  for (const level of Object.values(levels)) {
    scene.add(level.root);
    for (const item of level.props) baseY.set(item, item.position.y);
  }

  /* State --------------------------------------------------------------------------------- */
  let current = levels[options.level];
  let theme = options.theme;
  let reducedMotion = options.reducedMotion;
  let transition: Transition | null = null;
  let active = false;
  let disposed = false;
  let frameRequest = 0;
  let lastTimestamp = 0;
  let clock = CLUSTER_STILL_TIME;
  let cssSize = { width: 0, height: 0 };
  let pixelScale = 1;
  let framing: CameraPreset = current.camera;
  const direction = new Vector3();
  const target = new Vector3();

  const resetProps = (level: LevelScene) => {
    for (const item of level.props) {
      item.visible = true;
      item.scale.setScalar(1);
      item.position.y = baseY.get(item) ?? item.position.y;
    }
  };

  const showOnly = (level: LevelScene) => {
    for (const candidate of Object.values(levels)) {
      candidate.root.visible = candidate === level;
      candidate.floor.visible = candidate === level;
      resetProps(candidate);
    }
  };

  const applyPracticals = (level: LevelScene) => {
    practicals.forEach((light, index) => {
      const practical = level.practicals[index];
      light.visible = Boolean(practical);
      if (!practical) return;
      light.position.set(...practical.position);
      light.color.set(practical.color[theme]);
      light.intensity = practical.intensity[theme];
      light.distance = practical.distance;
    });
  };

  const updateCamera = () => {
    const aspect = cssSize.width > 0 && cssSize.height > 0 ? cssSize.width / cssSize.height : 6 / 5;
    const { halfHeight } = framing;
    target.set(...framing.target);
    direction.set(...framing.direction).normalize();
    camera.position.copy(target).addScaledVector(direction, 24);
    camera.lookAt(target);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  };

  const frame = (level: LevelScene) => {
    framing = level.camera;
    updateCamera();
  };

  const applyTheme = () => {
    const lighting = LIGHTING[theme];
    hemisphere.color.set(lighting.sky);
    hemisphere.groundColor.set(lighting.ground);
    hemisphere.intensity = lighting.hemisphere;
    sun.color.set(lighting.sunColor);
    sun.intensity = lighting.sun;
    for (const level of Object.values(levels)) level.applyTheme(theme);
    applyPracticals(transition && !transition.swapped ? transition.from : current);
  };

  const applyResolution = () => {
    if (cssSize.width === 0 || cssSize.height === 0) return;
    const resolution = getPixelResolution(cssSize.width, cssSize.height, pixelScale);
    if (canvas.width !== resolution.width || canvas.height !== resolution.height) {
      renderer.setSize(resolution.width, resolution.height, false);
    }
  };

  const animate = (time: number) => {
    for (const level of Object.values(levels)) {
      if (level.root.visible) level.update(time);
    }
  };

  const finishTransition = () => {
    if (!transition) return;
    transition = null;
    showOnly(current);
    applyPracticals(current);
    frame(current);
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
    const step = getTransitionFrame(transition.elapsed, from.props.length, to.props.length);

    from.props.forEach((item, index) => {
      const transform = step.outgoing[index];
      if (!transform) return;
      item.visible = transform.visible;
      item.scale.setScalar(Math.max(0.0001, transform.scale));
    });
    to.props.forEach((item, index) => {
      const transform = step.incoming[index];
      if (!transform) return;
      item.visible = transform.visible;
      item.scale.setScalar(Math.max(0.0001, transform.scale));
      item.position.y = (baseY.get(item) ?? 0) + transform.offsetY;
    });

    if (step.swapped && !transition.swapped) {
      transition.swapped = true;
      from.root.visible = false;
      from.floor.visible = false;
      to.floor.visible = true;
      applyPracticals(to);
      frame(to);
    }

    if (step.pixelScale !== pixelScale) {
      pixelScale = step.pixelScale;
      applyResolution();
    }

    if (step.done) finishTransition();
  };

  const render = () => {
    if (!disposed) renderer.render(scene, camera);
  };

  const renderStill = () => {
    animate(reducedMotion ? CLUSTER_STILL_TIME : clock);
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
  frame(current);

  return {
    get level() {
      return current.id;
    },

    setLevel(level: ClusterLevel) {
      if (disposed) return;
      if (transition) finishTransition();
      const next = levels[level];
      if (next === current) return;
      const previous = current;
      current = next;

      if (reducedMotion || !active) {
        showOnly(current);
        applyPracticals(current);
        frame(current);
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

    setTheme(nextTheme: ClusterTheme) {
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

    capture(width: number, height: number, time = CLUSTER_STILL_TIME) {
      const previousSize = cssSize;
      const previousScale = pixelScale;
      finishTransition();
      cssSize = { width, height };
      pixelScale = 1;
      updateCamera();
      renderer.setSize(width, height, false);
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
