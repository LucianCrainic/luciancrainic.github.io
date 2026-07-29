import { readFile } from 'node:fs/promises';

import { z } from 'zod';

import { REPOSITORY_CATEGORY_IDS, type Repository } from '../../types/repository';
import type { GitHubCache, GitHubPageCacheEntry } from './fetch';
import { createEmptyGitHubCache, isGitHubApiRepository } from './fetch';

const nullableString = z.string().nullable();

export const repositorySchema = z
  .object({
    id: z.number().int().nonnegative(),
    name: z.string(),
    fullName: z.string(),
    owner: z.string(),
    ownerType: z.enum(['user', 'organization']),
    accountLogin: z.string(),
    accountLabel: z.string(),
    title: z.string(),
    description: nullableString,
    githubUrl: z.url(),
    demoUrl: z.url().nullable(),
    language: nullableString,
    topics: z.array(z.string()),
    tags: z.array(z.string()),
    stars: z.number().int().nonnegative(),
    forks: z.number().int().nonnegative(),
    createdAt: z.string(),
    updatedAt: z.string(),
    pushedAt: nullableString,
    archived: z.boolean(),
    fork: z.boolean(),
    license: nullableString,
    defaultBranch: z.string(),
    visibility: z.enum(['public', 'private', 'internal']),
    sizeKb: z.number().int().nonnegative(),
    category: z.enum(REPOSITORY_CATEGORY_IDS),
    featured: z.boolean(),
    featuredOrder: z.number().int().positive().nullable(),
    icon: nullableString,
    accent: nullableString,
    image: nullableString,
    imageAlt: nullableString,
    hidden: z.boolean()
  })
  .strict();

const repositoryDataSchema = z.array(repositorySchema);

export const parseRepositoryData = (value: unknown, source = 'repository data'): Repository[] => {
  const result = repositoryDataSchema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid ${source}: ${details}`);
  }
  return result.data;
};

export const readRepositoryData = async (path: string): Promise<Repository[] | null> => {
  try {
    const contents = await readFile(path, 'utf8');
    return parseRepositoryData(JSON.parse(contents) as unknown, path);
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return null;
    }
    throw error;
  }
};

const isGitHubPageCacheEntry = (value: unknown): value is GitHubPageCacheEntry => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<GitHubPageCacheEntry>;
  return (
    (typeof candidate.etag === 'string' || candidate.etag === null) &&
    Array.isArray(candidate.repositories) &&
    candidate.repositories.every(isGitHubApiRepository) &&
    (typeof candidate.nextUrl === 'string' || candidate.nextUrl === null) &&
    typeof candidate.fetchedAt === 'string'
  );
};

export const parseGitHubCache = (value: unknown): GitHubCache => {
  if (typeof value !== 'object' || value === null) {
    return createEmptyGitHubCache();
  }

  const candidate = value as { version?: unknown; pages?: unknown };
  if (candidate.version !== 1 || typeof candidate.pages !== 'object' || !candidate.pages) {
    return createEmptyGitHubCache();
  }

  const pages = Object.fromEntries(
    Object.entries(candidate.pages).filter((entry): entry is [string, GitHubPageCacheEntry] =>
      isGitHubPageCacheEntry(entry[1])
    )
  );
  return { version: 1, pages };
};

export const readGitHubCache = async (path: string): Promise<GitHubCache> => {
  try {
    const contents = await readFile(path, 'utf8');
    return parseGitHubCache(JSON.parse(contents) as unknown);
  } catch {
    return createEmptyGitHubCache();
  }
};
