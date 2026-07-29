import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  LDC_LOGO_ACCENT_PATH,
  LDC_LOGO_PRIMARY_PATH,
  LDC_LOGO_VIEW_BOX
} from '@/components/brand/logo-geometry';

const logoComponent = readFileSync(
  resolve(process.cwd(), 'src/components/brand/Logo.astro'),
  'utf8'
);

describe('LDC brand mark', () => {
  it('preserves the supplied vector geometry on a tightly cropped transparent canvas', () => {
    expect(LDC_LOGO_PRIMARY_PATH).toContain('M 1022 749');
    expect(LDC_LOGO_PRIMARY_PATH).toContain('M 283 394');
    expect(LDC_LOGO_ACCENT_PATH).toBe('M 725 569 L 727 607 L 787 607 L 787 569 Z');
    expect(LDC_LOGO_VIEW_BOX).toBe('259 369 787 467');
    expect(logoComponent).not.toMatch(/<rect\b/);
  });

  it('inherits primary and accent colors from the active theme', () => {
    expect(logoComponent).toContain('--logo-primary: var(--text, currentColor)');
    expect(logoComponent).toContain('--logo-accent: var(--accent, currentColor)');
    expect(logoComponent).toContain('fill: var(--logo-primary, currentColor)');
    expect(logoComponent).toContain('fill: var(--logo-accent, currentColor)');
  });

  it('supports meaningful and decorative accessible modes', () => {
    expect(logoComponent).toContain("role={decorative ? undefined : 'img'}");
    expect(logoComponent).toContain("aria-hidden={decorative ? 'true' : undefined}");
    expect(logoComponent).toContain('<title>{label}</title>');
    expect(logoComponent).toContain('<desc>');
  });

  it('limits its intro to one session and provides a reduced-motion final state', () => {
    expect(logoComponent).toContain("sessionStorage.setItem(LOGO_INTRO_KEY, 'true')");
    expect(logoComponent).toContain('IntersectionObserver');
    expect(logoComponent).toContain("data-logo-visible='false'");
    expect(logoComponent).toContain('prefers-reduced-motion: reduce');
    expect(logoComponent).toContain('animation-play-state: paused');
  });
});
