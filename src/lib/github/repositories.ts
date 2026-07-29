import type {
  Repository,
  RepositoryFacets,
  RepositoryFilters,
  RepositorySort
} from '../../types/repository';

const compareText = (left: string, right: string): number =>
  left.localeCompare(right, 'en', { sensitivity: 'base' });

const activityTimestamp = (repository: Repository): number => {
  const value = repository.pushedAt ?? repository.updatedAt;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? 0 : timestamp;
};

const compareRecent = (left: Repository, right: Repository): number => {
  const activityDifference = activityTimestamp(right) - activityTimestamp(left);
  return activityDifference === 0 ? compareText(left.fullName, right.fullName) : activityDifference;
};

const compareFeatured = (left: Repository, right: Repository): number => {
  if (left.featured !== right.featured) {
    return left.featured ? -1 : 1;
  }

  if (left.featured && right.featured) {
    const leftOrder = left.featuredOrder ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = right.featuredOrder ?? Number.MAX_SAFE_INTEGER;
    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }
  }

  return compareRecent(left, right);
};

export const sortRepositories = (
  repositories: readonly Repository[],
  sort: RepositorySort = 'featured'
): Repository[] => {
  const sorted = [...repositories];

  switch (sort) {
    case 'alphabetical':
      return sorted.sort(
        (left, right) =>
          compareText(left.title, right.title) || compareText(left.fullName, right.fullName)
      );
    case 'recent':
    case 'recently-updated':
      return sorted.sort(compareRecent);
    case 'featured':
      return sorted.sort(compareFeatured);
  }
};

const normalizeSelection = (values: readonly string[] | undefined): Set<string> =>
  new Set((values ?? []).map((value) => value.toLocaleLowerCase()));

const matchesSelection = (selection: Set<string>, ...values: (string | null)[]): boolean =>
  selection.size === 0 ||
  values.some((value) => value !== null && selection.has(value.toLocaleLowerCase()));

export const filterRepositories = (
  repositories: readonly Repository[],
  filters: RepositoryFilters = {}
): Repository[] => {
  const accounts = normalizeSelection(filters.accounts);
  const languages = normalizeSelection(filters.languages);
  const topics = normalizeSelection(filters.topics);
  const categories = normalizeSelection(filters.categories);
  const queryTerms = (filters.query ?? '').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);

  return repositories.filter((repository) => {
    if (repository.hidden) {
      return false;
    }
    if (!filters.includeArchived && repository.archived) {
      return false;
    }
    if (filters.featuredOnly && !repository.featured) {
      return false;
    }
    if (
      !matchesSelection(
        accounts,
        repository.accountLogin,
        repository.accountLabel,
        repository.owner
      )
    ) {
      return false;
    }
    if (!matchesSelection(languages, repository.language)) {
      return false;
    }
    if (!matchesSelection(categories, repository.category)) {
      return false;
    }
    if (
      topics.size > 0 &&
      ![...repository.topics, ...repository.tags].some((topic) =>
        topics.has(topic.toLocaleLowerCase())
      )
    ) {
      return false;
    }

    if (queryTerms.length > 0) {
      const searchable = [
        repository.title,
        repository.name,
        repository.fullName,
        repository.owner,
        repository.accountLabel,
        repository.description ?? '',
        repository.language ?? '',
        repository.category,
        ...repository.topics,
        ...repository.tags
      ]
        .join(' ')
        .toLocaleLowerCase();

      if (!queryTerms.every((term) => searchable.includes(term))) {
        return false;
      }
    }

    return true;
  });
};

const sortedUnique = (values: Iterable<string>): string[] => {
  const unique = new Map<string, string>();
  for (const value of values) {
    const key = value.toLocaleLowerCase();
    if (!unique.has(key)) {
      unique.set(key, value);
    }
  }
  return [...unique.values()].sort(compareText);
};

export const getRepositoryFacets = (repositories: readonly Repository[]): RepositoryFacets => {
  const visible = repositories.filter((repository) => !repository.hidden);
  return {
    accounts: sortedUnique(visible.map((repository) => repository.accountLabel)),
    languages: sortedUnique(
      visible.flatMap((repository) => (repository.language ? [repository.language] : []))
    ),
    topics: sortedUnique(
      visible.flatMap((repository) => [...repository.topics, ...repository.tags])
    ),
    categories: sortedUnique(visible.map((repository) => repository.category))
  };
};
