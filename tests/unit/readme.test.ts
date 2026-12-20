import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { LDC_LOGO_PRIMARY_PATH } from '../../src/components/brand/logo-geometry';
import {
  BANNER_THEMES,
  PACKAGE_JSON_PATH,
  README_BANNER_DIRECTORY,
  README_PATH,
  STACK_BADGES_END,
  STACK_BADGES_START,
  readStackBadges,
  renderReadmeBanner,
  renderStackBadges,
  replaceStackBadges,
  type PackageManifest
} from '../../scripts/generate-readme';

const manifest: PackageManifest = {
  engines: { node: '>=22.12.0', pnpm: '>=11.0.0' },
  dependencies: { astro: '7.1.6', '@tailwindcss/vite': '4.3.3', three: '0.187.0' },
  devDependencies: { typescript: '6.0.3', vitest: '4.1.10', '@playwright/test': '1.62.0' }
};

describe('README banner', () => {
  it('renders an accessible banner with the logo and name in both themes', () => {
    for (const theme of BANNER_THEMES) {
      const svg = renderReadmeBanner(theme);
      expect(svg).toMatch(/^<svg [^>]*role="img" aria-labelledby="title"/);
      expect(svg).toContain('<title id="title">Lucian D. Crainic');
      expect(svg).toContain(LDC_LOGO_PRIMARY_PATH);
      expect(svg).toContain('>Lucian D. Crainic</text>');
    }
    expect(renderReadmeBanner('light')).toContain('#f6f6f3');
    expect(renderReadmeBanner('dark')).toContain('#111316');
  });

  it('keeps the committed banners in step with the generator', async () => {
    for (const theme of BANNER_THEMES) {
      const committed = await readFile(
        path.join(README_BANNER_DIRECTORY, `banner-${theme}.svg`),
        'utf8'
      );
      expect(committed).toBe(renderReadmeBanner(theme));
    }
  });
});

describe('README stack badges', () => {
  it('reads tool versions and engine requirements from package.json', () => {
    expect(readStackBadges(manifest).map((badge) => `${badge.label} ${badge.version}`)).toEqual([
      'astro 7.1.6',
      'typescript 6.0.3',
      'tailwind css 4.3.3',
      'three.js 0.187.0',
      'vitest 4.1.10',
      'playwright 1.62.0',
      'node >=22.12.0',
      'pnpm >=11.0.0'
    ]);
  });

  it('fails when a listed tool is no longer declared', () => {
    const { three: _three, ...dependencies } = manifest.dependencies!;
    expect(() => readStackBadges({ ...manifest, dependencies })).toThrow('three');
  });

  it('encodes static badge segments and escapes HTML attributes', () => {
    const block = renderStackBadges([
      { label: 'tool_x', version: '>=1.0.0-rc', color: '000000', href: 'https://example.com/' }
    ]);
    expect(block).toContain('https://img.shields.io/badge/tool__x-%3E%3D1.0.0--rc-000000?');
    expect(block).toContain('alt="tool_x >=1.0.0-rc"');
    expect(block.startsWith(STACK_BADGES_START)).toBe(true);
    expect(block.endsWith(STACK_BADGES_END)).toBe(true);
  });

  it('replaces only the marked block', () => {
    const readme = `before\n${STACK_BADGES_START}\nold\n${STACK_BADGES_END}\nafter`;
    expect(replaceStackBadges(readme, 'new')).toBe('before\nnew\nafter');
    expect(() => replaceStackBadges('no markers', 'new')).toThrow('markers');
  });

  it('keeps the committed README badges in step with package.json', async () => {
    const packageJson = JSON.parse(await readFile(PACKAGE_JSON_PATH, 'utf8')) as PackageManifest;
    const readme = await readFile(README_PATH, 'utf8');
    expect(readme).toContain(renderStackBadges(readStackBadges(packageJson)));
  });
});
