import type { GitHubAccountConfig, RepositoryConfig } from '@/config/schema';
import {
  applyRepositoryConfig,
  buildAccountRepositoriesUrl,
  categorizeRepository,
  fetchGitHubRepositories,
  filterRepositories,
  GITHUB_LANGUAGE_COLORS,
  getLanguageColor,
  getRepositoryFacets,
  normalizeRepository,
  sortRepositories
} from '@/lib/github';
import type { GitHubApiRepository, Repository } from '@/types/repository';

const account: GitHubAccountConfig = {
  login: 'example',
  type: 'user',
  label: 'Personal',
  enabled: true
};

const apiRepository = (
  values: Partial<GitHubApiRepository> & Pick<GitHubApiRepository, 'id' | 'name'>
): GitHubApiRepository => {
  const { id, name, ...overrides } = values;
  return {
    id,
    name,
    full_name: `example/${name}`,
    owner: { login: 'example', type: 'User' },
    description: null,
    html_url: `https://github.com/example/${name}`,
    homepage: null,
    language: 'Python',
    topics: [],
    stargazers_count: 0,
    forks_count: 0,
    created_at: '2025-01-01T00:00:00Z',
    updated_at: '2025-01-02T00:00:00Z',
    pushed_at: '2025-01-02T00:00:00Z',
    archived: false,
    fork: false,
    license: null,
    default_branch: 'main',
    visibility: 'public',
    private: false,
    size: 64,
    ...overrides
  };
};

const config = (values: Partial<RepositoryConfig> = {}): RepositoryConfig => ({
  visibility: 'public',
  include_forks: false,
  include_archived: true,
  archived_default_visible: false,
  exclude: [],
  featured: [],
  overrides: {},
  ...values
});

describe('repository language colors', () => {
  it('uses the approved GitHub palette and a deterministic theme fallback', () => {
    expect(GITHUB_LANGUAGE_COLORS).toMatchObject({
      TypeScript: '#3178c6',
      Python: '#3572A5',
      'C++': '#f34b7d',
      TeX: '#3D6117',
      'BibTeX Style': '#778899'
    });
    expect(new Set(Object.values(GITHUB_LANGUAGE_COLORS)).size).toBe(
      Object.keys(GITHUB_LANGUAGE_COLORS).length
    );
    expect(getLanguageColor('Python')).toBe('#3572A5');
    expect(getLanguageColor('Future Language')).toBe('var(--text-faint)');
    expect(getLanguageColor(undefined)).toBe('var(--text-faint)');
  });
});

describe('repository normalization and configuration', () => {
  it('categorizes repositories from conservative API metadata', () => {
    expect(
      categorizeRepository(
        apiRepository({
          id: 1,
          name: 'cpu-memory-benchmark',
          description: 'Memory bandwidth benchmark',
          topics: ['hpc']
        })
      )
    ).toBe('high-performance-computing');
    expect(
      categorizeRepository(apiRepository({ id: 2, name: 'instrument-control', topics: ['pyvisa'] }))
    ).toBe('embedded-laboratory-systems');
  });

  it('applies YAML exclusions and overrides before deterministic sorting', () => {
    const recent = normalizeRepository(
      apiRepository({
        id: 1,
        name: 'recent',
        updated_at: '2026-06-01T00:00:00Z',
        pushed_at: '2026-06-01T00:00:00Z'
      }),
      account
    );
    const featured = normalizeRepository(
      apiRepository({
        id: 2,
        name: 'featured',
        homepage: 'https://api.example.test',
        updated_at: '2025-01-01T00:00:00Z'
      }),
      account
    );
    const excluded = normalizeRepository(apiRepository({ id: 3, name: 'excluded' }), account);
    const fork = normalizeRepository(apiRepository({ id: 4, name: 'fork', fork: true }), account);

    const result = applyRepositoryConfig(
      [recent, featured, excluded, fork],
      config({
        exclude: ['example/excluded'],
        featured: ['example/featured'],
        overrides: {
          'example/featured': {
            title: 'Configured title',
            description: 'Configured description',
            category: 'academic-work',
            featured_order: 7,
            tags: ['Configured'],
            demo_url: ''
          }
        }
      })
    );

    expect(result.map((repository) => repository.fullName)).toEqual([
      'example/featured',
      'example/recent'
    ]);
    expect(result[0]).toMatchObject({
      title: 'Configured title',
      description: 'Configured description',
      category: 'academic-work',
      featured: true,
      featuredOrder: 7,
      tags: ['Configured'],
      demoUrl: null
    });
  });
});

