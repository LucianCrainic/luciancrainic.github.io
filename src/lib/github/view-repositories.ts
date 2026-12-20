import repositoriesData from '../../generated/repositories.json';
import type { SiteConfig } from '../../config/schema';
import type { Repository } from '../../types/repository';
import type { SiteViewId } from '../../types/view';
import { filterRepositoriesByView } from '../views';
import { applyRepositoryConfig } from './normalize';

/**
 * Returns the visible synchronized repositories that belong to one site view, in the
 * configured featured order.
 */
export const getViewRepositories = (config: SiteConfig, view: SiteViewId): Repository[] =>
  filterRepositoriesByView(
    applyRepositoryConfig(repositoriesData as Repository[], config.github.repositories).filter(
      (repository) => !repository.hidden
    ),
    view,
    {
      accounts: config.github.accounts,
      overrides: config.github.repositories.overrides
    },
    config.views.default
  );
