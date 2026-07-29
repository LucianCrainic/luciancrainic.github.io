import { getCollection } from 'astro:content';

import type { BlogPost, BlogQueryOptions, BlogSourceEntry } from '../../types/blog';
import { normalizeBlogEntries } from './normalize';

function defaultDraftVisibility(): boolean {
  return import.meta.env.DEV;
}

export async function getBlogPosts(options: BlogQueryOptions = {}): Promise<BlogPost[]> {
  const includeDrafts = options.includeDrafts ?? defaultDraftVisibility();
  const entries = await getCollection('blog', ({ data }) => includeDrafts || !data.draft);

  return normalizeBlogEntries(entries as unknown as BlogSourceEntry[], { includeDrafts });
}

export async function getBlogPostBySlug(
  slug: string,
  options: BlogQueryOptions = {}
): Promise<BlogPost | undefined> {
  const posts = await getBlogPosts(options);
  return posts.find((post) => post.slug === slug);
}
