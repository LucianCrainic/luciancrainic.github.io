import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LDC_LOGO_ACCENT_PATH,
  LDC_LOGO_PRIMARY_PATH,
  LDC_LOGO_VIEW_BOX
} from '../src/components/brand/logo-geometry';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const README_BANNER_DIRECTORY = path.join(PROJECT_ROOT, '.github', 'readme');
export const README_PATH = path.join(PROJECT_ROOT, 'README.md');
export const PACKAGE_JSON_PATH = path.join(PROJECT_ROOT, 'package.json');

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

export interface PackageManifest {
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export interface StackBadge {
  label: string;
  version: string;
  color: string;
  logo?: string;
  href: string;
}

/** The tools that define the site, in README order, with their brand colours and Simple Icons. */
const STACK = [
  {
    label: 'astro',
    dependency: 'astro',
    color: 'BC52EE',
    logo: 'astro',
    href: 'https://astro.build/'
  },
  {
    label: 'typescript',
    dependency: 'typescript',
    color: '3178C6',
    logo: 'typescript',
    href: 'https://www.typescriptlang.org/'
  },
  {
    label: 'tailwind css',
    dependency: '@tailwindcss/vite',
    color: '06B6D4',
    logo: 'tailwindcss',
    href: 'https://tailwindcss.com/'
  },
  {
    label: 'three.js',
    dependency: 'three',
    color: '049EF4',
    logo: 'threedotjs',
    href: 'https://threejs.org/'
  },
  {
    label: 'vitest',
    dependency: 'vitest',
    color: '6E9F18',
    logo: 'vitest',
    href: 'https://vitest.dev/'
  },
  // Simple Icons has no Playwright logo.
  {
    label: 'playwright',
    dependency: '@playwright/test',
    color: '2EAD33',
    href: 'https://playwright.dev/'
  }
] as const;

const ENGINES = [
  {
    label: 'node',
    engine: 'node',
    color: '5FA04E',
    logo: 'nodedotjs',
    href: 'https://nodejs.org/'
  },
  { label: 'pnpm', engine: 'pnpm', color: 'F69220', logo: 'pnpm', href: 'https://pnpm.io/' }
] as const;

export const STACK_BADGES_START = '<!-- stack-badges:start (pnpm generate:readme) -->';
export const STACK_BADGES_END = '<!-- stack-badges:end -->';

/** Reads the stack versions from the same package.json the README is committed with. */
export function readStackBadges(manifest: PackageManifest): StackBadge[] {
  const versions = { ...manifest.dependencies, ...manifest.devDependencies };
  const tools = STACK.map(({ dependency, ...badge }) => {
    const version = versions[dependency];
    if (!version) throw new Error(`package.json does not declare ${dependency}.`);
    return { ...badge, version };
  });
  const engines = ENGINES.map(({ engine, ...badge }) => {
    const version = manifest.engines?.[engine];
    if (!version) throw new Error(`package.json does not declare engines.${engine}.`);
    return { ...badge, version };
  });
  return [...tools, ...engines];
}

/** Encodes a static shields.io badge segment, where `-` and `_` are separators. */
function badgeSegment(value: string): string {
  return encodeURIComponent(value.replaceAll('-', '--').replaceAll('_', '__'));
}

function escapeAttribute(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

export function renderStackBadges(badges: readonly StackBadge[]): string {
  const lines = badges.map((badge) => {
    const query = [
      ...(badge.logo ? [`logo=${badge.logo}`, 'logoColor=white'] : []),
      'style=flat-square'
    ].join('&');
    const src = `https://img.shields.io/badge/${badgeSegment(badge.label)}-${badgeSegment(badge.version)}-${badge.color}?${query}`;
    return `  <a href="${badge.href}"><img alt="${escapeAttribute(`${badge.label} ${badge.version}`)}" src="${escapeAttribute(src)}"></a>`;
  });
  return [STACK_BADGES_START, '<p align="center">', ...lines, '</p>', STACK_BADGES_END].join('\n');
}

/** Replaces the marked stack badge block in the README. */
export function replaceStackBadges(readme: string, block: string): string {
  const start = readme.indexOf(STACK_BADGES_START);
  const end = readme.indexOf(STACK_BADGES_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error('README.md is missing the stack badge markers.');
  }
  return readme.slice(0, start) + block + readme.slice(end + STACK_BADGES_END.length);
}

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

  const manifest = JSON.parse(await readFile(PACKAGE_JSON_PATH, 'utf8')) as PackageManifest;
  const readme = await readFile(README_PATH, 'utf8');
  await writeFile(
    README_PATH,
    replaceStackBadges(readme, renderStackBadges(readStackBadges(manifest))),
    'utf8'
  );
  console.log('[generate:readme] Wrote the README banners and stack badges.');
}

const isDirectExecution =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    console.error(`[generate:readme] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
