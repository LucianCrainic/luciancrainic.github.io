import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { LDC_LOGO_PRIMARY_PATH } from '../../src/components/brand/logo-geometry';
import {
  BANNER_THEMES,
  README_BANNER_DIRECTORY,
  renderReadmeBanner
} from '../../scripts/generate-readme-banner';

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
