import { describe, expect, it } from 'vitest';

import type { BlogPostData, BlogSourceEntry } from '../../src/types/blog';
import { hasDistinctUpdatedDate, normalizeBlogEntries } from '../../src/lib/blog/normalize';
import {
  filterBlogPosts,
  getAdjacentPosts,
  getBlogCategoryLabel,
  getBlogTaxonomy,
  getRelatedPosts
} from '../../src/lib/blog/query';
import { countReadableWords, estimateReadingTime } from '../../src/lib/blog/reading-time';
import { normalizeBlogSlug, slugFromEntryId } from '../../src/lib/blog/slug';

function entry(id: string, data: Partial<BlogPostData> = {}): BlogSourceEntry {
  return {
    id,
    body: 'A short article body.',
    data: {
      title: id,
      description: `Description for ${id}`,
      published: new Date('2026-07-20T00:00:00.000Z'),
      category: 'passion',
      tags: ['hpc'],
      draft: false,
      featured: false,
      ...data
    }
  };
}

describe('blog slugs', () => {
  it('derives stable slugs from Astro glob entry ids', () => {
    expect(slugFromEntryId('Understanding LLM Inference/README.md')).toBe(
      'understanding-llm-inference'
    );
    expect(slugFromEntryId('nested\\Memory Notes\\README.mdx')).toBe('nested-memory-notes');
  });

  it('normalizes explicit slugs and Unicode punctuation', () => {
    expect(normalizeBlogSlug('  CPU’s & HBM  ')).toBe('cpus-hbm');
    expect(slugFromEntryId('ignored/README.md', 'Stable Route')).toBe('stable-route');
  });

  it('rejects a root README without an explicit slug', () => {
    expect(() => slugFromEntryId('README.md')).toThrow(/named post folder/);
  });
});

describe('reading time', () => {
  it('counts readable Markdown content without syntax noise', () => {
    const markdown = '# Heading\n\nA [useful link](https://example.com) and `code`.';
    expect(countReadableWords(markdown)).toBe(6);
  });

  it('rounds reading time up and never reports zero minutes', () => {
    expect(estimateReadingTime('', 200)).toMatchObject({
      words: 0,
      minutes: 1,
      text: '1 min read'
    });
    expect(estimateReadingTime(Array(201).fill('word').join(' '), 200).minutes).toBe(2);
  });
});

describe('blog normalization and discovery semantics', () => {
  it('excludes drafts and sorts published posts newest first', () => {
    const posts = normalizeBlogEntries([
      entry('older/README.md', {
        published: new Date('2026-07-01T00:00:00.000Z')
      }),
      entry('draft/README.md', {
        draft: true,
        published: new Date('2026-07-30T00:00:00.000Z')
      }),
      entry('newer/README.md', {
        published: new Date('2026-07-29T00:00:00.000Z')
      })
    ]);

    expect(posts.map((post) => post.slug)).toEqual(['newer', 'older']);
  });

  it('can include drafts explicitly for local previews', () => {
    const posts = normalizeBlogEntries([entry('draft/README.md', { draft: true })], {
      includeDrafts: true
    });
    expect(posts).toHaveLength(1);
    expect(posts[0]?.draft).toBe(true);
  });

  it('fails fast when two folders produce the same slug', () => {
    expect(() =>
      normalizeBlogEntries([
        entry('first/README.md', { slug: 'same' }),
        entry('second/README.md', { slug: 'same' })
      ])
    ).toThrow(/Duplicate blog slug/);
  });

  it('detects a meaningful updated date', () => {
    expect(
      hasDistinctUpdatedDate({
        published: new Date('2026-07-20T00:00:00.000Z'),
        updated: new Date('2026-07-21T00:00:00.000Z')
      })
    ).toBe(true);
  });
});

describe('blog queries', () => {
  const posts = normalizeBlogEntries([
    entry('current/README.md', {
      title: 'Memory benchmark',
      published: new Date('2026-07-29T00:00:00.000Z'),
      category: 'passion',
      tags: ['hpc', 'memory']
    }),
    entry('related/README.md', {
      title: 'Another systems note',
      published: new Date('2026-07-22T00:00:00.000Z'),
      category: 'passion',
      tags: ['hpc', 'systems']
    }),
    entry('testing/README.md', {
      title: 'Test architecture',
      published: new Date('2026-07-15T00:00:00.000Z'),
      category: 'work',
      tags: ['testing', 'systems']
    })
  ]);

  it('filters across category, tags, and search text', () => {
    expect(
      filterBlogPosts(posts, {
        category: 'passion',
        tags: ['memory'],
        search: 'benchmark'
      }).map((post) => post.slug)
    ).toEqual(['current']);
  });

  it('builds deterministic category and tag counts', () => {
    const taxonomy = getBlogTaxonomy(posts);
    expect(taxonomy.categories).toEqual([
      { id: 'work', label: 'Work', count: 1 },
      { id: 'passion', label: 'Passion', count: 2 }
    ]);
    expect(taxonomy.tags.find((tag) => tag.id === 'systems')).toEqual({
      id: 'systems',
      label: 'systems',
      count: 2
    });
  });

  it('uses configured category labels when supplied', () => {
    expect(
      getBlogCategoryLabel('passion', [
        {
          id: 'passion',
          label: 'Research notes'
        }
      ])
    ).toBe('Research notes');
  });

  it('ranks related posts by category and shared tags', () => {
    expect(getRelatedPosts(posts, posts[0]!, { limit: 2 }).map((post) => post.slug)).toEqual([
      'related'
    ]);
  });

  it('returns older and newer article navigation', () => {
    expect(getAdjacentPosts(posts, 'related')).toMatchObject({
      previous: { slug: 'testing' },
      next: { slug: 'current' }
    });
  });
});
