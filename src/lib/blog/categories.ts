import type { BlogCategoryDefinition } from '../../types/blog';

export const BLOG_CATEGORIES: readonly BlogCategoryDefinition[] = [
  {
    id: 'work',
    label: 'Work',
    description: 'Software testing, automation, and engineering'
  },
  {
    id: 'personal',
    label: 'Personal',
    description: 'Personal experiences, learning, and reflections'
  },
  {
    id: 'passion',
    label: 'Passion',
    description: 'HPC, LLMs, systems, technology, and experimentation'
  }
] as const;

export const BLOG_CATEGORY_BY_ID = Object.fromEntries(
  BLOG_CATEGORIES.map((category) => [category.id, category])
) as Record<BlogCategoryDefinition['id'], (typeof BLOG_CATEGORIES)[number]>;
