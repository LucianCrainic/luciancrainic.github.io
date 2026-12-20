import {
  abbreviate,
  chronological,
  companyProgression,
  improvementTrajectories,
  logBarPercent,
  rolesUsing,
  shortRole
} from '@/lib/career';
import { loadSiteConfig } from '@/lib/config';
import { nextTabIndex } from '@/lib/tabs';

describe('career helpers', () => {
  const { experience } = loadSiteConfig({ fresh: true });

  it('orders roles from the earliest start and shortens SDET titles', () => {
    expect(chronological(experience).map((role) => shortRole(role.role))).toEqual([
      'Junior SDET',
      'SDET',
      'Test Lead'
    ]);
  });

  it('derives the promotion path from the current company', () => {
    expect(companyProgression(experience)).toMatchObject({
      company: 'ELT Group',
      promotions: 2,
      monthsToLatest: 21
    });
    expect(companyProgression([])).toBeNull();
  });

  it('joins a timed improvement across roles into one trajectory', () => {
    const [regression, ...rest] = improvementTrajectories(experience);

    expect(rest).toHaveLength(0);
    expect(regression?.id).toBe('full-regression');
    expect(regression?.points.map((point) => [point.role, point.label, point.hours])).toEqual([
      [null, '1 week', 168],
      ['Junior SDET', 'under 24 hours', 24],
      ['SDET', 'under 2 hours', 2]
    ]);
  });

  it('scales bars logarithmically with a visible minimum', () => {
    expect(logBarPercent(168, 168)).toBe(100);
    expect(logBarPercent(24, 168)).toBeGreaterThan(50);
    expect(logBarPercent(2, 168)).toBeLessThan(logBarPercent(24, 168));
    expect(logBarPercent(0.01, 168)).toBe(6);
  });

  it('finds the roles that used a tool, matching labels loosely', () => {
    expect(rolesUsing('GitLab CI/CD', experience)).toEqual([
      'elt-group-test-lead',
      'elt-group-sdet'
    ]);
    expect(rolesUsing('robot framework', experience)).toEqual([
      'elt-group-test-lead',
      'elt-group-junior-sdet'
    ]);
    expect(rolesUsing('PTC Windchill', experience)).toEqual([]);
  });

  it('splits text around known abbreviations', () => {
    expect(
      abbreviate('Radar ESM and RWR systems', [
        { term: 'ESM', expansion: 'Electronic Support Measures' },
        { term: 'RWR', expansion: 'Radar Warning Receiver' }
      ])
    ).toEqual([
      { text: 'Radar ', expansion: undefined },
      { text: 'ESM', expansion: 'Electronic Support Measures' },
      { text: ' and ', expansion: undefined },
      { text: 'RWR', expansion: 'Radar Warning Receiver' },
      { text: ' systems', expansion: undefined }
    ]);
    expect(abbreviate('No terms', [])).toEqual([{ text: 'No terms' }]);
  });
});

describe('tab keyboard model', () => {
  it('moves with arrows, wraps at both ends, and jumps with Home and End', () => {
    expect(nextTabIndex(0, 'ArrowRight', 3)).toBe(1);
    expect(nextTabIndex(2, 'ArrowRight', 3)).toBe(0);
    expect(nextTabIndex(0, 'ArrowLeft', 3)).toBe(2);
    expect(nextTabIndex(1, 'ArrowUp', 3)).toBe(0);
    expect(nextTabIndex(1, 'ArrowDown', 3)).toBe(2);
    expect(nextTabIndex(1, 'Home', 3)).toBe(0);
    expect(nextTabIndex(0, 'End', 3)).toBe(2);
    expect(nextTabIndex(0, 'End', 0)).toBe(-1);
  });
});
