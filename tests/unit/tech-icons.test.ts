import { loadSiteConfig } from '@/lib/config';
import {
  BRAND_MARKS,
  isNeutralBrandColor,
  normalizeTechLabel,
  resolveBrandMark
} from '@/lib/tech-icons';

describe('technology brand marks', () => {
  it('normalizes labels and GitHub topics to the same key', () => {
    expect(normalizeTechLabel('C++')).toBe('cplusplus');
    expect(normalizeTechLabel('GitLab CI/CD')).toBe('gitlabcicd');
    expect(normalizeTechLabel('Next.js')).toBe('nextjs');
    expect(normalizeTechLabel('Robot Framework')).toBe(normalizeTechLabel('robotframework'));
  });

  it('resolves every technology in the current role to a mark', () => {
    const config = loadSiteConfig({ fresh: true });
    const current = config.experience.find((item) => item.current);

    expect(current).toBeDefined();
    for (const technology of current!.technologies) {
      expect(resolveBrandMark(technology), technology).not.toBeNull();
    }
    expect(resolveBrandMark('GitLab CI/CD')?.title).toBe('GitLab');
    expect(resolveBrandMark('nextjs')?.title).toBe('Next.js');
    expect(resolveBrandMark('Test plans')).toBeNull();
  });

  it('ships well-formed 24 × 24 paths and hex colours', () => {
    for (const mark of Object.values(BRAND_MARKS)) {
      expect(mark.hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(mark.path).toMatch(/^[Mm]/);
    }
  });

  it('treats near-black brand colours as neutral so they follow the text colour', () => {
    expect(isNeutralBrandColor(BRAND_MARKS.robotframework.hex)).toBe(true);
    expect(isNeutralBrandColor(BRAND_MARKS.github.hex)).toBe(true);
    expect(isNeutralBrandColor(BRAND_MARKS.python.hex)).toBe(false);
    expect(isNeutralBrandColor(BRAND_MARKS.gitlab.hex)).toBe(false);
  });
});
