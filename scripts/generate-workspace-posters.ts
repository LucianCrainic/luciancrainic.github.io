/**
 * Captures the static workspace-scene posters from the real three.js renderer.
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

import {
  WORKSPACE_LOCATIONS,
  type WorkspaceLocation,
  type WorkspaceTheme
} from '../src/lib/workspace-scene/timeline';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = resolve(projectRoot, 'public/images/artwork');
const baseUrl = process.env.WORKSPACE_POSTER_URL ?? 'http://127.0.0.1:4321';
const POSTER_SIZE = { width: 300, height: 250 } as const;
const THEMES: readonly WorkspaceTheme[] = ['light', 'dark'];

type CaptureElement = HTMLElement & {
  captureFrame?: (
    location: WorkspaceLocation,
    theme: WorkspaceTheme,
    width: number,
    height: number
  ) => string | null;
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
    await page.goto(`${baseUrl}/`);
    await page.waitForSelector('workspace-scene[data-renderer="webgl"]', { timeout: 60_000 });
    await mkdir(outputDirectory, { recursive: true });

    for (const location of WORKSPACE_LOCATIONS) {
      for (const theme of THEMES) {
        const dataUrl = await page.evaluate(
          ({ location: captureLocation, theme: captureTheme, width, height }) => {
            const element = document.querySelector<CaptureElement>('workspace-scene');
            return element?.captureFrame?.(captureLocation, captureTheme, width, height) ?? null;
          },
          { location, theme, ...POSTER_SIZE }
        );
        if (!dataUrl) throw new Error(`Could not capture the ${location} ${theme} poster.`);

        const png = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
        const file = resolve(outputDirectory, `workspace-${location}-${theme}.webp`);
        await writeFile(file, await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer());
        console.log(`Wrote ${file}`);
      }
    }
  } finally {
    await browser.close();
    server?.kill('SIGTERM');
  }
}

await generatePosters();
