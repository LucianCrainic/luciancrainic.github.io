import type { SiteConfig } from '../../config/schema';
import type { Repository } from '../../types/repository';
import { fetchGitHubRepositories, type FetchGitHubOptions, type GitHubCache } from './fetch';
import { applyRepositoryConfig, normalizeRepository } from './normalize';

export type SyncGitHubOptions = FetchGitHubOptions;

export interface SyncGitHubResult {
  repositories: Repository[];
  cache: GitHubCache;
}

export const syncGitHubRepositories = async (
  config: SiteConfig,
  options: SyncGitHubOptions = {}
): Promise<SyncGitHubResult> => {
  const enabledAccounts = config.github.accounts.filter((account) => account.enabled);
  if (enabledAccounts.length === 0) {
    throw new Error('No enabled GitHub accounts are configured');
  }

  const result = await fetchGitHubRepositories(enabledAccounts, options);
  const normalized = result.accounts.flatMap(({ account, repositories }) =>
    repositories.map((repository) => normalizeRepository(repository, account))
  );

  return {
    repositories: applyRepositoryConfig(normalized, config.github.repositories),
    cache: result.cache
  };
};
