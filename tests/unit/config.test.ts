import {
  loadSiteConfig,
  parseSiteConfig,
  parseSiteConfigYaml,
  SiteConfigError
} from '@/lib/config';
import { getViewRepositories } from '@/lib/github/view-repositories';

describe('site configuration', () => {
  it('loads and validates the checked-in YAML configuration', () => {
    const config = loadSiteConfig({ fresh: true });

    expect(config.identity.display_name).toBe('Lucian D. Crainic');
    expect(config.identity.full_name).toBe('Lucian Dorin Crainic');
    expect(config.identity.initials).toBe('LDC');
    expect(config.profile.homepage_headline).toBe('Engineering confidence. Measuring performance.');
    expect(config.profile.homepage_intro).toContain('Robot Framework, Python, and C++ simulators');
    expect(config.profile.homepage_intro).not.toContain('LLM inference');
    expect(config.profile.research_headline).toBe('Studying systems. Measuring inference.');
    expect(config.media.profile).toEqual({
      src: '/images/profile/lucian-crainic.webp',
      alt: 'Portrait of Lucian Dorin Crainic smiling, wearing a navy blazer over a light blue shirt'
    });
    expect(config.github.accounts.filter((account) => account.enabled)).toHaveLength(3);
    expect(config.github.repositories.featured).toEqual([
      'LucianCrainic/robotrun',
      'jsonbro-labs/JSONBro',
      'LucianCrainic/MSc-Thesis',
      'LucianCrainic/BSc-Thesis',
      'struggling-student/kathara-hw'
    ]);
    expect(config.views.default).toBe('work');
    expect(config.views.items.map((view) => [view.id, view.home])).toEqual([
      ['work', '/'],
      ['research', '/research']
    ]);
    expect(config.views.items.map((view) => view.navigation.map((item) => item.href))).toEqual([
      ['/', '/about', '/projects', '/cv'],
      ['/research', '/research/projects', '/blog']
    ]);
  });

  it('assigns highlights and GitHub accounts to site views', () => {
    const config = loadSiteConfig({ fresh: true });

    expect(config.highlights.map((highlight) => [highlight.id, highlight.view])).toEqual([
      ['robot-framework', 'work'],
      ['jsonbro', 'work'],
      ['jarvis', 'research'],
      ['tiny-vit', 'research']
    ]);
    expect(config.github.accounts.map((account) => [account.login, account.view])).toEqual([
      ['LucianCrainic', 'work'],
      ['struggling-student', 'research'],
      ['jsonbro-labs', 'work']
    ]);
    expect(config.github.repositories.overrides['LucianCrainic/MSc-Thesis']?.view).toBe('research');
  });

  it('gives each focus area its own demo', () => {
    const config = loadSiteConfig({ fresh: true });

    expect(config.focus_areas.map((area) => [area.id, area.demo.kind])).toEqual([
      ['verify', 'robot'],
      ['simulate', 'log'],
      ['automate', 'pipeline']
    ]);
    const pipeline = config.focus_areas[2]!.demo;
    expect(
      pipeline.kind === 'pipeline' && pipeline.stages.map((stage) => stage.jobs.length)
    ).toEqual([1, 3, 1]);
  });

  it('rejects a robot demo without a test cases section', () => {
    const config = structuredClone(loadSiteConfig());
    const verify = config.focus_areas[0]!;
    verify.demo = { kind: 'robot', file: 'T01.robot', source: '*** Keywords ***\nHelper' };

    expect(() => parseSiteConfig(config)).toThrow(SiteConfigError);
  });

  it('rejects a pipeline with a single stage', () => {
    const config = structuredClone(loadSiteConfig());
    config.focus_areas[2]!.demo = {
      kind: 'pipeline',
      ref: 'develop',
      stages: [{ name: 'test', jobs: ['suite'] }]
    };

    expect(() => parseSiteConfig(config)).toThrow(SiteConfigError);
  });

  it('rejects duplicate focus area ids', () => {
    const config = structuredClone(loadSiteConfig());
    config.focus_areas[1]!.id = 'verify';

    expect(() => parseSiteConfig(config)).toThrow(SiteConfigError);
  });

  it('lists the Robot Framework upstream and ecosystem tools in the Work view', () => {
    const config = loadSiteConfig({ fresh: true });
    const robot = config.highlights.find((highlight) => highlight.id === 'robot-framework');
    const workRepositories = new Set(
      getViewRepositories(config, 'work').map((repository) => repository.fullName)
    );

    expect(robot?.upstream?.repository).toBe('robotframework/robotframework');
    // RobotRun comes first, then an unannounced tool that is teased but not described.
    expect(robot?.ecosystem.map((entry) => (typeof entry === 'string' ? entry : entry.id))).toEqual(
      ['LucianCrainic/robotrun', 'unannounced']
    );
    expect(robot?.ecosystem[1]).toMatchObject({ status: 'secret' });
    expect(JSON.stringify(robot)).not.toContain('Robot Visual');
    for (const entry of robot?.ecosystem ?? []) {
      if (typeof entry === 'string') expect(workRepositories.has(entry), entry).toBe(true);
    }
    // Highlights without an ecosystem default to an empty list.
    expect(config.highlights.find((highlight) => highlight.id === 'jarvis')?.ecosystem).toEqual([]);
  });

  it('requires the default view to own the root path', () => {
    const config = structuredClone(loadSiteConfig());
    config.views.default = 'research';

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'views.default: The default view must exist and use "/" as its home'
    );
  });

  it('requires every view navigation to link to its home', () => {
    const config = structuredClone(loadSiteConfig());
    config.views.items[1]!.navigation = config.views.items[1]!.navigation.filter(
      (item) => item.href !== '/research'
    );

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'The research view navigation must link to its home "/research"'
    );
  });

  it('rejects a destination claimed by both views', () => {
    const config = structuredClone(loadSiteConfig());
    config.views.items[1]!.navigation.push({ label: 'CV', href: '/cv' });

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'Navigation destinations across views must be unique'
    );
  });

  it('rejects duplicate or missing views', () => {
    const config = structuredClone(loadSiteConfig());
    config.views.items[1]!.id = 'work';

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow('View ids must be unique');
  });

  it('validates the authorized CV-derived public content', () => {
    const config = loadSiteConfig({ fresh: true });
    const [lead, sdet, junior] = config.experience;
    const [masters, bachelors] = config.education;

    // Three roles at one company: two promotions in 21 months.
    expect(config.experience.map((role) => [role.role, role.start_date, role.current])).toEqual([
      ['Test Lead', { year: 2025, month: 10 }, true],
      ['Software Development Engineer in Test', { year: 2024, month: 9 }, false],
      ['Junior Software Development Engineer in Test', { year: 2024, month: 1 }, false]
    ]);
    expect(lead).toMatchObject({
      company: 'ELT Group',
      team: 'Radar ESM & RWR Systems',
      location: 'Rome, Italy',
      end_date: null
    });
    expect(lead?.responsibilities).toHaveLength(4);
    expect(lead?.abbreviations.map(({ term, expansion }) => [term, expansion])).toEqual([
      ['ESM', 'Electronic Support Measures'],
      ['RWR', 'Radar Warning Receiver']
    ]);
    expect(sdet?.end_date).toEqual({ year: 2025, month: 10 });
    expect(junior?.end_date).toEqual({ year: 2024, month: 9 });
    // The regression the CV tracks: 1 week, then under 24 hours, then under 2 hours.
    const regression = [junior, sdet].map((role) =>
      role?.improvements.find((item) => item.id === 'full-regression')
    );
    expect(regression.map((item) => [item?.before_hours, item?.after_hours])).toEqual([
      [168, 24],
      [24, 2]
    ]);

    expect(masters).toMatchObject({
      degree: 'M.Sc. in Computer Science',
      institution: 'Sapienza University of Rome',
      curriculum: 'Systems and Networking',
      start_date: { year: 2024, month: 10 },
      end_date: null,
      current: true
    });
    expect(masters?.thesis.title).toBe('LLM Inference on CPUs with High-Bandwidth Memory');

    expect(bachelors).toMatchObject({
      degree: 'B.Sc. in Computer Science',
      start_date: { year: 2020, month: 10 },
      end_date: { year: 2024, month: 3 },
      current: false
    });
    expect(bachelors?.thesis.repository).toBe('https://github.com/LucianCrainic/BSc-Thesis');
  });

  it('keeps thesis tools on the thesis and includes languages, interests, and highlights', () => {
    const config = loadSiteConfig({ fresh: true });

    expect(config.skills.filter((group) => group.context === 'academic')).toEqual([]);
    expect(config.education.find((entry) => entry.current)?.thesis.tools).toEqual([
      'Slurm',
      'vLLM',
      'llama.cpp',
      'PyTorch'
    ]);
    expect(config.languages).toEqual([
      { name: 'Italian', proficiency: 'Native' },
      { name: 'Romanian', proficiency: 'Native' },
      { name: 'English', proficiency: 'C1' }
    ]);
    expect(config.interests).toEqual([
      'Running',
      'Cycling',
      'Trekking',
      'Nature photography',
      'Urban photography'
    ]);
    expect(config.highlights.map((highlight) => highlight.id)).toEqual([
      'robot-framework',
      'jsonbro',
      'jarvis',
      'tiny-vit'
    ]);
  });

  it('publishes approved contact links without a phone field or telephone URI', () => {
    const config = loadSiteConfig({ fresh: true });
    const serialized = JSON.stringify(config).toLocaleLowerCase();

    expect(config.social.github).toBe('https://github.com/LucianCrainic');
    expect(config.social.linkedin).toBe(
      'https://www.linkedin.com/in/lucian-dorin-crainic-705510183/'
    );
    expect(config.social.email).toBe('crainic.lucian@gmail.com');
    expect(serialized).not.toContain('"phone"');
    expect(serialized).not.toContain('"telephone"');
    expect(serialized).not.toContain('tel:');
  });

  it('rejects end dates on current experience records', () => {
    const config = structuredClone(loadSiteConfig());
    config.experience[0]!.end_date = { year: 2026, month: 7 };

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'experience.0.end_date: Current experience must not define an end date'
    );
  });

  it('rejects improvements that set only one duration or do not get faster', () => {
    const halfTimed = structuredClone(loadSiteConfig());
    delete halfTimed.experience[1]!.improvements[0]!.after_hours;
    expect(() => parseSiteConfig(halfTimed, 'test.yml')).toThrow(
      'before_hours and after_hours must be set together'
    );

    const slower = structuredClone(loadSiteConfig());
    slower.experience[1]!.improvements[0]!.after_hours = 48;
    expect(() => parseSiteConfig(slower, 'test.yml')).toThrow(
      'An improvement must take less time after than before'
    );
  });

  it('rejects education ranges whose end precedes the start', () => {
    const config = structuredClone(loadSiteConfig());
    config.education[1]!.end_date = { year: 2019, month: 12 };

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'education.1.end_date: Education end date must not precede its start date'
    );
  });

  it('requires in-progress courses to be among the listed courses', () => {
    const config = structuredClone(loadSiteConfig());
    config.education[0]!.courses_in_progress = ['Quantum Computing'];

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'education.0.courses_in_progress.0: In-progress course "Quantum Computing" is not listed in courses'
    );
  });

  it('keeps each degree to a curated course selection', () => {
    const { education } = loadSiteConfig();
    for (const entry of education) {
      const total = entry.courses.reduce((sum, track) => sum + track.courses.length, 0);
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThanOrEqual(10);
    }
  });

  it('reports the complete path for invalid configuration values', () => {
    const config = structuredClone(loadSiteConfig());
    config.media.profile.alt = '';

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(SiteConfigError);
    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'media.profile.alt: A meaningful configured image requires descriptive alternative text'
    );
  });

  it('requires image_alt when a repository override configures an image', () => {
    const config = structuredClone(loadSiteConfig());
    config.github.repositories.overrides['LucianCrainic/MSc-Thesis'] = {
      image: '/images/projects/thesis.webp'
    };

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'github.repositories.overrides.LucianCrainic/MSc-Thesis.image_alt'
    );
  });

  it('rejects overrides for accounts that are not configured', () => {
    const config = structuredClone(loadSiteConfig());
    config.github.repositories.overrides['TypoOwner/project'] = {
      title: 'This override cannot be applied'
    };

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'Repository override owner "typoowner" is not a configured GitHub account'
    );
  });

  it('rejects unknown repository override categories', () => {
    const config = structuredClone(loadSiteConfig());
    config.github.repositories.overrides['LucianCrainic/MSc-Thesis'] = {
      category: 'high-performance-comptuing' as 'high-performance-computing'
    };

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'github.repositories.overrides.LucianCrainic/MSc-Thesis.category'
    );
  });

  it('requires at least one enabled GitHub account', () => {
    const config = structuredClone(loadSiteConfig());
    config.github.accounts.forEach((account) => {
      account.enabled = false;
    });

    expect(() => parseSiteConfig(config, 'test.yml')).toThrow(
      'github.accounts: At least one GitHub account must be enabled'
    );
  });

  it('rejects unknown YAML keys with a useful source name', () => {
    expect(() =>
      parseSiteConfigYaml(
        `
site:
  name: Example
unexpected: true
`,
        'invalid-site.yml'
      )
    ).toThrow(/Invalid site configuration \(invalid-site\.yml\)/);
  });
});
