import { execFileSync } from 'node:child_process';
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

export const BANNER_THEMES = ['light', 'dark'] as const;
export type BannerTheme = (typeof BANNER_THEMES)[number];

/** The site's own light and dark tokens from `src/styles/global.css`. */
const PALETTES: Record<BannerTheme, Record<string, string>> = {
  light: {
    page: '#f6f6f3',
    surface: '#fdfdfb',
    bar: '#efefeb',
    text: '#17191d',
    soft: '#525761',
    faint: '#676c75',
    border: '#d9dad5',
    borderStrong: '#b9bcb7',
    accent: '#4d55d7',
    accentSoft: '#e8e9ff',
    accentText: '#3038a6',
    success: '#187653',
    cyan: '#0b7285',
    violet: '#8a2fc4',
    shadow: 'rgb(24 28 33 / 0.10)'
  },
  dark: {
    page: '#111316',
    surface: '#171a1e',
    bar: '#1c2025',
    text: '#eef0f3',
    soft: '#b5bac3',
    faint: '#858c98',
    border: '#2d3239',
    borderStrong: '#434a54',
    accent: '#8d93ff',
    accentSoft: '#242851',
    accentText: '#bcc0ff',
    success: '#68d4a9',
    cyan: '#5fd7e8',
    violet: '#cf8cff',
    shadow: 'rgb(0 0 0 / 0.45)'
  }
};

export interface StackEntry {
  key: string;
  value: string;
  /** The tool's own brand colour, shown as a gutter dot. */
  color: string;
}

export interface BannerData {
  release: string;
  stack: StackEntry[];
}

