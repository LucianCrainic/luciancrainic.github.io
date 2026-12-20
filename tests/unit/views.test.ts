import {
  filterRepositoriesByView,
  getActiveNavigationHref,
  getRepositoryView,
  getSiteView,
  pathMatchLength,
  resolveSiteView,
  type RepositoryViewConfig,
  type SiteViewsConfig
} from '@/lib/views';

const views: SiteViewsConfig = {
  default: 'work',
  items: [
    {
      id: 'work',
      label: 'Work',
      description: 'Professional work.',
      home: '/',
      navigation: [
        { label: 'Home', href: '/' },
        { label: 'Projects', href: '/projects' },
        { label: 'About', href: '/about' },
        { label: 'GitHub', href: 'https://github.com/LucianCrainic' }
      ]
    },
    {
      id: 'research',
      label: 'Research',
      description: 'Studies and research.',
      home: '/research',
      navigation: [
        { label: 'Overview', href: '/research' },
        { label: 'Projects', href: '/research/projects' },
        { label: 'Blog', href: '/blog' }
      ]
    }
  ]
};

describe('site view resolution', () => {
  it('matches the root path only exactly', () => {
    expect(pathMatchLength('/', '/')).toBeGreaterThan(0);
    expect(pathMatchLength('/projects', '/')).toBe(-1);
    expect(pathMatchLength('/blog/post', '/blog')).toBe('/blog'.length);
    expect(pathMatchLength('/blogroll', '/blog')).toBe(-1);
    expect(pathMatchLength('/projects/', '/projects')).toBe('/projects'.length);
    expect(pathMatchLength('/projects', 'https://example.com/projects')).toBe(-1);
  });

  it.each([
    ['/', 'work'],
    ['/projects', 'work'],
    ['/projects/', 'work'],
    ['/about', 'work'],
    ['/research', 'research'],
    ['/research/', 'research'],
    ['/research/projects', 'research'],
    ['/blog', 'research'],
    ['/blog/understanding-llm-inference-bottlenecks', 'research'],
    ['/missing-page', 'work']
  ])('resolves %s to the %s view', (pathname, expected) => {
    expect(resolveSiteView(pathname, views).id).toBe(expected);
  });

  it('prefers the most specific navigation item', () => {
    const research = getSiteView(views, 'research');
    expect(getActiveNavigationHref('/research', research.navigation)).toBe('/research');
    expect(getActiveNavigationHref('/research/projects', research.navigation)).toBe(
      '/research/projects'
    );
    expect(getActiveNavigationHref('/blog/a-post', research.navigation)).toBe('/blog');
    expect(getActiveNavigationHref('/elsewhere', research.navigation)).toBeUndefined();
  });

  it('rejects unknown view ids', () => {
    expect(() => getSiteView({ ...views, items: views.items.slice(0, 1) }, 'research')).toThrow(
      'Site view "research" is not configured'
    );
  });
});

describe('repository view assignment', () => {
  const config: RepositoryViewConfig = {
    accounts: [
      { login: 'LucianCrainic', view: 'work' },
      { login: 'struggling-student', view: 'research' },
      { login: 'unassigned' }
    ],
    overrides: {
      'LucianCrainic/MSc-Thesis': { view: 'research' },
      'struggling-student/FSM2Suites': { view: 'work' },
      'LucianCrainic/JSONBro': {}
    }
  };

  it.each([
    ['LucianCrainic/robot-visual', 'LucianCrainic', 'work'],
    ['lucianCrainic/msc-thesis', 'LucianCrainic', 'research'],
    ['struggling-student/Tiny-ViT', 'struggling-student', 'research'],
    ['struggling-student/FSM2Suites', 'struggling-student', 'work'],
    ['LucianCrainic/JSONBro', 'LucianCrainic', 'work'],
    ['unassigned/tool', 'unassigned', 'research'],
    ['unknown/tool', 'unknown', 'research']
  ] as const)('assigns %s to the %s view', (fullName, accountLogin, expected) => {
    expect(getRepositoryView({ fullName, accountLogin }, config, 'research')).toBe(expected);
  });

  it('filters repositories by view without reordering them', () => {
    const repositories = [
      { fullName: 'LucianCrainic/robot-visual', accountLogin: 'LucianCrainic' },
      { fullName: 'LucianCrainic/MSc-Thesis', accountLogin: 'LucianCrainic' },
      { fullName: 'struggling-student/FSM2Suites', accountLogin: 'struggling-student' }
    ];

    expect(
      filterRepositoriesByView(repositories, 'work', config, 'work').map(
        (repository) => repository.fullName
      )
    ).toEqual(['LucianCrainic/robot-visual', 'struggling-student/FSM2Suites']);
  });
});
