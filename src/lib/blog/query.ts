import type {
  AdjacentBlogPosts,
  BlogCategoryDisplay,
  BlogFilters,
  BlogPostSummary,
  BlogTaxonomy,
  RelatedPostOptions
} from '../../types/blog';
import { BLOG_CATEGORIES, BLOG_CATEGORY_BY_ID } from './categories';
import { comparePostsByPublishedDate } from './normalize';

function searchable(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en');
}

export function filterBlogPosts<TPost extends BlogPostSummary>(
  posts: readonly TPost[],
  filters: BlogFilters = {}
): TPost[] {
  const search = filters.search?.trim() ? searchable(filters.search.trim()) : '';
  const selectedTags = new Set(
    (filters.tags ?? []).map((tag) => tag.trim().toLocaleLowerCase('en'))
  );

  return posts.filter((post) => {
    if (filters.category && post.category !== filters.category) {
      return false;
    }

    if (filters.featuredOnly && !post.featured) {
      return false;
    }

    if (
      selectedTags.size > 0 &&
      !post.tags.some((tag) => selectedTags.has(tag.toLocaleLowerCase('en')))
    ) {
      return false;
    }

    if (search) {
      const haystack = searchable(
        [post.title, post.description, post.category, ...post.tags].join(' ')
      );
      if (!haystack.includes(search)) {
        return false;
      }
    }

    return true;
  });
}

export function getBlogTaxonomy(
  posts: readonly BlogPostSummary[],
  categoryDefinitions: readonly BlogCategoryDisplay[] = BLOG_CATEGORIES
): BlogTaxonomy {
  const categoryCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();

  for (const post of posts) {
    categoryCounts.set(post.category, (categoryCounts.get(post.category) ?? 0) + 1);

    for (const tag of new Set(post.tags)) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  return {
    categories: categoryDefinitions
      .filter((category) => categoryCounts.has(category.id))
      .map((category) => ({
        id: category.id,
        label: category.label,
        count: categoryCounts.get(category.id) ?? 0
      })),
    tags: [...tagCounts.entries()]
      .map(([id, count]) => ({
        id,
        label: id,
        count
      }))
      .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
  };
}

export function getAdjacentPosts<TPost extends BlogPostSummary>(
  posts: readonly TPost[],
  currentSlug: string
): AdjacentBlogPosts<TPost> {
  const ordered = [...posts].sort(comparePostsByPublishedDate);
  const index = ordered.findIndex((post) => post.slug === currentSlug);

  if (index === -1) {
    return {};
  }

  return {
    previous: ordered[index + 1],
    next: ordered[index - 1]
  };
}

function relationshipScore(candidate: BlogPostSummary, current: BlogPostSummary): number {
  const currentTags = new Set(current.tags.map((tag) => tag.toLocaleLowerCase('en')));
  const sharedTags = new Set(
    candidate.tags.map((tag) => tag.toLocaleLowerCase('en')).filter((tag) => currentTags.has(tag))
  ).size;

  return (
    sharedTags * 3 +
    (candidate.category === current.category ? 4 : 0) +
    (candidate.featured ? 0.25 : 0)
  );
}

export function getRelatedPosts<TPost extends BlogPostSummary>(
  posts: readonly TPost[],
  current: BlogPostSummary,
  options: RelatedPostOptions = {}
): TPost[] {
  const limit = Math.max(0, Math.floor(options.limit ?? 3));

  return posts
    .filter((post) => post.slug !== current.slug && !post.draft)
    .map((post) => ({
      post,
      score: relationshipScore(post, current)
    }))
    .filter(({ score }) => score > 0)
    .sort(
      (left, right) =>
        right.score - left.score || comparePostsByPublishedDate(left.post, right.post)
    )
    .slice(0, limit)
    .map(({ post }) => post);
}

export function getBlogCategoryLabel(
  id: BlogPostSummary['category'],
  categoryDefinitions: readonly BlogCategoryDisplay[] = BLOG_CATEGORIES
): string {
  return (
    categoryDefinitions.find((category) => category.id === id)?.label ??
    BLOG_CATEGORY_BY_ID[id]?.label ??
    id
  );
}
