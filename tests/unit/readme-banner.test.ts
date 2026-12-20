import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  BANNER_THEMES,
  README_BANNER_DIRECTORY,
  readStack,
  renderReadmeBanner
} from '../../scripts/generate-readme-banner';

const manifest = {
  packageManager: 'pnpm@11.18.0',
  engines: { node: '>=22.12.0' },
  dependencies: {
    astro: '7.1.6',
    '@tailwindcss/vite': '4.3.3',
    three: '0.187.0'
  },
  devDependencies: {
    typescript: '6.0.3',
    vitest: '4.1.10',
    '@playwright/test': '1.62.0'
  }
};

describe('README banner', () => {
  it('reads the stack versions from package.json', () => {
    expect(readStack(manifest).map((entry) => `${entry.key}: ${entry.value}`)).toEqual([
      'framework: astro 7.1.6',
      'styling: tailwind 4.3.3',
      'language: typescript 6.0.3',
      'graphics: three 0.187.0',
      'testing: vitest 4.1.10',
      'browser: playwright 1.62.0',
      'runtime: node ≥22.12.0 · pnpm 11.18.0'
    ]);
  });

  it('fails when a listed tool is no longer a dependency', () => {
    const { three: _three, ...dependencies } = manifest.dependencies;
    expect(() => readStack({ ...manifest, dependencies })).toThrow('three');
  });

  it('renders both themes with the release and every stack entry', () => {
    const data = { release: '1.4.0', stack: readStack(manifest) };
    for (const theme of BANNER_THEMES) {
      const svg = renderReadmeBanner(theme, data);
      expect(svg).toMatch(/^<svg [^>]*role="img"/);
      expect(svg).toContain('<title id="title">');
      expect(svg).toContain('release 1.4.0');
      for (const entry of data.stack) {
        expect(svg).toContain(entry.value);
      }
    }
    expect(renderReadmeBanner('light', data)).toContain('#f6f6f3');
    expect(renderReadmeBanner('dark', data)).toContain('#111316');
  });

  it('escapes markup in rendered values', () => {
    const svg = renderReadmeBanner('light', {
      release: '1.0.0',
      stack: [{ key: 'tool', value: 'a <b> & "c"', color: '#000' }]
    });
    expect(svg).toContain('a &lt;b&gt; &amp; &quot;c&quot;');
    expect(svg).not.toContain('a <b>');
  });

  it('keeps the committed banners in step with package.json', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(README_BANNER_DIRECTORY, '..', '..', 'package.json'), 'utf8')
    ) as Parameters<typeof readStack>[0];
    const committedRelease = (
      await readFile(path.join(README_BANNER_DIRECTORY, 'banner-light.svg'), 'utf8')
    ).match(/release (\d+\.\d+\.\d+)<\/title>/)?.[1];
    expect(committedRelease).toBeDefined();

    for (const theme of BANNER_THEMES) {
      const committed = await readFile(
        path.join(README_BANNER_DIRECTORY, `banner-${theme}.svg`),
        'utf8'
      );
      expect(committed).toBe(
        renderReadmeBanner(theme, { release: committedRelease!, stack: readStack(packageJson) })
      );
    }
  });
});
