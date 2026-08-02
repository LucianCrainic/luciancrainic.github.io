import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { LDC_LOGO_ACCENT_PATH, LDC_LOGO_PRIMARY_PATH } from '@/components/brand/logo-geometry';

const projectPath = (...segments: string[]) => resolve(process.cwd(), ...segments);
const favicon = readFileSync(projectPath('public/favicon.svg'), 'utf8');
const baseLayout = readFileSync(projectPath('src/layouts/BaseLayout.astro'), 'utf8');
const manifest = JSON.parse(readFileSync(projectPath('public/manifest.webmanifest'), 'utf8')) as {
  icons?: Array<{ src?: string; sizes?: string; type?: string; purpose?: string }>;
};

const expectedPngIcons = [
  { path: 'public/favicon-16x16.png', size: 16 },
  { path: 'public/favicon-32x32.png', size: 32 },
  { path: 'public/apple-touch-icon.png', size: 180 },
  { path: 'public/icon-192.png', size: 192 },
  { path: 'public/icon-512.png', size: 512 }
] as const;

function readPngDimensions(path: string): { width: number; height: number } {
  const buffer = readFileSync(projectPath(path));
  const expectedSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  expect(buffer.subarray(0, 8).equals(expectedSignature)).toBe(true);

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

describe('favicon and application icons', () => {
  it('uses the cleaned LDC geometry in a dedicated high-contrast square composition', () => {
    expect(favicon).toContain(LDC_LOGO_PRIMARY_PATH);
    expect(favicon).toContain(LDC_LOGO_ACCENT_PATH);
    expect(favicon).toMatch(
      /<rect\b(?=[^>]*\bwidth="512")(?=[^>]*\bheight="512")(?=[^>]*\bfill="#111316")[^>]*\/>/
    );
    expect(favicon).toContain('fill="#f6f6f3"');
    expect(favicon).toContain('fill="#8d93ff"');
    expect(favicon).not.toMatch(/<rect\b[^>]*\bfill="(?:white|#fff(?:fff)?)"/i);
    expect(favicon).not.toMatch(/Lucian|Crainic/i);
    expect(favicon).not.toMatch(/<(?:image|text)\b/i);
  });

  it.each(expectedPngIcons)('$path is a valid $size × $size PNG', ({ path, size }) => {
    expect(readPngDimensions(path)).toEqual({ width: size, height: size });
  });

  it('exposes raster fallbacks, an Apple touch icon, and installable manifest icons', () => {
    expect(baseLayout).toContain(
      '<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg?v=ldc-2026" />'
    );
    expect(baseLayout).toContain(
      '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />'
    );
    expect(baseLayout).toContain(
      '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />'
    );
    expect(baseLayout).toContain(
      '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />'
    );
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: '/favicon.svg',
          sizes: 'any',
          type: 'image/svg+xml'
        }),
        expect.objectContaining({
          src: '/icon-192.png',
          sizes: '192x192',
          type: 'image/png'
        }),
        expect.objectContaining({
          src: '/icon-512.png',
          sizes: '512x512',
          type: 'image/png'
        })
      ])
    );
  });
});
