export const REPOSITORY_CATEGORY_IDS = [
  'testing-automation',
  'high-performance-computing',
  'artificial-intelligence',
  'systems-networking',
  'embedded-laboratory-systems',
  'academic-work',
  'developer-tools',
  'personal-projects',
  'archived-coursework'
] as const;

export type RepositoryCategoryId = (typeof REPOSITORY_CATEGORY_IDS)[number];
export type RepositoryOwnerType = 'user' | 'organization';
export type RepositoryVisibility = 'public' | 'private' | 'internal';

export interface GitHubApiRepository {
  id: number;
  node_id?: string;
  name: string;
  full_name: string;
  owner: {
    login: string;
    type: string;
  };
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  archived: boolean;
  fork: boolean;
  license: {
    name: string;
    spdx_id: string | null;
  } | null;
  default_branch: string;
  visibility?: string;
  private?: boolean;
  size: number;
}

export interface Repository {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  ownerType: RepositoryOwnerType;
  accountLogin: string;
  accountLabel: string;
  title: string;
  description: string | null;
  githubUrl: string;
  demoUrl: string | null;
  language: string | null;
  topics: string[];
  tags: string[];
  stars: number;
  forks: number;
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
  archived: boolean;
  fork: boolean;
  license: string | null;
  defaultBranch: string;
  visibility: RepositoryVisibility;
  sizeKb: number;
  category: RepositoryCategoryId;
  featured: boolean;
  featuredOrder: number | null;
  icon: string | null;
  accent: string | null;
  image: string | null;
  imageAlt: string | null;
  hidden: boolean;
}

export interface RepositoryFilters {
  query?: string;
  accounts?: readonly string[];
  languages?: readonly string[];
  topics?: readonly string[];
  categories?: readonly string[];
  includeArchived?: boolean;
  featuredOnly?: boolean;
}

export type RepositorySort = 'featured' | 'recent' | 'recently-updated' | 'alphabetical';

export interface RepositoryFacets {
  accounts: string[];
  languages: string[];
  topics: string[];
  categories: string[];
}