interface PackageManifest {
  packageManager?: string;
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** The tools that define the site, in the order the banner lists them. */
const STACK_SOURCES = [
  { key: 'framework', name: 'astro', dependency: 'astro', color: '#ff5d01' },
  { key: 'styling', name: 'tailwind', dependency: '@tailwindcss/vite', color: '#38bdf8' },
  { key: 'language', name: 'typescript', dependency: 'typescript', color: '#3178c6' },
  { key: 'graphics', name: 'three', dependency: 'three', color: '#a78bfa' },
  { key: 'testing', name: 'vitest', dependency: 'vitest', color: '#729b1b' },
  { key: 'browser', name: 'playwright', dependency: '@playwright/test', color: '#2ead33' }
] as const;

export function readStack(manifest: PackageManifest): StackEntry[] {
  const versions = { ...manifest.dependencies, ...manifest.devDependencies };
  const entries: StackEntry[] = STACK_SOURCES.map((source) => {
    const version = versions[source.dependency];
    if (!version) {
      throw new Error(`package.json does not declare ${source.dependency}.`);
    }
    return { key: source.key, value: `${source.name} ${version}`, color: source.color };
  });

  const node = manifest.engines?.['node']?.replace(/^>=\s*/, '≥');
  const pnpm = manifest.packageManager?.match(/^pnpm@(.+)$/)?.[1];
  if (node && pnpm) {
    entries.push({ key: 'runtime', value: `node ${node} · pnpm ${pnpm}`, color: '#5fa04e' });
  }

  return entries;
}

const SEMVER_TAG = /^\d+\.\d+\.\d+$/;

/** The newest semantic-version tag, which is what the deployed footer shows. */
export function latestReleaseTag(cwd = PROJECT_ROOT): string {
  const tags = execFileSync('git', ['tag', '--list', '--sort=-version:refname'], {
    cwd,
    encoding: 'utf8'
  })
    .split('\n')
    .map((tag) => tag.trim());
  const release = tags.find((tag) => SEMVER_TAG.test(tag));
  if (!release) {
    throw new Error('No semantic-version release tag was found. Pass --release <version>.');
  }
  return release;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const WIDTH = 1280;
const HEIGHT = 440;

export function renderReadmeBanner(theme: BannerTheme, data: BannerData): string {
  const c = PALETTES[theme];
  const release = escapeXml(data.release);

  const card = { x: 716, y: 40, width: 512, height: 360 };
  const lineHeight = 24;
  const firstLine = card.y + 44 + 34;
  const keyX = card.x + 46;
  const equalsX = card.x + 150;
  const valueX = card.x + 174;

  const tomlLine = (index: number, key: string, value: string, valueClass = 'str') =>
    `<text class="mono" y="${firstLine + index * lineHeight}"><tspan x="${keyX}" class="key">${escapeXml(key)}</tspan><tspan x="${equalsX}" class="faint">=</tspan><tspan x="${valueX}" class="${valueClass}">"${escapeXml(value)}"</tspan></text>`;

  const stackLines = data.stack.map((entry, index) => {
    const y = firstLine + (index + 2) * lineHeight;
    return `<circle cx="${card.x + 28}" cy="${y - 5}" r="4.5" fill="${entry.color}"/>
    ${tomlLine(index + 2, entry.key, entry.value)}`;
  });
  const releaseIndex = data.stack.length + 2;

  // Release pill: sized from the label so it fits monospace fallbacks too.
  const pillLabel = `release ${data.release}`;
  const pillWidth = Math.round(56 + pillLabel.length * 9.6);
  const pill = { x: 72, y: 352, height: 40 };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="title desc">
  <title id="title">Lucian D. Crainic — portfolio and technical blog, release ${release}</title>
  <desc id="desc">The LDC logo and name beside a terminal listing the site's stack: ${escapeXml(
    data.stack.map((entry) => entry.value).join(', ')
  )}. Deployed to GitHub Pages from tag ${release}.</desc>
  <defs>
    <style>
      .sans { font-family: Manrope, Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; }
      .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace; font-size: 15px; }
      .key { fill: ${c.text}; }
      .faint { fill: ${c.faint}; }
      .str { fill: ${c.success}; }
      .section { fill: ${c.violet}; font-weight: 700; }
      .tag { fill: ${c.accentText}; font-weight: 700; }
    </style>
    <clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="28"/></clipPath>
    <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="${c.accent}" stroke-opacity="0.13"/>
    </pattern>
    <radialGradient id="grid-fade" cx="0.3" cy="0.45" r="0.75">
      <stop offset="0" stop-color="#fff"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <mask id="grid-mask"><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid-fade)"/></mask>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${c.accent}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${c.accent}" stop-opacity="0"/>
    </radialGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="${c.shadow}"/>
    </filter>
    <clipPath id="card"><rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="18"/></clipPath>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${c.page}"/>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grid)" mask="url(#grid-mask)"/>
    <ellipse cx="300" cy="230" rx="360" ry="220" fill="url(#glow)"/>
  </g>
  <rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="27.5" fill="none" stroke="${c.border}"/>

  <svg x="72" y="58" width="108" height="64" viewBox="${LDC_LOGO_VIEW_BOX}" preserveAspectRatio="xMinYMid meet">
    <path d="${LDC_LOGO_PRIMARY_PATH}" fill="${c.text}" fill-rule="evenodd"/>
    <path d="${LDC_LOGO_ACCENT_PATH}" fill="${c.accent}" fill-rule="evenodd"/>
  </svg>

  <line x1="72" y1="171" x2="100" y2="171" stroke="${c.accentText}" stroke-width="1.5"/>
  <text class="mono" x="112" y="176" fill="${c.accentText}" font-size="14" font-weight="700" letter-spacing="2.4">PORTFOLIO · TECHNICAL BLOG</text>
  <text class="sans" x="70" y="242" fill="${c.text}" font-size="58" font-weight="800" letter-spacing="-0.9">Lucian D. Crainic</text>
  <text class="sans" fill="${c.soft}" font-size="21">
    <tspan x="72" y="286">Software quality, systems performance,</tspan>
    <tspan x="72" y="314">and careful technical experimentation.</tspan>
  </text>

  <rect x="${pill.x}" y="${pill.y}" width="${pillWidth}" height="${pill.height}" rx="20" fill="${c.accentSoft}" stroke="${c.accent}" stroke-opacity="0.45"/>
  <circle cx="${pill.x + 22}" cy="${pill.y + 20}" r="5" fill="${c.success}"/>
  <text class="mono" x="${pill.x + 36}" y="${pill.y + 25.5}"><tspan class="faint">release</tspan> <tspan class="tag">${release}</tspan></text>
  <text class="mono" x="${pill.x + pillWidth + 22}" y="${pill.y + 25.5}" fill="${c.soft}">luciancrainic.github.io ↗</text>

  <g filter="url(#shadow)">
    <rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="18" fill="${c.surface}"/>
  </g>
  <g clip-path="url(#card)">
    <rect x="${card.x}" y="${card.y}" width="${card.width}" height="44" fill="${c.bar}"/>
  </g>
  <line x1="${card.x}" y1="${card.y + 44.5}" x2="${card.x + card.width}" y2="${card.y + 44.5}" stroke="${c.border}"/>
  <rect x="${card.x + 0.5}" y="${card.y + 0.5}" width="${card.width - 1}" height="${card.height - 1}" rx="17.5" fill="none" stroke="${c.border}"/>
  <circle cx="${card.x + 24}" cy="${card.y + 22}" r="5.5" fill="${c.accent}"/>
  <circle cx="${card.x + 42}" cy="${card.y + 22}" r="5.5" fill="${c.borderStrong}"/>
  <circle cx="${card.x + 60}" cy="${card.y + 22}" r="5.5" fill="${c.borderStrong}"/>
  <text class="mono" x="${card.x + card.width / 2}" y="${card.y + 27}" fill="${c.faint}" font-size="13" text-anchor="middle">~/luciancrainic.github.io</text>

  <text class="mono" x="${card.x + 24}" y="${firstLine}"><tspan fill="${c.success}">❯</tspan> <tspan fill="${c.cyan}">cat stack.toml</tspan></text>
  <text class="mono section" x="${keyX}" y="${firstLine + lineHeight}">[stack]</text>
  ${stackLines.join('\n  ')}
  <text class="mono section" x="${keyX}" y="${firstLine + releaseIndex * lineHeight}">[release]</text>
  ${tomlLine(releaseIndex + 1, 'tag', data.release, 'tag')}
  ${tomlLine(releaseIndex + 2, 'deploy', 'github pages')}
</svg>
`;
}

function parseReleaseArgument(argv: readonly string[]): string | undefined {
  const index = argv.indexOf('--release');
  if (index === -1) return undefined;
  const release = argv[index + 1];
  if (!release || !SEMVER_TAG.test(release)) {
    throw new Error('--release expects a version such as 1.4.0.');
  }
  return release;
}

async function main(): Promise<void> {
  const manifest = JSON.parse(
    await readFile(path.join(PROJECT_ROOT, 'package.json'), 'utf8')
  ) as PackageManifest;
  const data: BannerData = {
    release: parseReleaseArgument(process.argv.slice(2)) ?? latestReleaseTag(),
    stack: readStack(manifest)
  };

  await mkdir(README_BANNER_DIRECTORY, { recursive: true });
  await Promise.all(
    BANNER_THEMES.map((theme) =>
      writeFile(
        path.join(README_BANNER_DIRECTORY, `banner-${theme}.svg`),
        renderReadmeBanner(theme, data),
        'utf8'
      )
    )
  );
  console.log(`[generate:readme-banner] Wrote light and dark banners for release ${data.release}.`);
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
