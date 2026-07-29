import type { GitHubAccountConfig } from '../../config/schema';
import type { GitHubApiRepository } from '../../types/repository';

export interface GitHubPageCacheEntry {
  etag: string | null;
  repositories: GitHubApiRepository[];
  nextUrl: string | null;
  fetchedAt: string;
}

export interface GitHubCache {
  version: 1;
  pages: Record<string, GitHubPageCacheEntry>;
}

export interface AccountRepositoryResult {
  account: GitHubAccountConfig;
  repositories: GitHubApiRepository[];
}

export interface FetchGitHubOptions {
  fetchImpl?: typeof fetch;
  token?: string;
  cache?: GitHubCache;
  signal?: AbortSignal;
}

export interface FetchGitHubResult {
  accounts: AccountRepositoryResult[];
  cache: GitHubCache;
}

export const createEmptyGitHubCache = (): GitHubCache => ({
  version: 1,
  pages: {}
});

export const parseLinkHeader = (header: string | null): Record<string, string> => {
  if (!header) {
    return {};
  }

  const links: Record<string, string> = {};
  for (const part of header.split(',')) {
    const match = part.trim().match(/^<([^>]+)>\s*;\s*rel="([^"]+)"$/);
    if (!match) {
      continue;
    }

    const url = match[1];
    const relations = match[2];
    if (!url || !relations) {
      continue;
    }
    for (const relation of relations.split(/\s+/)) {
      links[relation] = url;
    }
  }
  return links;
};

export const buildAccountRepositoriesUrl = (account: GitHubAccountConfig): string => {
  const login = encodeURIComponent(account.login);
  const endpoint =
    account.type === 'organization'
      ? `https://api.github.com/orgs/${login}/repos`
      : `https://api.github.com/users/${login}/repos`;
  const url = new URL(endpoint);
  url.searchParams.set('per_page', '100');
  url.searchParams.set('sort', 'updated');
  url.searchParams.set('direction', 'desc');
  url.searchParams.set('type', account.type === 'organization' ? 'public' : 'owner');
  return url.toString();
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const isGitHubApiRepository = (value: unknown): value is GitHubApiRepository => {
  if (!isRecord(value) || !isRecord(value.owner)) {
    return false;
  }

  return (
    typeof value.id === 'number' &&
    typeof value.name === 'string' &&
    typeof value.full_name === 'string' &&
    typeof value.owner.login === 'string' &&
    typeof value.owner.type === 'string' &&
    (typeof value.description === 'string' || value.description === null) &&
    typeof value.html_url === 'string' &&
    (typeof value.homepage === 'string' || value.homepage === null) &&
    (typeof value.language === 'string' || value.language === null) &&
    (value.topics === undefined ||
      (Array.isArray(value.topics) &&
        value.topics.every((topic): topic is string => typeof topic === 'string'))) &&
    typeof value.stargazers_count === 'number' &&
    typeof value.forks_count === 'number' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string' &&
    (typeof value.pushed_at === 'string' || value.pushed_at === null) &&
    typeof value.archived === 'boolean' &&
    typeof value.fork === 'boolean' &&
    (value.license === null ||
      (isRecord(value.license) &&
        typeof value.license.name === 'string' &&
        (typeof value.license.spdx_id === 'string' || value.license.spdx_id === null))) &&
    typeof value.default_branch === 'string' &&
    typeof value.size === 'number'
  );
};

const parseRepositoryPage = (value: unknown, url: string): GitHubApiRepository[] => {
  if (!Array.isArray(value) || !value.every(isGitHubApiRepository)) {
    throw new Error(`GitHub returned an invalid repository response for ${url}`);
  }
  return value;
};

const cloneCache = (cache: GitHubCache | undefined): GitHubCache => ({
  version: 1,
  pages: { ...(cache?.pages ?? {}) }
});

const githubError = (response: Response, account: GitHubAccountConfig): Error => {
  const remaining = response.headers.get('x-ratelimit-remaining');
  const resetValue = Number(response.headers.get('x-ratelimit-reset'));
  const reset =
    Number.isFinite(resetValue) && resetValue > 0
      ? `; rate limit resets at ${new Date(resetValue * 1000).toISOString()}`
      : '';
  const rateLimit = remaining === '0' ? reset : '';
  return new Error(
    `GitHub request for ${account.login} failed with HTTP ${response.status}${rateLimit}`
  );
};

const fetchAccountRepositories = async (
  account: GitHubAccountConfig,
  options: FetchGitHubOptions,
  cache: GitHubCache
): Promise<GitHubApiRepository[]> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'luciancrainic.github.io repository sync',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const repositories: GitHubApiRepository[] = [];
  const visited = new Set<string>();
  let nextUrl: string | null = buildAccountRepositoriesUrl(account);

  while (nextUrl) {
    const pageUrl: string = nextUrl;
    if (visited.has(pageUrl)) {
      throw new Error(`GitHub pagination loop detected for ${account.login}`);
    }
    visited.add(pageUrl);

    const cachedPage: GitHubPageCacheEntry | undefined = cache.pages[pageUrl];
    const requestHeaders = { ...headers };
    if (cachedPage?.etag) {
      requestHeaders['If-None-Match'] = cachedPage.etag;
    }

    const response: Response = await fetchImpl(pageUrl, {
      headers: requestHeaders,
      signal: options.signal
    });

    let pageRepositories: GitHubApiRepository[];
    let pageNextUrl: string | null;

    if (response.status === 304) {
      if (!cachedPage) {
        throw new Error(`GitHub returned HTTP 304 without cached data for ${account.login}`);
      }
      pageRepositories = cachedPage.repositories;
      pageNextUrl = cachedPage.nextUrl;
    } else {
      if (!response.ok) {
        throw githubError(response, account);
      }

      pageRepositories = parseRepositoryPage(await response.json(), pageUrl);
      pageNextUrl = parseLinkHeader(response.headers.get('link')).next ?? null;
      cache.pages[pageUrl] = {
        etag: response.headers.get('etag'),
        repositories: pageRepositories,
        nextUrl: pageNextUrl,
        fetchedAt: new Date().toISOString()
      };
    }

    repositories.push(...pageRepositories);
    nextUrl = pageNextUrl;
  }

  return repositories;
};

export const fetchGitHubRepositories = async (
  accounts: readonly GitHubAccountConfig[],
  options: FetchGitHubOptions = {}
): Promise<FetchGitHubResult> => {
  const cache = cloneCache(options.cache);
  const results: AccountRepositoryResult[] = [];

  for (const account of accounts.filter((candidate) => candidate.enabled)) {
    results.push({
      account,
      repositories: await fetchAccountRepositories(account, options, cache)
    });
  }

  return { accounts: results, cache };
};