describe('repository collection utilities', () => {
  let repositories: Repository[];

  beforeEach(() => {
    repositories = [
      normalizeRepository(
        apiRepository({
          id: 1,
          name: 'testing-tool',
          description: 'Robot Framework visual testing',
          topics: ['robot-framework'],
          updated_at: '2026-05-01T00:00:00Z'
        }),
        account
      ),
      normalizeRepository(
        apiRepository({
          id: 2,
          name: 'old-course',
          language: 'C++',
          archived: true,
          updated_at: '2023-01-01T00:00:00Z'
        }),
        { ...account, login: 'academic', label: 'Academic' }
      )
    ];
  });

  it('combines search and facet filters and hides archived data by default', () => {
    expect(filterRepositories(repositories)).toHaveLength(1);
    expect(
      filterRepositories(repositories, {
        query: 'robot visual',
        languages: ['python'],
        topics: ['robot-framework']
      }).map((repository) => repository.name)
    ).toEqual(['testing-tool']);
    expect(filterRepositories(repositories, { includeArchived: true })).toHaveLength(2);
  });

  it('sorts without mutating source data and derives stable facets', () => {
    const original = [...repositories];
    const sorted = sortRepositories(repositories, 'alphabetical');

    expect(repositories).toEqual(original);
    expect(sorted.map((repository) => repository.name)).toEqual(['old-course', 'testing-tool']);
    expect(getRepositoryFacets(repositories)).toMatchObject({
      accounts: ['Academic', 'Personal'],
      languages: ['C++', 'Python'],
      categories: ['archived-coursework', 'testing-automation']
    });
  });
});

describe('GitHub API fetching', () => {
  it('generates the correct public API URL for each account type', () => {
    expect(buildAccountRepositoriesUrl(account)).toContain('/users/example/repos?');
    expect(
      buildAccountRepositoriesUrl({
        ...account,
        type: 'organization',
        login: 'example-org'
      })
    ).toContain('/orgs/example-org/repos?');
  });

  it('follows Link pagination and reuses ETag-cached pages on HTTP 304', async () => {
    const secondUrl = 'https://api.github.com/users/example/repos?page=2&per_page=100';
    const first = apiRepository({ id: 1, name: 'first' });
    const second = apiRepository({ id: 2, name: 'second' });
    const firstFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([first]), {
          headers: {
            ETag: '"page-one"',
            Link: `<${secondUrl}>; rel="next"`
          }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([second]), {
          headers: { ETag: '"page-two"' }
        })
      );

    const initial = await fetchGitHubRepositories([account], { fetchImpl: firstFetch });
    expect(initial.accounts[0]?.repositories.map((repository) => repository.name)).toEqual([
      'first',
      'second'
    ]);

    const cachedFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(new Response(null, { status: 304 }));
    const cached = await fetchGitHubRepositories([account], {
      fetchImpl: cachedFetch,
      cache: initial.cache
    });

    expect(cached.accounts[0]?.repositories).toHaveLength(2);
    const headers = cachedFetch.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['If-None-Match']).toBe('"page-one"');
  });

  it('reports rate-limit failures without including credentials', async () => {
    const token = 'secret-token-that-must-not-leak';
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: `token ${token}` }), {
        status: 403,
        headers: {
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': '1893456000'
        }
      })
    );

    let message = '';
    try {
      await fetchGitHubRepositories([account], { fetchImpl: fetchMock, token });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain('HTTP 403');
    expect(message).toContain('rate limit resets at');
    expect(message).not.toContain(token);
  });
});
