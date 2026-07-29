import type {
  GitHubAccountConfig,
  RepositoryConfig,
  RepositoryOverride
} from '../../config/schema';
import type { GitHubApiRepository, Repository, RepositoryVisibility } from '../../types/repository';
import { categorizeRepository } from './categories';
import { sortRepositories } from './repositories';

const normalizedKey = (value: string): string => value.toLocaleLowerCase();

const uniqueStrings = (values: readonly string[]): string[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = normalizedKey(value);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const normalizeVisibility = (repository: GitHubApiRepository): RepositoryVisibility => {
  if (repository.visibility === 'private' || repository.private === true) {
    return 'private';
  }
  if (repository.visibility === 'internal') {
    return 'internal';
  }
  return 'public';
};

const normalizeOptionalUrl = (value: string | null | undefined): string | null => {
  const normalized = value?.trim();
  if (!normalized || !URL.canParse(normalized)) {
    return null;
  }

  const protocol = new URL(normalized).protocol;
  return protocol === 'http:' || protocol === 'https:' ? normalized : null;
};

export const normalizeRepository = (
  repository: GitHubApiRepository,
  account: GitHubAccountConfig
): Repository => {
  const topics = uniqueStrings(repository.topics ?? []);

  return {
    id: repository.id,
    name: repository.name,
    fullName: repository.full_name,
    owner: repository.owner.login,
    ownerType: account.type,
    accountLogin: account.login,
    accountLabel: account.label,
    title: repository.name,
    description: repository.description,
    githubUrl: repository.html_url,
    demoUrl: normalizeOptionalUrl(repository.homepage),
    language: repository.language,
    topics,
    tags: [...topics],
    stars: repository.stargazers_count,
    forks: repository.forks_count,
    createdAt: repository.created_at,
    updatedAt: repository.updated_at,
    pushedAt: repository.pushed_at,
    archived: repository.archived,
    fork: repository.fork,
    license: repository.license?.spdx_id ?? repository.license?.name ?? null,
    defaultBranch: repository.default_branch,
    visibility: normalizeVisibility(repository),
    sizeKb: repository.size,
    category: categorizeRepository(repository),
    featured: false,
    featuredOrder: null,
    icon: null,
    accent: null,
    image: null,
    imageAlt: null,
    hidden: false
  };
};

export const applyRepositoryOverride = (
  repository: Repository,
  override: RepositoryOverride | undefined
): Repository => {
  if (!override) {
    return repository;
  }

  return {
    ...repository,
    title: override.title ?? repository.title,
    description:
      override.description === undefined ? repository.description : override.description || null,
    category: override.category ?? repository.category,
    featured: repository.featured || override.featured_order !== undefined,
    featuredOrder: override.featured_order ?? repository.featuredOrder,
    tags: override.tags ? uniqueStrings(override.tags) : repository.tags,
    icon: override.icon ?? repository.icon,
    accent: override.accent ?? repository.accent,
    image: override.image ?? repository.image,
    imageAlt: override.image_alt ?? repository.imageAlt,
    demoUrl:
      override.demo_url === undefined
        ? repository.demoUrl
        : normalizeOptionalUrl(override.demo_url),
    hidden: override.hidden ?? repository.hidden
  };
};

export const applyRepositoryConfig = (
  repositories: readonly Repository[],
  config: RepositoryConfig
): Repository[] => {
  const excluded = new Set(config.exclude.map(normalizedKey));
  const featuredOrder = new Map(
    config.featured.map((fullName, index) => [normalizedKey(fullName), index + 1])
  );
  const overrides = new Map(
    Object.entries(config.overrides).map(([fullName, override]) => [
      normalizedKey(fullName),
      override
    ])
  );
  const deduplicated = new Map<string, Repository>();

  for (const repository of repositories) {
    const key = normalizedKey(repository.fullName);
    if (excluded.has(key)) {
      continue;
    }
    if (!config.include_forks && repository.fork) {
      continue;
    }
    if (!config.include_archived && repository.archived) {
      continue;
    }
    if (config.visibility === 'public' && repository.visibility !== 'public') {
      continue;
    }

    const configuredFeaturedOrder = featuredOrder.get(key);
    const featuredRepository: Repository =
      configuredFeaturedOrder === undefined
        ? repository
        : {
            ...repository,
            featured: true,
            featuredOrder: configuredFeaturedOrder
          };
    const configuredRepository = applyRepositoryOverride(featuredRepository, overrides.get(key));

    if (!configuredRepository.hidden) {
      deduplicated.set(key, configuredRepository);
    }
  }

  return sortRepositories([...deduplicated.values()], 'featured');
};

export const applyRepositoryConfiguration = applyRepositoryConfig;
