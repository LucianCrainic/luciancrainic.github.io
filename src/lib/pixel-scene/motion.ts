/**
 * Pure motion helpers shared by both 3D scenes: easing, the pixelated prop transition, and the
 * low-resolution render size. Only the lazily loaded renderers import this module, so it ships
 * in the deferred `pixel-scene` chunk rather than with a scene's shell.
 */

/* -------------------------------------------------------------------------------------------- */
/* Easing                                                                                        */
/* -------------------------------------------------------------------------------------------- */

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export const easeInCubic = (t: number): number => t * t * t;

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

export function easeOutBack(t: number, overshoot = 1.55): number {
  const shifted = t - 1;
  return 1 + (overshoot + 1) * shifted ** 3 + overshoot * shifted ** 2;
}

export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;

/* -------------------------------------------------------------------------------------------- */
/* Location transition                                                                           */
/* -------------------------------------------------------------------------------------------- */

export const TRANSITION_TIMING = {
  /** Outgoing props shrink away, smallest first. */
  exitDuration: 0.34,
  exitStagger: 0.022,
  /** Floors, lights, and the outfit swap while the image is at its most pixelated. */
  swapAt: 0.62,
  /** Incoming props fall into place with a small overshoot. */
  enterDuration: 0.5,
  enterStagger: 0.045,
  enterDrop: 2.4,
  /** Extra pixel scale reached at the swap point. */
  pixelBoost: 3
} as const;

export interface PropTransform {
  scale: number;
  offsetY: number;
  visible: boolean;
}

export interface TransitionFrame {
  /** Multiplier for the rendering pixel size; 1 when no transition is visible. */
  pixelScale: number;
  /** True once floors, lights, and outfit belong to the incoming location. */
  swapped: boolean;
  outgoing: PropTransform[];
  incoming: PropTransform[];
  done: boolean;
}

export function transitionDuration(incomingCount: number): number {
  const { swapAt, enterDuration, enterStagger } = TRANSITION_TIMING;
  return swapAt + Math.max(0, incomingCount - 1) * enterStagger + enterDuration;
}

/**
 * Computes every prop transform for a location change `elapsed` seconds after it started.
 * Outgoing props are listed in build order and leave in reverse, so small details vanish before
 * the furniture that holds them. Incoming props arrive in build order.
 */
export function getTransitionFrame(
  elapsed: number,
  outgoingCount: number,
  incomingCount: number
): TransitionFrame {
  const timing = TRANSITION_TIMING;
  const total = transitionDuration(incomingCount);
  const time = Math.max(0, elapsed);
  const done = time >= total;
  const swapped = time >= timing.swapAt;

  const outgoing = Array.from({ length: outgoingCount }, (_, index): PropTransform => {
    const order = outgoingCount - 1 - index;
    const progress = clamp01((time - order * timing.exitStagger) / timing.exitDuration);
    const scale = 1 - easeInCubic(progress);
    return { scale, offsetY: 0, visible: !swapped && scale > 0.001 };
  });

  const incoming = Array.from({ length: incomingCount }, (_, index): PropTransform => {
    const start = timing.swapAt + index * timing.enterStagger;
    const progress = clamp01((time - start) / timing.enterDuration);
    return {
      scale: done ? 1 : 0.55 + 0.45 * easeOutCubic(progress),
      offsetY: done ? 0 : timing.enterDrop * (1 - easeOutBack(progress)),
      visible: done || progress > 0
    };
  });

  let pixelScale = 1;
  if (!done) {
    const rise = clamp01(time / timing.swapAt);
    const fall = clamp01((time - timing.swapAt) / (timing.enterDuration * 0.9));
    const envelope = time < timing.swapAt ? easeInOutSine(rise) : 1 - easeInOutSine(fall);
    // Quantized steps keep the effect looking like a change of resolution, not a blur.
    pixelScale = 1 + Math.round(envelope * (timing.pixelBoost - 1) * 2) / 2;
  }

  return { pixelScale, swapped, outgoing, incoming, done };
}

/* -------------------------------------------------------------------------------------------- */
/* Rendering resolution                                                                          */
/* -------------------------------------------------------------------------------------------- */

/** Target internal width; the canvas is upscaled with nearest-neighbour sampling. */
export const PIXEL_TARGET_WIDTH = 300;

export interface PixelResolution {
  width: number;
  height: number;
  pixelSize: number;
}

export function getPixelResolution(
  cssWidth: number,
  cssHeight: number,
  pixelScale = 1
): PixelResolution {
  const basePixel = Math.max(1.5, cssWidth / PIXEL_TARGET_WIDTH);
  const pixelSize = basePixel * Math.max(1, pixelScale);
  return {
    width: Math.max(1, Math.round(cssWidth / pixelSize)),
    height: Math.max(1, Math.round(cssHeight / pixelSize)),
    pixelSize
  };
}
