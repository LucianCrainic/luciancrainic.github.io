/**
 * Browser helpers shared by the two scene shells (`WorkspaceScene.astro` and
 * `ClusterScene.astro`). They are tiny and three.js-free: they run before the lazy renderer
 * loads, so sharing them keeps one copy in the initial JavaScript instead of two.
 */

export type SceneTheme = 'light' | 'dark';

/** The site theme: the explicit `data-theme` choice, else the system colour scheme. */
export function resolveSceneTheme(): SceneTheme {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'dark' || explicit === 'light') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function supportsWebGL2(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Horizontal travel, in CSS pixels, that counts as a swipe or a drag across the scene. */
const SWIPE_DISTANCE = 48;
/** Accumulated horizontal wheel delta that counts as a trackpad swipe. */
const WHEEL_DISTANCE = 70;
/** Quiet time that ends one trackpad gesture, including its inertia tail. */
const WHEEL_SETTLE_MS = 260;

/**
 * Calls `onSwipe` for a horizontal pointer drag, touch swipe, or trackpad scroll across `stage`:
 * `1` for right to left (forward), `-1` for left to right. Vertical movement is never captured,
 * so the page still scrolls normally over the scene.
 */
export function bindSwipeGestures(
  stage: HTMLElement,
  signal: AbortSignal,
  onSwipe: (direction: 1 | -1) => void
): void {
  let drag: { id: number; x: number; y: number } | null = null;
  stage.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    { signal }
  );
  stage.addEventListener(
    'pointerup',
    (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag = null;
      if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) {
        onSwipe(dx < 0 ? 1 : -1);
      }
    },
    { signal }
  );
  stage.addEventListener('pointercancel', () => (drag = null), { signal });

  let wheelTravel = 0;
  let wheelLocked = false;
  let wheelTimer = 0;
  stage.addEventListener(
    'wheel',
    (event) => {
      // Vertical scrolling always belongs to the page.
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      // Stops the browser's horizontal "swipe back" history gesture over the scene.
      event.preventDefault();
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        wheelTravel = 0;
        wheelLocked = false;
      }, WHEEL_SETTLE_MS);
      if (wheelLocked) return;
      wheelTravel += event.deltaX;
      if (Math.abs(wheelTravel) >= WHEEL_DISTANCE) {
        wheelLocked = true;
        onSwipe(wheelTravel > 0 ? 1 : -1);
      }
    },
    { signal, passive: false }
  );
  signal.addEventListener('abort', () => window.clearTimeout(wheelTimer));
}
