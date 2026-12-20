import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LDC_LOGO_ACCENT_PATH,
  LDC_LOGO_PRIMARY_PATH,
  LDC_LOGO_VIEW_BOX
} from '../src/components/brand/logo-geometry';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const README_BANNER_DIRECTORY = path.join(PROJECT_ROOT, '.github', 'readme');

export const BANNER_THEMES = ['light', 'dark'] as const;
export type BannerTheme = (typeof BANNER_THEMES)[number];

/** The site's own light and dark tokens from `src/styles/global.css`. */
const PALETTES: Record<BannerTheme, Record<string, string>> = {
  light: {
    page: '#f6f6f3',
    text: '#17191d',
    soft: '#525761',
    border: '#d9dad5',
    accent: '#4d55d7',
    accentText: '#3038a6'
  },
  dark: {
    page: '#111316',
    text: '#eef0f3',
    soft: '#b5bac3',
    border: '#2d3239',
    accent: '#8d93ff',
    accentText: '#bcc0ff'
  }
};

const WIDTH = 1280;
const HEIGHT = 360;
const CENTER = WIDTH / 2;
const LOGO = { width: 120, height: 71 };

export function renderReadmeBanner(theme: BannerTheme): string {
  const c = PALETTES[theme];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="title">
  <title id="title">Lucian D. Crainic — portfolio and technical blog</title>
  <defs>
    <style>
      .sans { font-family: Manrope, Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; }
      .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace; }
    </style>
    <clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="28"/></clipPath>
    <pattern id="grid" x="${CENTER % 32}" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="${c.accent}" stroke-opacity="0.13"/>
    </pattern>
    <radialGradient id="grid-fade" cx="0.5" cy="0.5" r="0.6">
      <stop offset="0" stop-color="#fff"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <mask id="grid-mask"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid-fade)"/></mask>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${c.accent}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${c.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${c.page}"/>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid)" mask="url(#grid-mask)"/>
    <ellipse cx="${CENTER}" cy="${HEIGHT / 2 + 10}" rx="440" ry="200" fill="url(#glow)"/>
  </g>
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="27.5" fill="none" stroke="${c.border}"/>

  <svg x="${CENTER - LOGO.width / 2}" y="44" width="${LOGO.width}" height="${LOGO.height}" viewBox="${LDC_LOGO_VIEW_BOX}" preserveAspectRatio="xMidYMid meet">
    <path d="${LDC_LOGO_PRIMARY_PATH}" fill="${c.text}" fill-rule="evenodd"/>
    <path d="${LDC_LOGO_ACCENT_PATH}" fill="${c.accent}" fill-rule="evenodd"/>
  </svg>

  <line x1="${CENTER - 196}" y1="163" x2="${CENTER - 164}" y2="163" stroke="${c.accentText}" stroke-width="1.5"/>
  <line x1="${CENTER + 164}" y1="163" x2="${CENTER + 196}" y2="163" stroke="${c.accentText}" stroke-width="1.5"/>
  <text class="mono" x="${CENTER}" y="168" fill="${c.accentText}" font-size="14" font-weight="700" letter-spacing="2.4" text-anchor="middle">PORTFOLIO · TECHNICAL BLOG</text>
  <text class="sans" x="${CENTER}" y="238" fill="${c.text}" font-size="64" font-weight="800" letter-spacing="-1" text-anchor="middle">Lucian D. Crainic</text>
  <text class="sans" x="${CENTER}" y="290" fill="${c.soft}" font-size="22" text-anchor="middle">Software quality, systems performance, and careful technical experimentation.</text>
</svg>
`;
}

async function main(): Promise<void> {
  await mkdir(README_BANNER_DIRECTORY, { recursive: true });
  await Promise.all(
    BANNER_THEMES.map((theme) =>
      writeFile(
        path.join(README_BANNER_DIRECTORY, `banner-${theme}.svg`),
        renderReadmeBanner(theme),
        'utf8'
      )
    )
  );
  console.log('[generate:readme-banner] Wrote the light and dark README banners.');
}

const isDirectExecution =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    console.error(
      `[generate:readme-banner] ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
