import type { RepositoryCategoryId } from '../../types/repository';

import { REPOSITORY_CATEGORIES, getRepositoryCategoryLabel } from './categories';

export const REPOSITORY_CATEGORY_LABELS = Object.fromEntries(
  REPOSITORY_CATEGORIES.map((category) => [category.id, category.label])
) as Record<RepositoryCategoryId, string>;

export { getRepositoryCategoryLabel };
