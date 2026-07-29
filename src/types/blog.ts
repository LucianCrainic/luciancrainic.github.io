export const BLOG_CATEGORY_IDS = ['work', 'personal', 'passion'] as const;

export type BlogCategory = (typeof BLOG_CATEGORY_IDS)[number];

export interface BlogCategoryDefinition {
  id: BlogCategory;
  label: string;
  description: string;
}

export interface BlogCategoryDisplay {
  id: string;
  label: string;
  description?: string;
}

export interface BlogImageMetadata {
  src: string;
  width: number;
  height: number;
  format: string;
}

export type BlogCover = string | BlogImageMetadata;

export interface BlogPostData {
  title: string;
  description: string;
  slug?: string;
  published: Date;
  updated?: Date;
  category: BlogCategory;
  tags: string[];
  draft: boolean;
  featured: boolean;
  cover?: BlogCover;
  cover_alt?: string;
}

/**
 * The structural subset of an Astro content collection entry used by the blog
 * helpers. Keeping this structural makes the pure helpers easy to test and
 * keeps consumers free to pass the full Astro `CollectionEntry<"blog">`.
 */
export interface BlogSourceEntry<TData extends BlogPostData = BlogPostData> {
  id: string;
  data: TData;
  body?: string;
  collection?: string;
  digest?: string;
  filePath?: string;
  rendered?: {
    html: string;
    metadata?: Record<string, unknown>;
  };
}

export interface ReadingTime {
  words: number;
  minutes: number;
  text: string;
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  url: string;
  title: string;
  description: string;
  published: Date;
  updated?: Date;
  category: BlogCategory;
  tags: string[];
  draft: boolean;
  featured: boolean;
  cover?: BlogCover;
  coverAlt?: string;
  readingTime: ReadingTime;
}

export interface BlogPost<
  TEntry extends BlogSourceEntry = BlogSourceEntry
> extends BlogPostSummary {
  body: string;
  entry: TEntry;
}

export interface BlogQueryOptions {
  /**
   * Defaults to `true` in development and `false` in production in the Astro
   * adapter. Set it explicitly in scripts and tests for deterministic output.
   */
  includeDrafts?: boolean;
}

export interface BlogFilters {
  search?: string;
  category?: BlogCategory;
  tags?: readonly string[];
  featuredOnly?: boolean;
}

export interface BlogTaxonomyItem {
  id: string;
  label: string;
  count: number;
}

export interface BlogTaxonomy {
  categories: BlogTaxonomyItem[];
  tags: BlogTaxonomyItem[];
}

export interface AdjacentBlogPosts<TPost extends BlogPostSummary> {
  /** The chronologically older article. */
  previous?: TPost;
  /** The chronologically newer article. */
  next?: TPost;
}

export interface RelatedPostOptions {
  limit?: number;
}
