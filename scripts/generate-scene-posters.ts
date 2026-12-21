/**
 * Captures the static posters of both pixel-art scenes from their real three.js renderers: the
 * Work home's workspace (`workspace-<location>-<theme>.webp`) and the Research home's cluster
 * (`cluster-<level>-<theme>.webp`).
 *
 * The posters are shown without JavaScript, without WebGL 2, and until the lazily loaded 3D
 * chunk paints its first frame. They are rendered at the scene's internal pixel resolution and
 * stored as lossless WebP so they upscale with the same crisp pixels as the live canvas.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';
import sharp from 'sharp';

import { CLUSTER_LEVELS } from '../src/lib/cluster-scene/timeline';
import { WORKSPACE_LOCATIONS } from '../src/lib/workspace-scene/timeline';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = resolve(projectRoot, 'public/images/artwork');
const baseUrl = process.env.SCENE_POSTER_URL ?? 'http://127.0.0.1:4321';
const POSTER_SIZE = { width: 300, height: 250 } as const;
const THEMES = ['light', 'dark'] as const;

/** Each scene: the page it lives on, its custom element, and the views it can capture. */
const SCENES = [
  { prefix: 'workspace', path: '/', element: 'workspace-scene', views: WORKSPACE_LOCATIONS },
  { prefix: 'cluster', path: '/research', element: 'cluster-scene', views: CLUSTER_LEVELS }
] as const;

/** Optional scene prefixes to capture, e.g. `pnpm generate:scene-posters cluster`. */
const requested = process.argv.slice(2);
const selectedScenes = SCENES.filter(
  (scene) => requested.length === 0 || requested.includes(scene.prefix)
);
if (selectedScenes.length === 0) {
  throw new Error(`Unknown scene: ${requested.join(', ')}. Use workspace or cluster.`);
}

type CaptureElement = HTMLElement & {
  captureFrame?: (view: string, theme: string, width: number, height: number) => string | null;
};

async function waitForServer(url: string, timeoutMs = 90_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await isReachable(url)) return;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 500));
  }
  throw new Error(`Timed out waiting for ${url}.`);
}

async function isReachable(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function generatePosters(): Promise<void> {
  // Astro allows one development server per project, so reuse a running one when possible.
  const { hostname, port } = new URL(baseUrl);
  const server = (await isReachable(baseUrl))
    ? null
    : spawn('pnpm', ['exec', 'astro', 'dev', '--host', hostname, '--port', port || '4321'], {
        cwd: projectRoot,
        env: { ...process.env, ASTRO_DEV_BACKGROUND: '0' },
        stdio: 'ignore'
      });

  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });

  try {
    await waitForServer(baseUrl);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await mkdir(outputDirectory, { recursive: true });

    for (const scene of selectedScenes) {
      await page.goto(`${baseUrl}${scene.path}`);
      await page.waitForSelector(`${scene.element}[data-renderer="webgl"]`, { timeout: 60_000 });

      for (const view of scene.views) {
        for (const theme of THEMES) {
          const dataUrl = await page.evaluate(
            ({ element, view: captureView, theme: captureTheme, width, height }) => {
              const node = document.querySelector<CaptureElement>(element);
              return node?.captureFrame?.(captureView, captureTheme, width, height) ?? null;
            },
            { element: scene.element, view, theme, ...POSTER_SIZE }
          );
          if (!dataUrl)
            throw new Error(`Could not capture the ${scene.prefix} ${view} ${theme} poster.`);

          const png = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
          const file = resolve(outputDirectory, `${scene.prefix}-${view}-${theme}.webp`);
          await writeFile(file, await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer());
          console.log(`Wrote ${file}`);
        }
      }
    }
  } finally {
    await browser.close();
    server?.kill('SIGTERM');
  }
}

await generatePosters();
